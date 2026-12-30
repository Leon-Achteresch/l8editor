use super::cuts::{is_backdrop, is_clip};
use super::input::{comp, flag, footage, given, item, list, number, one_of, seconds, text};
use crate::ai::agent::ToolOutput;
use crate::studio::host::StudioHost;
use l8engine_automation::Backend;
use l8engine_engine::Session;
use l8engine_engine::project::{Comp, FootageKind, ItemId, ItemKind, Layer, LayerId, TimelineTrackKind};
use serde_json::{Value, json};
use std::collections::HashSet;

const MAX_CLIPS: usize = 300;
const BLUR: &str = "Gaussian Blur";
const BLUR_AMOUNT: f64 = 60.0;
const SAME_SHAPE: f64 = 0.01;
const STILL_SECONDS: f64 = 3.0;
const TRACK: &str = "studio-cut";
const BACK_TRACK: &str = "studio-cut-background";
const MAX_TRACK_NAME: usize = 60;
const NO_CUT: &str = "Hier liegt noch kein Schnitt von rough_cut, replace hat nichts zu ersetzen. Nimm die alten Clips selbst mit edit.clear weg und ruf rough_cut ohne replace auf.";
const DEFAULT_RATE: f64 = 30.0;
const DEFAULT_NAME: &str = "Video";
const LONGEST_SIDE: f64 = 3_840.0;

struct Source {
    item: u64,
    name: String,
    width: f64,
    height: f64,
    length: Option<f64>,
    rate: Option<f64>,
    sound: bool,
}

struct Cut {
    source: Source,
    from: f64,
    to: f64,
    zoom: f64,
    volume: f64,
}

struct Stage {
    comp: Value,
    width: f64,
    height: f64,
    rate: f64,
    at: f64,
    existing: Option<ItemId>,
}

struct Look<'a> {
    fit: &'a str,
    focus: f64,
    mute: bool,
}

#[derive(Default)]
struct Steps(Vec<Value>);

impl Steps {
    fn add(&mut self, command: &str, params: Value) -> usize {
        self.0.push(json!({"command": command, "params": params, "literalParams": ["name"]}));
        self.0.len()
    }
}

fn source(session: &Session, wanted: &Value) -> Result<Source, String> {
    let item = item(session, wanted)?;
    let (id, name) = (item.id.0, item.name.clone());
    if let ItemKind::Comp(comp) = &item.kind {
        let (width, height) = (f64::from(comp.width), f64::from(comp.height));
        return Ok(Source { item: id, name, width, height, length: Some(comp.duration.seconds()), rate: Some(comp.frame_rate.as_f64()), sound: true });
    }
    let footage = footage(item).filter(|footage| footage.has_video && footage.width > 0 && footage.height > 0);
    let footage = footage.ok_or_else(|| format!("„{name}“ hat kein Bild. rough_cut nimmt Videos, Bilder und Kompositionen, Ton legst du mit layer.addItem an."))?;
    let still = footage.kind == FootageKind::Still;
    let rate = footage.frame_rate.as_f64();
    Ok(Source {
        item: id,
        name,
        width: f64::from(footage.width) * footage.pixel_aspect,
        height: f64::from(footage.height),
        length: (!still).then(|| footage.duration.seconds()),
        rate: (!still && (12.0..=61.0).contains(&rate)).then_some(rate),
        sound: footage.has_audio,
    })
}

fn cuts(session: &Session, input: &Value) -> Result<Vec<Cut>, String> {
    let clips = list(input, "clips");
    if clips.is_empty() || clips.len() > MAX_CLIPS {
        return Err(format!("clips braucht 1 bis {MAX_CLIPS} Einträge mit item, from und to."));
    }
    clips.iter().enumerate().map(|(index, clip)| cut(session, clip).map_err(|error| format!("clips[{index}]: {error}"))).collect()
}

fn cut(session: &Session, clip: &Value) -> Result<Cut, String> {
    let source = source(session, &clip["item"])?;
    let from = number(clip, "from").unwrap_or(0.0).max(0.0);
    let to = number(clip, "to").unwrap_or_else(|| source.length.unwrap_or(from + STILL_SECONDS));
    let to = source.length.map_or(to, |length| to.min(length));
    if to <= from {
        let length = source.length.map(|length| format!(" „{}“ ist {} s lang.", source.name, seconds(length))).unwrap_or_default();
        return Err(format!("to muss nach from liegen.{length}"));
    }
    Ok(Cut { source, from, to, zoom: number(clip, "zoom").unwrap_or(1.0).clamp(1.0, 1.5), volume: number(clip, "volume").unwrap_or(0.0).clamp(-60.0, 12.0) })
}

fn even(value: f64) -> f64 {
    ((value / 2.0).round() * 2.0).max(2.0)
}

