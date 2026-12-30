mod alone;
pub mod camera;
mod camera_ground;
mod canvas;
mod faces;
mod level;
mod moments;
mod path;
mod picture;
mod quiet;
mod subject;
mod table;
mod things;
mod track;

pub use camera::solved_track;
pub use things::hidden_texts;

use super::host::StudioHost;
use super::main_video::main_of;
use super::tools::cuts::Scenery;
use super::tools::input::{comp, flag, footage, given, item, list, seconds};
use crate::ai::agent::ToolOutput;
use crate::reference::command::CancelOnDrop;
use crate::reference::composition::Composition;
use crate::reference::film::Film;
use crate::reference::footage::Clip;
use canvas::Canvas;
use l8engine_automation::{base64, encode_png};
use l8engine_engine::Session;
use l8engine_engine::project::{FootageKind, ItemId, ItemKind};
use moments::{Eyes, Moment, Stage, View};
use picture::{Cell, Mark, Plan};
use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

pub const MOST_TIMES: usize = 6;
const INTERRUPTED: &str = "Das Ansehen wurde unterbrochen.";
const NO_PICTURE: &str = "Dieses Element hat kein Bild. Für Ton nimm transcript oder audio.loudness.";
const FILE_GONE: &str = "Die Datei dieses Mediums fehlt. Nur der Nutzer kann sie neu verknüpfen.";
const NO_FACE_MODEL: &str = "Gesichter nicht gesucht, das Gesichtsmodell ist nicht geladen. Gesichter im Bild selbst ansehen.";

enum Seat {
    Comp(Box<(Stage, Composition)>),
    File(String, PathBuf),
}

struct Wanted {
    seat: Seat,
    eyes: Eyes,
}

fn chosen_times(input: &Value, film: &impl Film) -> Result<Vec<f64>, String> {
    if film.is_still() {
        return Ok(vec![0.0]);
    }
    let last = (film.duration() - 1.0 / film.frame_rate().max(1.0)).max(0.0);
    let mut times: Vec<f64> = list(input, "times").iter().filter_map(Value::as_f64).collect();
    if let Some(time) = times.iter().find(|time| !(0.0..=film.duration()).contains(*time)) {
        return Err(format!("{} s liegt außerhalb. Die Länge ist {} s.", seconds(*time), seconds(film.duration())));
    }
    if times.is_empty() {
        times.push(last / 2.0);
    }
    let rate = film.frame_rate().max(1.0);
    let mut times: Vec<f64> = times.into_iter().map(|time| ((time.min(last) * rate).round() / rate).min(last)).collect();
    times.sort_by(f64::total_cmp);
    times.dedup();
    times.truncate(MOST_TIMES);
    Ok(times)
}

fn count_hint(input: &Value) -> usize {
    list(input, "times").len().clamp(1, MOST_TIMES)
}

fn comp_seat(session: &Session, id: ItemId, count: usize) -> Result<Seat, String> {
    let size = session.project.comp(id).map(|comp| (comp.width, comp.height)).ok_or(NO_PICTURE)?;
    let wanted = json!(id.0);
    let film = Composition::capture_at(session, Some(&wanted), Plan::new(count, size).side())?;
    let coarse = Composition::capture_at(session, Some(&wanted), quiet::SIDE)?;
    Ok(Seat::Comp(Box::new((Stage { scenery: Scenery::of(session), id, coarse }, film))))
}

fn seat(session: &Session, input: &Value) -> Result<Seat, String> {
    let count = count_hint(input);
    let Some(wanted) = input.get("item").filter(|item| !item.is_null()) else {
        let (id, _) = comp(session, input)?;
        let id = if given(input, "comp") { id } else { main_of(&session.project, id, &[]) };
        return comp_seat(session, id, count);
    };
    let item = item(session, wanted)?;
    if matches!(item.kind, ItemKind::Comp(_)) {
        return comp_seat(session, item.id, count);
    }
    let footage = footage(item).filter(|footage| matches!(footage.kind, FootageKind::Video | FootageKind::Still)).ok_or(NO_PICTURE)?;
    let path = session.stored_path(&footage.path).map_err(|_| FILE_GONE)?;
    if footage.missing || !path.exists() { Err(FILE_GONE.into()) } else { Ok(Seat::File(item.name.clone(), path)) }
}

