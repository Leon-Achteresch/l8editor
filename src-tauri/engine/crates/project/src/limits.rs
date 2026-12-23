//! The bounds every project holds to (#788). After Effects limits compositions, solids and
//! imported images to 30,000 × 30,000 pixels; the Composition Settings commands already used that
//! limit, a frame-rate range and a motion-blur sample range. A project file is input like any
//! other: [`Project::from_json_repaired`](crate::Project::from_json_repaired) brings what it reads
//! into these bounds (and says what it changed) and [`Project::add_item`](crate::Project::add_item)
//! does the same for every new item, so a corrupt or hostile file can't make the renderer allocate
//! a frame of billions of pixels or step through zero-length frames.

use std::collections::HashSet;
use std::fmt::Display;
use std::sync::Arc;

use l8engine_keyframe::Value;
use l8engine_time::{FrameRate, TICKS_PER_SECOND, Tick};

use crate::{Comp, Footage, Item, ItemKind, Layer, Marker, Node, Project, PropGroup, Solid};

/// The largest width or height of a composition, solid or footage frame, in pixels.
pub const MAX_SIZE: u32 = 30_000;
pub const MAX_PIXELS: u64 = 16_384 * 8_192;
pub const MAX_OBJECTS: usize = 8_000_000;
const SMALL_STEP: usize = 20_000;
pub const MAX_HOURS: i64 = 24;
pub const MAX_ANALYSIS_FRAMES: i64 = 2_000_000;
const TEXT_BYTES_PER_OBJECT: usize = 256;
pub const POINTS_PER_OBJECT: usize = 10;
/// The slowest frame rate, in frames per second.
pub const MIN_FPS: f64 = 0.001;
/// The fastest frame rate, in frames per second.
pub const MAX_FPS: f64 = 1000.0;
/// The narrowest pixel aspect ratio.
pub const MIN_PIXEL_ASPECT: f64 = 0.1;
/// The widest pixel aspect ratio.
pub const MAX_PIXEL_ASPECT: f64 = 10.0;
/// Composition Settings ▸ Advanced ▸ Samples Per Frame.
pub const MOTION_BLUR_SAMPLES: (u32, u32) = (2, 64);
/// Composition Settings ▸ Advanced ▸ Adaptive Sample Limit.
pub const ADAPTIVE_SAMPLE_LIMIT: (u32, u32) = (16, 256);

/// How deep property groups may nest inside a layer. A project file only holds 128 nested levels.
pub const MAX_GROUP_DEPTH: usize = 32;

/// Whether `group` nests more than `levels` groups. Never looks deeper than that.
pub fn nests_deeper(group: &PropGroup, levels: usize) -> bool {
    levels == 0 || group.groups().any(|inner| nests_deeper(inner, levels - 1))
}

/// A width or height from 1 to [`MAX_SIZE`].
pub fn size(v: u64) -> u32 {
    // In range after the clamp, so the cast can't truncate.
    v.clamp(1, u64::from(MAX_SIZE)) as u32
}

/// [`size`] of a measured length (rounded; 1 for NaN).
pub fn size_f64(v: f64) -> u32 {
    if v.is_finite() { v.round().clamp(1.0, f64::from(MAX_SIZE)) as u32 } else { 1 }
}

/// A pixel aspect ratio from [`MIN_PIXEL_ASPECT`] to [`MAX_PIXEL_ASPECT`] (square for a value
/// that isn't a positive number).
pub fn pixel_aspect(v: f64) -> f64 {
    if v.is_finite() && v > 0.0 { v.clamp(MIN_PIXEL_ASPECT, MAX_PIXEL_ASPECT) } else { 1.0 }
}

/// A frame rate from [`MIN_FPS`] to [`MAX_FPS`]; `fallback` for a zero or negative rate.
pub fn frame_rate(r: FrameRate, fallback: FrameRate) -> FrameRate {
    if r.num <= 0 || r.den <= 0 {
        return fallback;
    }
    let fps = r.as_f64();
    if (MIN_FPS..=MAX_FPS).contains(&fps) { r } else { FrameRate::from_f64(fps.clamp(MIN_FPS, MAX_FPS)) }
}