fn new_size(format: Option<&str>, first: &Source) -> Result<(f64, f64), String> {
    Ok(match format {
        Some("9:16") => (1_080.0, 1_920.0),
        Some("16:9") => (1_920.0, 1_080.0),
        Some("1:1") => (1_080.0, 1_080.0),
        Some("4:5") => (1_080.0, 1_350.0),
        Some(other) => return Err(format!("format: {other} geht nicht. Möglich: 9:16, 16:9, 1:1, 4:5.")),
        None => {
            let shrink = (LONGEST_SIDE / first.width.max(first.height)).min(1.0);
            (even(first.width * shrink), even(first.height * shrink))
        }
    })
}

fn scale(stage: &Stage, source: &Source, cover: bool) -> f64 {
    let (across, down) = (stage.width / source.width, stage.height / source.height);
    if cover { across.max(down) } else { across.min(down) }
}

fn position(stage: &Stage, source: &Source, scale: f64, focus: f64) -> [f64; 2] {
    let shifted = |room: f64, size: f64| room / 2.0 + (0.5 - focus) * (size * scale - room).max(0.0);
    [shifted(stage.width, source.width), shifted(stage.height, source.height)]
}

fn place(steps: &mut Steps, stage: &Stage, cut: &Cut, (start, end): (f64, f64), look: &Look, back: bool) -> String {
    let source = &cut.source;
    let mut params = json!({"comp": stage.comp, "item": source.item, "time": start - cut.from, "in": start, "out": end});
    if source.length.is_none() {
        params["time"] = json!(start);
        params["duration"] = json!(end - start);
    }
    let layer = format!("${}.layer", steps.add("layer.addItem", params));
    let same = (stage.width / stage.height - source.width / source.height).abs() < SAME_SHAPE;
    let cover = back || look.fit == "fill" || same;
    let factor = scale(stage, source, cover) * if back { 1.05 } else { cut.zoom };
    let mut set = |path: &str, value: Value| {
        steps.add("prop.set", json!({"comp": stage.comp, "layer": layer, "path": path, "value": value}));
    };
    set("transform/scale", json!([factor * 100.0, factor * 100.0]));
    set("transform/position", json!(position(stage, source, factor, look.focus)));
    if !back && cut.volume != 0.0 && source.sound && !look.mute {
        set("audio/levels", json!([cut.volume, cut.volume]));
    }
    if source.sound && (back || look.mute) {
        steps.add("layer.setSwitch", json!({"comp": stage.comp, "layers": [layer], "switch": "audio", "value": false}));
    }
    if back {
        steps.add("effect.apply", json!({"comp": stage.comp, "layers": [layer], "effect": BLUR}));
        steps.add("prop.set", json!({"comp": stage.comp, "layer": layer, "path": "effects/#1/blurriness", "value": BLUR_AMOUNT}));
        steps.add("prop.set", json!({"comp": stage.comp, "layer": layer, "path": "effects/#1/repeatEdge", "value": true}));
    }
    layer
}

fn is_sound(session: &Session, layer: &Layer) -> bool {
    let item = layer.source.item().and_then(|id| session.project.item(id));
    item.and_then(footage).is_some_and(|footage| footage.kind == FootageKind::Audio)
}

enum Slot {
    Cut,
    Backs,
    Other { track: Value, backdrop: bool },
}

fn own_layers(comp: &Comp) -> Vec<&Layer> {
    let own = comp.timeline_tracks.iter().filter(|track| [TRACK, BACK_TRACK].contains(&track.id.as_str()));
    let ids: HashSet<LayerId> = own.flat_map(|track| track.layers.iter().copied()).collect();
    comp.layers.iter().filter(|layer| ids.contains(&layer.id)).collect()
}