fn cells(view: &View) -> Vec<Cell> {
    let (rows, _) = table::rows(&view.moments);
    let marks = |index: usize| {
        let seen = |row: &table::Row| {
            let (_, thing) = row.seen.iter().find(|(moment, _)| *moment == index)?;
            Some(Mark { number: row.number, outline: thing.outline.clone(), fills: thing.fills })
        };
        rows.iter().filter_map(seen).collect()
    };
    let free = |index: usize| view.rooms.iter().filter(|room| room.places.contains(&index)).flat_map(|room| room.areas.iter().map(|area| area.bounds)).collect();
    view.moments.iter().enumerate().map(|(index, moment)| Cell { time: Some(moment.time), marks: marks(index), free: free(index), ..Cell::default() }).collect()
}

fn notes(moments: &[Moment], view: &View, eyes: &Eyes) -> Vec<String> {
    let unmeasured: usize = moments.iter().map(|moment| moment.unmeasured).max().unwrap_or(0);
    let few = (unmeasured > 0).then(|| format!("Bei {unmeasured} Ebenen ließ sich die Verdeckung nicht messen."));
    let faceless = (view.looked_for_faces && eyes.model.is_none()).then(|| NO_FACE_MODEL.to_string());
    few.into_iter().chain(faceless).collect()
}

fn image_of(canvas: &Canvas) -> Result<String, String> {
    let png = encode_png(canvas.width as u32, canvas.height as u32, canvas.rgba.clone(), 0).map_err(|error| error.to_string())?;
    Ok(base64::encode(&png))
}

fn answer(title: String, size: (u32, u32), plan: &Plan, view: &View, eyes: &Eyes) -> Result<ToolOutput, String> {
    let head = table::Head { title, size: [f64::from(size.0), f64::from(size.1)], notes: notes(&view.moments, view, eyes) };
    let canvas = picture::draw(plan, size, &view.images, &cells(view));
    Ok(ToolOutput { text: table::told(&head, &view.moments, &view.rooms), image: Some(image_of(&canvas)?) })
}

fn look(wanted: Wanted, input: &Value, cancel: &Arc<AtomicBool>) -> Result<ToolOutput, String> {
    let Wanted { seat, eyes } = wanted;
    match seat {
        Seat::Comp(seat) => {
            let (stage, film) = *seat;
            let times = chosen_times(input, &film)?;
            let plan = Plan::new(times.len(), film.size());
            let view = moments::of_comp(&stage, &film, (&times, plan.side()), &eyes, cancel)?;
            answer(format!("„{}“ (Komposition {})", film.name, stage.id.0), film.size(), &plan, &view, &eyes)
        }
        Seat::File(name, path) => {
            let film = Clip::open(&path)?;
            let times = chosen_times(input, &film)?;
            let plan = Plan::new(times.len(), film.size());
            let view = moments::of_film(&film, (&times, plan.side()), &eyes, cancel)?;
            answer(format!("„{name}“"), film.size(), &plan, &view, &eyes)
        }
    }
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    if flag(input, "track") == Some(true) {
        return track::run(host, input).await;
    }
    let asked = input.clone();
    let wanted = host.read(move |session| Ok(Wanted { seat: seat(session, &asked)?, eyes: Eyes { model: session.models.face() } })).await?;
    let (input, cancel) = (input.clone(), Arc::new(AtomicBool::new(false)));
    let _guard = CancelOnDrop(cancel.clone());
    tauri::async_runtime::spawn_blocking(move || look(wanted, &input, &cancel)).await.map_err(|_| INTERRUPTED.to_string())?
}

#[cfg(test)]
#[path = "space_tests.rs"]
mod tests;