fn pixels((width, height): (u32, u32)) -> u64 {
    u64::from(width) * u64::from(height)
}

pub fn frame_error(width: u32, height: u32) -> Option<String> {
    (pixels((width, height)) > MAX_PIXELS)
        .then(|| format!("{width} × {height} px is too large: a frame has at most {} million pixels, for example 16384 × 8192 px", MAX_PIXELS / 1_000_000))
}

pub fn analysis_error(rate: FrameRate, from: Tick, to: Tick) -> Option<String> {
    let frames = rate.frame_at(to).saturating_sub(rate.frame_at(from));
    (frames > MAX_ANALYSIS_FRAMES)
        .then(|| format!("{frames} frames are too many for one analysis: at most {} million; choose a shorter range", MAX_ANALYSIS_FRAMES / 1_000_000))
}

pub fn analysis_times(rate: FrameRate, from: Tick, to: Tick) -> Result<Vec<Tick>, String> {
    match analysis_error(rate, from, to) {
        Some(error) => Err(error),
        None => Ok((rate.frame_at(from)..=rate.frame_at(to)).map(|frame| rate.tick_of(frame)).collect()),
    }
}

fn canvas(item: &Item) -> Option<(u32, u32)> {
    match &item.kind {
        ItemKind::Comp(comp) => Some((comp.width, comp.height)),
        ItemKind::Solid(solid) => Some((solid.width, solid.height)),
        _ => None,
    }
}

fn text_objects(text: &str) -> usize {
    text.len() / TEXT_BYTES_PER_OBJECT
}

pub fn value_objects(value: &Value) -> usize {
    1 + match value {
        Value::Path(path) => path.vertices.len() / POINTS_PER_OBJECT,
        Value::Text(doc) => text_objects(&doc.text),
        Value::Str(text) => text_objects(text),
        _ => 0,
    }
}

fn group_objects(group: &PropGroup) -> usize {
    let child = |node: &Node| match node {
        Node::Prop(prop) => {
            let expression = prop.expr.as_ref().map_or(0, |expression| text_objects(&expression.text));
            value_objects(&prop.value) + expression + prop.keys.iter().map(|key| value_objects(&key.value)).sum::<usize>()
        }
        Node::Group(inner) => group_objects(inner),
    };
    1 + text_objects(&group.name) + group.children.iter().map(child).sum::<usize>()
}

fn marker_objects(markers: &[Marker]) -> usize {
    let texts = |marker: &Marker| {
        let cue = marker.cue_point.as_ref().map_or(0, |cue| cue.params.iter().map(|(name, value)| 1 + text_objects(name) + text_objects(value)).sum());
        let shown = [&marker.comment, &marker.chapter, &marker.url, &marker.frame_target];
        cue + shown.into_iter().map(|text| text_objects(text)).sum::<usize>()
    };
    markers.iter().map(|marker| 1 + texts(marker)).sum()
}

fn layer_objects(layer: &Layer) -> usize {
    group_objects(&layer.props) + marker_objects(&layer.markers) + text_objects(&layer.name) + text_objects(&layer.comment)
}

fn comp_objects(comp: &Comp) -> usize {
    marker_objects(&comp.markers) + comp.layers.iter().map(layer_objects).sum::<usize>()
}

fn entry_objects(project: &Project) -> usize {
    project.render_queue.len() + project.items.values().map(|item| 1 + text_objects(&item.name) + text_objects(&item.comment)).sum::<usize>()
}

fn objects(project: &Project) -> usize {
    entry_objects(project) + project.comps().map(|(_, comp)| comp_objects(comp)).sum::<usize>()
}