fn tracks(session: &Session, existing: Option<(ItemId, &Comp)>, removed: &HashSet<u64>, clips: &[String], backs: &[String]) -> Value {
    let kept = |id: &&LayerId| !removed.contains(&id.0);
    let mut seen: HashSet<LayerId> = HashSet::new();
    let (mut slots, mut sounds) = (Vec::new(), Vec::new());
    let (mut own, mut own_backs) = (Vec::new(), Vec::new());
    for (id, comp, layer) in existing.into_iter().flat_map(|(id, comp)| comp.layers.iter().map(move |layer| (id, comp, layer))) {
        if seen.contains(&layer.id) {
            continue;
        }
        let track = comp.timeline_tracks.iter().find(|track| track.layers.contains(&layer.id));
        let layers = track.map_or_else(|| vec![layer.id], |track| track.layers.clone());
        seen.extend(&layers);
        let ids: Vec<Value> = layers.iter().filter(kept).map(|id| json!(id.0)).collect();
        match track.map(|track| track.id.as_str()) {
            Some(TRACK) => {
                own.extend(ids);
                slots.push(Slot::Cut);
            }
            Some(BACK_TRACK) => {
                own_backs.extend(ids);
                slots.push(Slot::Backs);
            }
            _ => {
                let sound = track.map_or_else(|| is_sound(session, layer), |track| track.kind == TimelineTrackKind::Audio);
                let label: String = track.map_or(layer.name.as_str(), |track| track.name.as_str()).chars().filter(|letter| !letter.is_control()).take(MAX_TRACK_NAME).collect();
                let label = if label.trim().is_empty() { "Ebene".to_string() } else { label };
                let track_id = track.map_or_else(|| format!("layer-{}", layer.id.0), |track| track.id.clone());
                let entry = json!({"id": track_id, "name": label, "kind": if sound { "audio" } else { "video" }, "layers": ids});
                if sound { sounds.push(entry) } else { slots.push(Slot::Other { track: entry, backdrop: is_backdrop(session, (id, comp), layer) }) }
            }
        }
    }
    own.extend(clips.iter().map(|layer| json!(layer)));
    own_backs.extend(backs.iter().map(|layer| json!(layer)));
    if !slots.iter().any(|slot| matches!(slot, Slot::Cut)) {
        let behind = slots.iter().position(|slot| matches!(slot, Slot::Backs));
        let above_ground = || slots.iter().rposition(|slot| !matches!(slot, Slot::Other { backdrop: true, .. })).map_or(0, |index| index + 1);
        slots.insert(behind.unwrap_or_else(above_ground), Slot::Cut);
    }
    if !slots.iter().any(|slot| matches!(slot, Slot::Backs)) {
        let cut = slots.iter().position(|slot| matches!(slot, Slot::Cut)).unwrap_or_default();
        slots.insert(cut + 1, Slot::Backs);
    }
    let own_track = |id: &str, name: &str, layers: &Vec<Value>| (!layers.is_empty()).then(|| json!({"id": id, "name": name, "kind": "video", "layers": layers}));
    let ordered = slots.into_iter().filter_map(|slot| match slot {
        Slot::Cut => own_track(TRACK, "Schnitt", &own),
        Slot::Backs => own_track(BACK_TRACK, "Hintergrund", &own_backs),
        Slot::Other { track, .. } => Some(track),
    });
    ordered.chain(sounds).collect()
}

fn last_clip(session: &Session, comp: &Comp) -> f64 {
    let own = own_layers(comp);
    let is_film = |layer: &&Layer| is_clip(&session.project, layer) && layer.switches.video && layer.source.item().and_then(|id| session.project.item(id)).and_then(footage).is_some_and(|footage| footage.kind != FootageKind::Still);
    let ends = |layer: &Layer| layer.out_point.seconds();
    if own.is_empty() { comp.layers.iter().filter(is_film).map(ends).fold(0.0, f64::max) } else { own.into_iter().map(ends).fold(0.0, f64::max) }
}

fn replaced(session: &Session, comp: &Comp) -> Result<HashSet<u64>, String> {
    let own = own_layers(comp);
    let names = |layers: &[&Layer]| layers.iter().map(|layer| layer.id.0.to_string()).collect::<Vec<_>>().join(", ");
    if own.is_empty() {
        let clips: Vec<&Layer> = comp.layers.iter().filter(|layer| is_clip(&session.project, layer)).collect();
        return if clips.is_empty() { Ok(HashSet::new()) } else { Err(format!("{NO_CUT} Clips und Bilder liegen in den Ebenen {}.", names(&clips))) };
    }
    let locked: Vec<&Layer> = own.iter().copied().filter(|layer| layer.switches.locked).collect();
    if !locked.is_empty() {
        return Err(format!("Im Schnitt sind Ebenen gesperrt: {}. Nur der Nutzer entsperrt sie. Leg den neuen Schnitt in eine neue Komposition.", names(&locked)));
    }
    Ok(own.into_iter().map(|layer| layer.id.0).collect())
}

fn stage(session: &Session, input: &Value, cuts: &[Cut], replace: bool, steps: &mut Steps) -> Result<Stage, String> {
    if given(input, "comp") {
        let (id, comp) = comp(session, input)?;
        let first = || own_layers(comp).iter().map(|layer| layer.in_point.seconds()).reduce(f64::min).unwrap_or(0.0);
        let after = if replace { first() } else { last_clip(session, comp) };
        let at = number(input, "at").unwrap_or(after).max(0.0);
        return Ok(Stage { comp: json!(id.0), width: f64::from(comp.width), height: f64::from(comp.height), rate: comp.frame_rate.as_f64(), at, existing: Some(id) });
    }
    let (width, height) = new_size(text(input, "format"), &cuts[0].source)?;
    let rate = cuts.iter().find_map(|cut| cut.source.rate).unwrap_or(DEFAULT_RATE);
    let made = steps.add(
        "comp.new",
        json!({"name": text(input, "name").unwrap_or(DEFAULT_NAME), "width": width as u32, "height": height as u32, "frameRate": rate, "duration": length(cuts, rate), "background": "#000000"}),
    );
    Ok(Stage { comp: json!(format!("${made}.comp")), width, height, rate, at: 0.0, existing: None })
}

