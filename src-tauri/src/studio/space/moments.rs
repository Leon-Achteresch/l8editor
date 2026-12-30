use super::faces;
use super::level::Bounds;
use super::quiet::{self, Quiet};
use super::subject;
use super::things::{self, Key, Kind, Shot, Thing, area, corners};
use crate::reference::composition::Composition;
use crate::reference::film::Film;
use crate::reference::footage::fit;
use crate::studio::tools::cuts::Scenery;
use l8engine_engine::project::ItemId;
use l8engine_engine::raster::{Image, resample};
use l8engine_engine::segment::face::FaceModel;
use l8engine_engine::time::Tick;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const NEARBY: [f64; 4] = [-0.8, -0.35, 0.35, 0.8];
const OTHER_SHOT: f32 = 0.16;
const LARGE_FOOTAGE: f64 = 0.2;
const MAIN_FOOTAGE: f64 = 0.5;
const PANEL: f64 = 0.15;
const LARGEST_OBJECT: f64 = 0.6;
const ROOM: f64 = 0.015;

pub struct Moment {
    pub time: f64,
    pub still: bool,
    pub things: Vec<Thing>,
    pub shots: Vec<Shot>,
    pub invisible: Vec<u64>,
    pub unmeasured: usize,
}

pub struct Eyes {
    pub model: Option<Arc<dyn FaceModel>>,
}

pub struct Stage {
    pub scenery: Scenery,
    pub id: ItemId,
    pub coarse: Composition,
}

struct Glance {
    main: Arc<Image>,
    near: Vec<Arc<Image>>,
}

pub struct Room {
    pub places: Vec<usize>,
    pub areas: Vec<Quiet>,
}

pub struct View {
    pub moments: Vec<Moment>,
    pub images: Vec<Arc<Image>>,
    pub rooms: Vec<Room>,
    pub looked_for_faces: bool,
}

fn found(kind: Kind, index: usize, bounds: Bounds) -> Thing {
    Thing {
        key: Key::Found(kind, index),
        kind,
        name: String::new(),
        text: None,
        layer: None,
        comp: None,
        outline: corners(bounds),
        bounds,
        outside: 0.0,
        covered: 0.0,
        covered_by: None,
        opacity: 1.0,
        fills: false,
        space: None,
    }
}

fn enlarged(bounds: Bounds, factor: f64) -> Bounds {
    bounds.map(|value| value * factor)
}

impl Eyes {
    fn see(&self, image: &Image, size: [f64; 2], main: bool) -> Vec<Thing> {
        let share = (f64::from(faces::SIDE) / f64::from(image.width.max(image.height))).min(1.0);
        let small = resample(image, ((f64::from(image.width) * share) as u32).max(8), ((f64::from(image.height) * share) as u32).max(8));
        let scale = size[0] / f64::from(small.width);
        let faces = self.model.as_ref().map(|model| faces::find(&small, model.as_ref())).unwrap_or_default();
        let mut out: Vec<Thing> = faces.into_iter().enumerate().map(|(index, face)| found(Kind::Face, index, enlarged(face, scale))).collect();
        if main && let Some(subject) = subject::find(&small) {
            out.push(found(Kind::Subject, 0, enlarged(subject, scale)));
        }
        out
    }
}

fn renumbered(moments: &mut [Moment]) {
    let mut known: Vec<Bounds> = Vec::new();
    for moment in moments {
        let mut taken: Vec<usize> = Vec::new();
        for thing in moment.things.iter_mut().filter(|thing| thing.kind == Kind::Face) {
            let middle = |bounds: Bounds| [(bounds[0] + bounds[2]) / 2.0, (bounds[1] + bounds[3]) / 2.0];
            let reach = (thing.bounds[2] - thing.bounds[0]) * 1.2;
            let far = |other: Bounds| { let (a, b) = (middle(thing.bounds), middle(other)); (a[0] - b[0]).hypot(a[1] - b[1]) };
            let near = (0..known.len()).filter(|index| !taken.contains(index) && far(known[*index]) < reach).min_by(|a, b| far(known[*a]).total_cmp(&far(known[*b])));
            let index = near.unwrap_or(known.len());
            if index == known.len() { known.push(thing.bounds) } else { known[index] = thing.bounds }
            taken.push(index);
            thing.key = Key::Found(Kind::Face, index);
        }
    }
}

fn is_same_shot(a: &Image, b: &Image) -> bool {
    let change: f32 = a.data.iter().zip(&b.data).map(|(a, b)| (0..3).map(|channel| (a[channel] - b[channel]).abs()).sum::<f32>() / 3.0).sum();
    a.data.len() == b.data.len() && change / (a.data.len().max(1) as f32) < OTHER_SHOT
}

fn obstacles(moments: &[&Moment], size: [f64; 2]) -> Vec<Bounds> {
    let whole = size[0] * size[1];
    let stands = |thing: &&Thing| {
        let share = area(thing.bounds) / whole;
        !thing.fills && match thing.kind {
            Kind::Shape | Kind::Solid => share < PANEL,
            Kind::Text | Kind::Face => true,
            _ => share < LARGEST_OBJECT,
        }
    };
    let room = size[0].min(size[1]) * ROOM;
    moments.iter().flat_map(|moment| moment.things.iter().filter(stands)).map(|thing| [thing.bounds[0] - room, thing.bounds[1] - room, thing.bounds[2] + room, thing.bounds[3] + room]).collect()
}