fn unshared<'a>(old: &'a [Arc<Layer>], new: &[Arc<Layer>]) -> impl Iterator<Item = &'a Arc<Layer>> {
    let same = |(old, new): &(&Arc<Layer>, &Arc<Layer>)| Arc::ptr_eq(old, new);
    let start = old.iter().zip(new).take_while(same).count();
    let (old, new) = (&old[start..], &new[start..]);
    let end = old.iter().rev().zip(new.iter().rev()).take_while(same).count();
    let known: HashSet<*const Layer> = new[..new.len() - end].iter().map(Arc::as_ptr).collect();
    old[..old.len() - end].iter().filter(move |layer| !known.contains(&Arc::as_ptr(layer)))
}

fn copied_comp_objects(old: &Comp, new: &Comp) -> usize {
    marker_objects(&old.markers) + unshared(old.layers.as_arcs(), new.layers.as_arcs()).map(|layer| layer_objects(layer)).sum::<usize>()
}

pub fn copied_objects(state: &Arc<Project>, next: &Arc<Project>) -> usize {
    if Arc::ptr_eq(state, next) {
        return 0;
    }
    let mut others = next.items.iter().peekable();
    let comps = state.items.iter().map(|(id, item)| {
        while others.next_if(|(other, _)| *other < id).is_some() {}
        let ItemKind::Comp(comp) = &item.kind else { return 0 };
        match others.peek().filter(|(other, _)| *other == id).map(|(_, item)| &item.kind) {
            Some(ItemKind::Comp(new)) if Arc::ptr_eq(comp, new) => 0,
            Some(ItemKind::Comp(new)) => copied_comp_objects(comp, new),
            _ => comp_objects(comp),
        }
    });
    comps.sum::<usize>() + entry_objects(state)
}

fn comp_grew(old: &Comp, new: &Comp) -> bool {
    new.layers.len() > old.layers.len() || copied_comp_objects(new, old) > copied_comp_objects(old, new)
}

fn grew(before: &Project, after: &Project) -> bool {
    entry_objects(after) > entry_objects(before)
        || after.comps().any(|(id, comp)| match before.comp(*id) {
            Some(old) => !std::ptr::eq(old, comp) && comp_grew(old, comp),
            None => true,
        })
}

fn room(held: usize, most: usize, small_step: usize) -> usize {
    most.saturating_sub(held).max(small_step).min((2 * most).saturating_sub(held))
}

fn largest(project: &Project) -> (u32, u32) {
    project.items.values().filter_map(canvas).max_by_key(|size| pixels(*size)).unwrap_or_default()
}

fn longest(project: &Project) -> Tick {
    project.comps().map(|(_, comp)| comp.duration).max().unwrap_or(Tick::ZERO)
}

fn crowded(before: &Project, after: &Project, most: usize, small_step: usize) -> bool {
    if !grew(before, after) {
        return false;
    }
    let (held, total) = (objects(before), objects(after));
    total.saturating_sub(held) > room(held, most, small_step)
}

pub fn result_room(project: &Project) -> usize {
    room(objects(project), MAX_OBJECTS, SMALL_STEP)
}

pub fn result_fits(project: &Project, frames: usize, objects_per_frame: usize) -> Result<(), String> {
    if frames.saturating_mul(objects_per_frame) <= result_room(project) {
        return Ok(());
    }
    Err(format!(
        "the result for {frames} frames would be too large for this project, which holds at most {} million layers, properties and keyframes; choose a shorter range",
        MAX_OBJECTS / 1_000_000
    ))
}

pub fn edit_error(before: &Project, after: &Project) -> Option<String> {
    let size = largest(after);
    if pixels(size) > MAX_PIXELS && pixels(size) > pixels(largest(before)) {
        return frame_error(size.0, size.1);
    }
    if longest(after) > Tick(MAX_HOURS * 3600 * TICKS_PER_SECOND) && longest(after) > longest(before) {
        return Some(format!("a composition lasts at most {MAX_HOURS} hours"));
    }
    crowded(before, after, MAX_OBJECTS, SMALL_STEP).then(crowded_error)
}