fn frames(seconds: f64, rate: f64) -> f64 {
    (seconds * rate).round().max(1.0)
}

fn length(cuts: &[Cut], rate: f64) -> f64 {
    cuts.iter().map(|cut| frames(cut.to - cut.from, rate)).sum::<f64>() / rate
}

fn build(backend: &mut Backend, input: &Value) -> Result<String, String> {
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    let cuts = cuts(session, input)?;
    let look = Look { fit: one_of(input, "fit", &["fill", "fit", "blur"])?, focus: number(input, "focus").unwrap_or(0.5).clamp(0.0, 1.0), mute: one_of(input, "sound", &["keep", "mute"])? == "mute" };
    let replace = flag(input, "replace") == Some(true);
    let mut steps = Steps::default();
    let stage = stage(session, input, &cuts, replace, &mut steps)?;
    let existing = stage.existing.and_then(|id| session.project.comp(id));
    let removed = existing.filter(|_| replace).map(|comp| replaced(session, comp)).transpose()?.unwrap_or_default();
    let end = stage.at + length(&cuts, stage.rate);
    let mut stays = end;
    if let Some(comp) = existing {
        if !removed.is_empty() {
            steps.add("edit.clear", json!({"comp": stage.comp, "layers": removed}));
        }
        stays = comp.layers.iter().filter(|layer| !removed.contains(&layer.id.0)).map(|layer| layer.out_point.min(comp.duration).seconds()).fold(end, f64::max);
        if stays != comp.duration.seconds() && (replace || end > comp.duration.seconds()) {
            steps.add("comp.settings", json!({"comp": stage.comp, "duration": stays}));
        }
    }
    let (mut at, mut clips, mut backs, mut spans) = (frames_at(stage.at, stage.rate), Vec::new(), Vec::new(), Vec::new());
    for cut in &cuts {
        let next = at + frames(cut.to - cut.from, stage.rate);
        let span = (at / stage.rate, next / stage.rate);
        let differs = (stage.width / stage.height - cut.source.width / cut.source.height).abs() >= SAME_SHAPE;
        if look.fit == "blur" && differs {
            backs.push(place(&mut steps, &stage, cut, span, &look, true));
        }
        clips.push(place(&mut steps, &stage, cut, span, &look, false));
        spans.push(span);
        at = next;
    }
    let tracks = tracks(session, stage.existing.zip(existing), &removed, &clips, &backs);
    steps.add("comp.setTimelineTracks", json!({"comp": stage.comp, "tracks": tracks}));
    steps.add("comp.open", json!({"comp": stage.comp}));
    let done = backend.exec("engine.batch", json!({"steps": steps.0, "label": "Rohschnitt"})).map_err(|error| error.to_string())?;
    let results = list(&done, "results");
    let made = |reference: &str| {
        let step: usize = reference.trim_start_matches('$').split('.').next()?.parse().ok()?;
        results.get(step - 1)?["layer"].as_u64()
    };
    let comp = stage.existing.map(|id| id.0).or_else(|| results.first()?["comp"].as_u64()).unwrap_or_default();
    let mut lines = vec![format!("Komposition {comp}, {}×{}, {} B/s, {} Clips, {} s.", stage.width, stage.height, seconds(stage.rate), cuts.len(), seconds(end))];
    for ((cut, layer), (from, to)) in cuts.iter().zip(&clips).zip(spans) {
        lines.push(format!("Ebene {}: {}–{} = Element {} {}–{}", made(layer).unwrap_or_default(), seconds(from), seconds(to), cut.source.item, seconds(cut.from), seconds(cut.to)));
    }
    if replace && stays > end {
        lines.push(format!("Andere Ebenen reichen bis {} s, dort endet das Video. Passe sie an, wenn es kürzer sein soll.", seconds(stays)));
    }
    Ok(lines.join("\n"))
}

fn frames_at(seconds: f64, rate: f64) -> f64 {
    (seconds * rate).round()
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let input = input.clone();
    host.change(move |backend| build(backend, &input)).await.map(ToolOutput::from)
}

#[cfg(test)]
#[path = "rough_cut_tests.rs"]
mod tests;