fn neighbours(film: &impl Film, time: f64) -> Vec<f64> {
    let last = (film.duration() - 1.0 / film.frame_rate().max(1.0)).max(0.0);
    if film.is_still() { Vec::new() } else { NEARBY.iter().map(|gap| time + gap).filter(|time| (0.0..=last).contains(time)).collect() }
}

fn coarse(image: &Image, size: (u32, u32)) -> Arc<Image> {
    let (width, height) = fit(size, quiet::SIDE);
    Arc::new(resample(image, width, height))
}

fn rooms(moments: &[Moment], glances: Vec<Glance>, size: [f64; 2]) -> Vec<Room> {
    let mut shots: Vec<(Vec<usize>, Vec<Arc<Image>>)> = Vec::new();
    for (index, Glance { main, mut near }) in glances.into_iter().enumerate() {
        near.retain(|frame| is_same_shot(&main, frame));
        near.insert(0, main);
        match shots.last_mut().filter(|(_, known)| is_same_shot(&known[0], &near[0])) {
            Some((places, known)) => {
                places.push(index);
                known.extend(near);
            }
            None => shots.push((vec![index], near)),
        }
    }
    let several = shots.len() > 1;
    let room = |(places, frames): (Vec<usize>, Vec<Arc<Image>>)| {
        let seen: Vec<&Moment> = places.iter().map(|place| &moments[*place]).collect();
        let mut areas = quiet::areas(&frames, size, &obstacles(&seen, size));
        areas.truncate(if several { 1 } else { areas.len() });
        Room { places, areas }
    };
    shots.into_iter().map(room).collect()
}

fn footage_share(things: &[Thing], size: [f64; 2]) -> f64 {
    things.iter().filter(|thing| matches!(thing.kind, Kind::Video | Kind::Picture)).map(|thing| area(thing.bounds) * (1.0 - thing.outside) * (1.0 - thing.covered)).fold(0.0, f64::max) / (size[0] * size[1])
}

pub fn of_comp(stage: &Stage, film: &Composition, (times, side): (&[f64], u32), eyes: &Eyes, cancel: &Arc<AtomicBool>) -> Result<View, String> {
    let size = [f64::from(film.size().0), f64::from(film.size().1)];
    let images = film.frames(times, side, cancel).into_iter().collect::<Result<Vec<_>, _>>()?;
    let (mut moments, mut looked_for_faces) = (Vec::new(), false);
    for (time, image) in times.iter().zip(&images) {
        let things::Gathered { mut things, shots, invisible, unmeasured } = things::gather(&stage.scenery, stage.id, Tick::from_seconds_f64(*time), cancel)?;
        let share = footage_share(&things, size);
        if share >= LARGE_FOOTAGE {
            looked_for_faces = true;
            let at = things.iter().position(|thing| matches!(thing.kind, Kind::Video | Kind::Picture)).unwrap_or(things.len());
            things.splice(at..at, eyes.see(image, size, share >= MAIN_FOOTAGE));
        }
        moments.push(Moment { time: *time, still: false, things, shots, invisible, unmeasured });
    }
    renumbered(&mut moments);
    let mut glances = Vec::new();
    for (time, image) in times.iter().zip(&images) {
        let near = stage.coarse.frames(&neighbours(film, *time), quiet::SIDE, cancel).into_iter().collect::<Result<Vec<_>, _>>()?;
        glances.push(Glance { main: coarse(image, film.size()), near });
    }
    let rooms = rooms(&moments, glances, size);
    Ok(View { moments, images, rooms, looked_for_faces })
}

pub fn of_film(film: &impl Film, (times, side): (&[f64], u32), eyes: &Eyes, cancel: &Arc<AtomicBool>) -> Result<View, String> {
    let size = [f64::from(film.size().0), f64::from(film.size().1)];
    let (mut moments, mut images, mut glances) = (Vec::new(), Vec::new(), Vec::new());
    for time in times {
        let (before, after): (Vec<f64>, Vec<f64>) = neighbours(film, *time).into_iter().partition(|near| near < time);
        let row: Vec<f64> = before.iter().copied().chain([*time]).chain(after).collect();
        let mut frames = film.frames(&row, side, cancel).into_iter().collect::<Result<Vec<_>, _>>()?;
        let image = frames.remove(before.len());
        glances.push(Glance { main: coarse(&image, film.size()), near: frames.iter().map(|frame| coarse(frame, film.size())).collect() });
        moments.push(Moment { time: *time, still: film.is_still(), things: eyes.see(&image, size, true), shots: Vec::new(), invisible: Vec::new(), unmeasured: 0 });
        images.push(image);
    }
    renumbered(&mut moments);
    let rooms = rooms(&moments, glances, size);
    Ok(View { moments, images, rooms, looked_for_faces: true })
}