fn crowded_error() -> String {
    format!("the project would hold more than {} million layers, properties and keyframes; remove some first", MAX_OBJECTS / 1_000_000)
}

pub fn copies_fit<'a>(project: &Project, layers: impl Iterator<Item = &'a Layer>) -> Result<(), String> {
    if layers.map(layer_objects).sum::<usize>() > result_room(project) { Err(crowded_error()) } else { Ok(()) }
}

/// Records one corrected value.
fn note(notes: &mut Vec<String>, item: &str, what: &str, from: impl Display, to: impl Display) {
    notes.push(format!("{item}: {what} {from} → {to}"));
}

fn fps(r: FrameRate) -> String {
    format!("{}/{} fps", r.num, r.den)
}

/// Brings a read item (and its proxy) within the limits; one line per corrected value is added
/// to `notes`.
pub fn repair_item(item: &mut Item, notes: &mut Vec<String>) {
    repair_kind(&item.name, &mut item.kind, notes);
    if let Some(proxy) = &mut item.proxy {
        repair_footage(&format!("{} (proxy)", item.name), &mut proxy.footage, notes);
    }
}

/// Brings `kind` within the limits; one line per corrected value is added to `notes`.
pub(crate) fn repair_kind(name: &str, kind: &mut ItemKind, notes: &mut Vec<String>) {
    match kind {
        ItemKind::Comp(c) => {
            if let Some(fixed) = repair_comp(name, c, notes) {
                *c = Arc::new(fixed);
            }
        }
        ItemKind::Solid(s) => repair_solid(name, s, notes),
        ItemKind::Footage(f) => repair_footage(name, f, notes),
        ItemKind::Folder => {}
    }
}

/// The comp with its settings within the limits, or `None` when they already are (so a
/// composition shared with undo snapshots is only copied when something changes).
fn repair_comp(name: &str, c: &Comp, notes: &mut Vec<String>) -> Option<Comp> {
    let width = c.width.clamp(1, MAX_SIZE);
    let height = c.height.clamp(1, MAX_SIZE);
    let pa = pixel_aspect(c.pixel_aspect);
    let rate = frame_rate(c.frame_rate, FrameRate::FPS_29_97);
    // At least one frame long.
    let duration = c.duration.max(rate.frame_duration());
    let samples = c.motion_blur_samples.clamp(MOTION_BLUR_SAMPLES.0, MOTION_BLUR_SAMPLES.1);
    let adaptive = c.motion_blur_adaptive_limit.clamp(ADAPTIVE_SAMPLE_LIMIT.0, ADAPTIVE_SAMPLE_LIMIT.1);
    let unchanged = (width, height, rate, duration, samples, adaptive)
        == (c.width, c.height, c.frame_rate, c.duration, c.motion_blur_samples, c.motion_blur_adaptive_limit)
        && pa.to_bits() == c.pixel_aspect.to_bits();
    if unchanged {
        return None;
    }
    let mut n = c.clone();
    if (width, height) != (c.width, c.height) {
        note(notes, name, "size", format_args!("{} × {} px", c.width, c.height), format_args!("{width} × {height} px"));
    }
    if pa.to_bits() != c.pixel_aspect.to_bits() {
        note(notes, name, "pixel aspect ratio", c.pixel_aspect, pa);
    }
    if rate != c.frame_rate {
        note(notes, name, "frame rate", fps(c.frame_rate), fps(rate));
    }
    if duration != c.duration {
        note(notes, name, "duration", format_args!("{:.3} s", c.duration.seconds()), format_args!("{:.3} s", duration.seconds()));
        n.work_area = (l8engine_time::Tick::ZERO, duration);
    }
    if samples != c.motion_blur_samples {
        note(notes, name, "motion blur samples per frame", c.motion_blur_samples, samples);
    }
    if adaptive != c.motion_blur_adaptive_limit {
        note(notes, name, "adaptive sample limit", c.motion_blur_adaptive_limit, adaptive);
    }
    (n.width, n.height, n.pixel_aspect, n.frame_rate, n.duration) = (width, height, pa, rate, duration);
    (n.motion_blur_samples, n.motion_blur_adaptive_limit) = (samples, adaptive);
    Some(n)
}

fn repair_solid(name: &str, s: &mut Solid, notes: &mut Vec<String>) {
    let (w, h) = (s.width.clamp(1, MAX_SIZE), s.height.clamp(1, MAX_SIZE));
    if (w, h) != (s.width, s.height) {
        note(notes, name, "size", format_args!("{} × {} px", s.width, s.height), format_args!("{w} × {h} px"));
        (s.width, s.height) = (w, h);
    }
    let pa = pixel_aspect(s.pixel_aspect);
    if pa.to_bits() != s.pixel_aspect.to_bits() {
        note(notes, name, "pixel aspect ratio", s.pixel_aspect, pa);
        s.pixel_aspect = pa;
    }
}

fn repair_footage(name: &str, f: &mut Footage, notes: &mut Vec<String>) {
    // Audio-only footage has no frame (0 × 0).
    let (w, h) = (f.width.min(MAX_SIZE), f.height.min(MAX_SIZE));
    if (w, h) != (f.width, f.height) {
        note(notes, name, "size", format_args!("{} × {} px", f.width, f.height), format_args!("{w} × {h} px"));
        (f.width, f.height) = (w, h);
    }
    let pa = pixel_aspect(f.pixel_aspect);
    if pa.to_bits() != f.pixel_aspect.to_bits() {
        note(notes, name, "pixel aspect ratio", f.pixel_aspect, pa);
        f.pixel_aspect = pa;
    }
    let rate = frame_rate(f.frame_rate, FrameRate::FPS_30);
    if rate != f.frame_rate {
        note(notes, name, "frame rate", fps(f.frame_rate), fps(rate));
        f.frame_rate = rate;
    }
    if let Some(native) = f.native_rate {
        let rate = frame_rate(native, FrameRate::FPS_30);
        if rate != native {
            note(notes, name, "native frame rate", fps(native), fps(rate));
            f.native_rate = Some(rate);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use l8engine_time::Tick;

    #[test]
    fn helpers_clamp_and_refuse_nonsense() {
        assert_eq!(size(0), 1);
        assert_eq!(size(u64::from(u32::MAX) + 5), MAX_SIZE);
        assert_eq!(size_f64(f64::NAN), 1);
        assert_eq!(size_f64(1e12), MAX_SIZE);
        assert_eq!(pixel_aspect(0.0), 1.0);
        assert_eq!(pixel_aspect(-2.0), 1.0);
        assert_eq!(pixel_aspect(1e9), MAX_PIXEL_ASPECT);
        assert_eq!(frame_rate(FrameRate { num: 0, den: 1 }, FrameRate::FPS_25), FrameRate::FPS_25);
        assert_eq!(frame_rate(FrameRate { num: 24, den: -1 }, FrameRate::FPS_25), FrameRate::FPS_25);
        assert_eq!(frame_rate(FrameRate::new(1_000_000_000_000_000_000, 1), FrameRate::FPS_25).as_f64(), MAX_FPS);
        assert_eq!(frame_rate(FrameRate::FPS_29_97, FrameRate::FPS_25), FrameRate::FPS_29_97);
    }

    #[test]
    fn a_full_project_takes_small_steps_up_to_twice_the_limit() {
        let folders = |count: usize| {
            let mut project = Project::default();
            for _ in 0..count {
                project.add_item("Folder", l8engine_color::Label::None, None, ItemKind::Folder);
            }
            project
        };
        let refused = |before: usize, after: usize| crowded(&folders(before), &folders(after), 100, 10);
        assert!(!refused(50, 100));
        assert!(refused(95, 110));
        assert!(!refused(105, 110));
        assert!(refused(199, 201));
        assert!(!refused(300, 290));
    }

    #[test]
    fn a_layer_that_gains_effects_counts_as_growth_and_a_changed_value_does_not() {
        let mut before = Project::default();
        let mut comp = Comp::new(16, 16, FrameRate::FPS_25, FrameRate::FPS_25.tick_of(25));
        let item =
            before.add_item("Solid", l8engine_color::Label::Red, None, ItemKind::Solid(Solid { color: [1.0; 3], width: 16, height: 16, pixel_aspect: 1.0 }));
        comp.layers.push(crate::build::layer(&mut before, &comp, "Solid", crate::LayerSource::Solid { item }, (16, 16), None));
        let id = before.add_item("Comp", l8engine_color::Label::Red, None, ItemKind::Comp(comp.into()));
        let changed = |change: &dyn Fn(&mut PropGroup)| {
            let mut after = before.clone();
            change(&mut after.comp_mut(id).unwrap().layers.iter_mut().next().unwrap().props);
            crowded(&before, &after, 1, 0)
        };
        assert!(changed(&|props| props.children.push(props.children[0].clone())));
        assert!(!changed(&|props| props.name.push('x')));
        assert!(!changed(&|props| drop(props.children.pop())));
        assert!(!changed(&|_| ()));
    }

    #[test]
    fn long_texts_count_towards_the_size_of_a_project_wherever_they_are() {
        let mut before = Project::default();
        let mut comp = Comp::new(16, 16, FrameRate::FPS_25, FrameRate::FPS_25.tick_of(25));
        let item =
            before.add_item("Solid", l8engine_color::Label::Red, None, ItemKind::Solid(Solid { color: [1.0; 3], width: 16, height: 16, pixel_aspect: 1.0 }));
        comp.layers.push(crate::build::layer(&mut before, &comp, "Solid", crate::LayerSource::Solid { item }, (16, 16), None));
        let id = before.add_item("Comp", l8engine_color::Label::Red, None, ItemKind::Comp(comp.into()));
        let long = || "x".repeat(100 * TEXT_BYTES_PER_OBJECT);
        let marker = || Marker { comment: long(), ..Default::default() };
        let places: [(&str, &dyn Fn(&mut Project)); 8] = [
            ("layer name", &|project| project.comp_mut(id).unwrap().layers.iter_mut().next().unwrap().name = long()),
            ("layer comment", &|project| project.comp_mut(id).unwrap().layers.iter_mut().next().unwrap().comment = long()),
            ("layer marker", &|project| project.comp_mut(id).unwrap().layers.iter_mut().next().unwrap().markers.push(marker())),
            ("composition marker", &|project| project.comp_mut(id).unwrap().markers.push(marker())),
            ("item name", &|project| project.item_mut(id).unwrap().name = long()),
            ("item comment", &|project| project.item_mut(id).unwrap().comment = long()),
            ("group name", &|project| project.comp_mut(id).unwrap().layers.iter_mut().next().unwrap().props.sub_mut("transform").unwrap().name = long()),
            ("expression", &|project| {
                let layer = project.comp_mut(id).unwrap().layers.iter_mut().next().unwrap();
                layer.props.prop_mut("transform/opacity").unwrap().expr = Some(crate::Expression { text: long(), enabled: true });
            }),
        ];
        for (place, change) in places {
            let mut after = before.clone();
            change(&mut after);
            assert!((100..=101).contains(&(objects(&after) - objects(&before))), "{place}");
            assert!(crowded(&before, &after, objects(&before) + 50, 0), "{place}");
            assert!(!crowded(&before, &after, objects(&before) + 101, 0), "{place}");
        }
    }

    #[test]
    fn a_step_costs_what_the_next_state_does_not_share() {
        let mut project = Project::default();
        let mut comp = Comp::new(16, 16, FrameRate::FPS_25, FrameRate::FPS_25.tick_of(25));
        for name in ["A", "B", "C"] {
            let item = project.add_item(name, l8engine_color::Label::Red, None, ItemKind::Folder);
            comp.layers.push(crate::build::layer(&mut project, &comp, name, crate::LayerSource::Solid { item }, (16, 16), None));
        }
        let id = project.add_item("Comp", l8engine_color::Label::Red, None, ItemKind::Comp(comp.into()));
        let state = Arc::new(project);
        let layers = |state: &Arc<Project>| state.comp(id).unwrap().layers.iter().map(layer_objects).collect::<Vec<_>>();
        let changed = |change: &dyn Fn(&mut Project)| {
            let mut next = (*state).clone();
            change(&mut next);
            copied_objects(&state, &Arc::new(next)) - entry_objects(&state)
        };
        assert_eq!(copied_objects(&state, &state), 0);
        assert_eq!(changed(&|project| project.items.values_mut().next().unwrap().name.push('x')), 0);
        assert_eq!(
            changed(&|project| project.comp_mut(id).unwrap().layers.iter_mut_where(|layer| layer.name == "B").next().unwrap().name.push('x')),
            layers(&state)[1]
        );
        assert_eq!(changed(&|project| drop(project.comp_mut(id).unwrap().layers.remove(0))), layers(&state)[0]);
        assert_eq!(changed(&|project| project.comp_mut(id).unwrap().layers.swap(0, 2)), 0);
        assert_eq!(changed(&|project| drop(project.items.remove(&id))), layers(&state).iter().sum::<usize>());
    }

    #[test]
    fn add_item_and_reading_a_file_hold_footage_to_the_limits() {
        let mut p = crate::Project::default();
        let wild = Footage { width: u32::MAX, height: 0, pixel_aspect: 0.0, frame_rate: FrameRate { num: 1, den: 0 }, ..Default::default() };
        let id = p.add_item("Clip", l8engine_color::Label::None, None, ItemKind::Footage(wild));
        let ItemKind::Footage(f) = &p.items[&id].kind else { panic!("footage") };
        assert_eq!((f.width, f.height, f.pixel_aspect, f.frame_rate), (MAX_SIZE, 0, 1.0, FrameRate::FPS_30));
        // The same values in a file are corrected, and each correction is reported.
        let mut v: serde_json::Value = serde_json::from_str(&p.to_json()).unwrap();
        let kind = &mut v["items"][id.0.to_string()]["kind"];
        kind["width"] = serde_json::json!(4_000_000_000u64);
        kind["native_rate"] = serde_json::json!({"num": -24, "den": 1});
        let mut proxy = kind.clone();
        proxy["frame_rate"] = serde_json::json!({"num": 0, "den": 0});
        v["items"][id.0.to_string()]["proxy"] = serde_json::json!({"footage": proxy});
        let (back, notes) = crate::Project::from_json_repaired(&v.to_string()).unwrap();
        let ItemKind::Footage(b) = &back.items[&id].kind else { panic!("footage") };
        assert_eq!((b.width, b.native_rate), (MAX_SIZE, Some(FrameRate::FPS_30)));
        assert_eq!(
            notes,
            [
                "Clip: size 4000000000 × 0 px → 30000 × 0 px",
                "Clip: native frame rate -24/1 fps → 30/1 fps",
                "Clip (proxy): size 4000000000 × 0 px → 30000 × 0 px",
                "Clip (proxy): frame rate 0/0 fps → 30/1 fps",
                "Clip (proxy): native frame rate -24/1 fps → 30/1 fps",
            ]
        );
    }

    #[test]
    fn a_comp_in_range_is_not_copied() {
        let c = Comp::new(1920, 1080, FrameRate::FPS_24, Tick::from_seconds_f64(2.0));
        let mut notes = vec![];
        assert!(repair_comp("Comp", &c, &mut notes).is_none());
        assert!(notes.is_empty());
    }
}
