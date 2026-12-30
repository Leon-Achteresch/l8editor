use super::level::Bounds;
use super::moments::{Moment, Room};
use super::quiet::Quiet;
use super::things::{Key, Kind, Shot, Thing, area, shared};
use crate::studio::tools::input::seconds;
use std::collections::HashMap;

const MOST_LINES: usize = 34;
const MOST_FACTS: usize = 4;
const SHOWN_CHARS: usize = 40;
const LEAST_TOLD: f64 = 0.03;
const COVERED: f64 = 0.08;
const TEXT_MEETING: f64 = 0.15;
const FACE_MEETING: f64 = 0.1;
const MOVED: f64 = 0.01;
const DRIFT: f64 = 0.35;
const GROWN: f64 = 0.04;
const TURNED: f64 = 3.0;

pub struct Head {
    pub title: String,
    pub size: [f64; 2],
    pub notes: Vec<String>,
}

pub struct Row<'a> {
    pub number: usize,
    pub seen: Vec<(usize, &'a Thing)>,
}

fn percent(share: f64) -> String {
    format!("{:.0}", share * 100.0)
}

fn short(text: &str) -> String {
    if text.chars().count() <= SHOWN_CHARS { text.to_string() } else { format!("{}…", text.chars().take(SHOWN_CHARS).collect::<String>().trim_end()) }
}

pub fn place([left, top, right, bottom]: Bounds, [width, height]: [f64; 2]) -> String {
    let span = |from: f64, to: f64, whole: f64| format!("{:.0}–{:.0} ({}–{} %)", from, to, percent(from / whole), percent(to / whole));
    format!("x {}, y {}", span(left, right, width), span(top, bottom, height))
}

fn kind(kind: Kind) -> &'static str {
    match kind {
        Kind::Text => "Text",
        Kind::Shape => "Form",
        Kind::Solid => "Farbfläche",
        Kind::Picture => "Bild",
        Kind::Video => "Video",
        Kind::Scene => "Komposition",
        Kind::Model => "3D-Modell",
        Kind::CodeScene => "Code-Szene",
        Kind::CodeObject => "Objekt",
        Kind::Face => "Gesicht",
        Kind::Subject => "Hauptmotiv (geschätzt)",
    }
}

fn weight(thing: &Thing) -> f64 {
    let kind = match thing.kind {
        Kind::Face => 6.0,
        Kind::Text => 5.0,
        Kind::CodeObject | Kind::Subject | Kind::Model | Kind::CodeScene => 3.0,
        Kind::Picture | Kind::Video | Kind::Scene => 2.5,
        Kind::Shape | Kind::Solid => 1.0,
    };
    kind * (area(thing.bounds) * (1.0 - thing.outside) * (1.0 - thing.covered)).max(1.0).powf(0.25)
}

pub fn rows(moments: &[Moment]) -> (Vec<Row<'_>>, Vec<&Thing>) {
    let mut places: HashMap<&Key, usize> = HashMap::new();
    let mut rows: Vec<Row> = Vec::new();
    for (index, moment) in moments.iter().enumerate() {
        let mut after = 0;
        for thing in &moment.things {
            if let Some(row) = places.get(&thing.key).copied() {
                rows[row].seen.push((index, thing));
                after = row + 1;
            } else {
                let at = if index == 0 { rows.len() } else { after };
                places.values_mut().filter(|place| **place >= at).for_each(|place| *place += 1);
                places.insert(&thing.key, at);
                rows.insert(at, Row { number: 0, seen: vec![(index, thing)] });
                after = at + 1;
            }
        }
    }
    let mut ranked: Vec<(usize, f64)> = rows.iter().enumerate().map(|(index, row)| (index, row.seen.iter().map(|(_, thing)| weight(thing)).fold(0.0, f64::max))).collect();
    ranked.sort_by(|a, b| b.1.total_cmp(&a.1));
    let dropped: Vec<usize> = ranked.into_iter().skip(MOST_LINES).map(|(index, _)| index).collect();
    let (mut kept, mut left) = (Vec::new(), Vec::new());
    for (index, row) in rows.into_iter().enumerate() {
        if dropped.contains(&index) {
            left.push(row.seen[0].1);
        } else {
            kept.push(Row { number: kept.len() + 1, ..row });
        }
    }
    (kept, left)
}

fn title(thing: &Thing) -> String {
    let layer = thing.layer.map(|layer| format!("Ebene {layer} ")).unwrap_or_default();
    let within = thing.comp.map(|comp| format!("in Komposition {} ", comp.0)).unwrap_or_default();
    let named = Some(short(&thing.name)).filter(|name| !name.is_empty() && thing.text.as_ref().is_none_or(|text| !text.starts_with(thing.name.as_str())));
    let name = named.map(|name| format!(" „{name}“")).unwrap_or_default();
    let text = thing.text.as_ref().map(|text| if thing.kind == Kind::Text { format!(" „{}“", short(text)) } else { format!(" mit Text „{}“", short(text)) }).unwrap_or_default();
    format!("{layer}{within}{}{name}{text}", kind(thing.kind))
}

fn measure(value: f64) -> String {
    if value.abs() < 100.0 { seconds(value) } else { format!("{value:.0}") }
}

fn facing([yaw, pitch]: [f64; 2]) -> String {
    let mut out = Vec::new();
    if yaw.abs() > 90.0 {
        out.push("zeigt die Rückseite".to_string());
    } else if yaw.abs() >= TURNED {
        out.push(format!("{:.0}° nach {} gedreht", yaw.abs(), if yaw > 0.0 { "rechts" } else { "links" }));
    }
    if pitch.abs() >= TURNED {
        out.push(format!("{:.0}° nach {} geneigt", pitch.abs(), if pitch > 0.0 { "oben" } else { "unten" }));
    }
    if out.is_empty() { "zeigt gerade zur Kamera".into() } else { out.join(", ") }
}

fn state(thing: &Thing, numbers: &HashMap<&Key, usize>) -> Vec<String> {
    let mut out = Vec::new();
    if thing.outside >= LEAST_TOLD && !thing.fills {
        out.push(format!("{} % außerhalb", percent(thing.outside)));
    }
    if thing.covered >= LEAST_TOLD {
        let by = thing.covered_by.as_ref().and_then(|key| numbers.get(key)).map(|number| format!(" von {number}")).unwrap_or_default();
        out.push(format!("{} % verdeckt{by}", percent(thing.covered)));
    }
    if thing.opacity < 0.985 {
        out.push(format!("Deckkraft {} %", percent(thing.opacity)));
    }
    if let Some(space) = &thing.space {
        let facing = space.facing.map(|facing| format!(", {}", self::facing(facing))).unwrap_or_default();
        out.push(format!("im Raum {}, Abstand {}{facing}", space.position.map(measure).join(", "), measure(space.distance)));
    }
    out
}

fn center([left, top, right, bottom]: Bounds) -> [f64; 2] {
    [(left + right) / 2.0, (top + bottom) / 2.0]
}

fn movement(from: (f64, Bounds), to: (f64, Bounds), size: [f64; 2]) -> Option<String> {
    let time = (to.0 - from.0).abs().max(1e-3);
    let (a, b) = (center(from.1), center(to.1));
    let way = [b[0] - a[0], b[1] - a[1]];
    let length = way[0].hypot(way[1]);
    let mut out = Vec::new();
    if length > size[0].min(size[1]) * MOVED {
        let across = if way[0].abs() < length * DRIFT { "" } else if way[0] > 0.0 { "rechts" } else { "links" };
        let down = if way[1].abs() < length * DRIFT { "" } else if way[1] > 0.0 { "unten" } else { "oben" };
        let toward = [across, down].iter().filter(|word| !word.is_empty()).copied().collect::<Vec<_>>().join(" ");
        out.push(format!("wandert nach {toward}, {:.0} px/s", length / time));
    }
    let growth = (area(to.1) / area(from.1).max(1.0)).sqrt() - 1.0;
    if growth.abs() > GROWN {
        out.push(format!("{} {} %", if growth > 0.0 { "wächst um" } else { "schrumpft um" }, percent(growth.abs())));
    }
    (!out.is_empty()).then(|| out.join(", "))
}

fn row_line(row: &Row, moments: &[Moment], size: [f64; 2], numbers: &HashMap<&Key, usize>) -> String {
    let (_, first) = row.seen[0];
    let spot = |thing: &Thing| if thing.fills { "füllt das Bild".to_string() } else { place(thing.bounds, size) };
    let mut out = format!("{} {}: {}", row.number, title(first), spot(first));
    for fact in state(first, numbers) {
        out.push_str(&format!("; {fact}"));
    }
    if moments.len() < 2 {
        return out;
    }
    if row.seen.len() < moments.len() {
        let times: Vec<String> = row.seen.iter().map(|(index, _)| seconds(moments[*index].time)).collect();
        out.push_str(&format!("; nur bei {} s", times.join(", ")));
    }
    let slack = size[0].min(size[1]) * MOVED;
    let mut last = first;
    for (index, thing) in row.seen.iter().skip(1) {
        let moved = (0..4).any(|side| (thing.bounds[side] - last.bounds[side]).abs() > slack);
        let hidden = (thing.covered - last.covered).abs() > COVERED;
        if moved || hidden {
            let covered = if hidden { format!(", {} % verdeckt", percent(thing.covered)) } else { String::new() };
            out.push_str(&format!(" | {} s: {}{covered}", seconds(moments[*index].time), spot(thing)));
            last = thing;
        }
    }
    let (end, final_thing) = row.seen[row.seen.len() - 1];
    if let Some(moved) = movement((moments[row.seen[0].0].time, first.bounds), (moments[end].time, final_thing.bounds), size).filter(|_| !first.fills || !final_thing.fills) {
        out.push_str(&format!(" → {moved}"));
    }
    out
}

fn overlaps(moment: &Moment, numbers: &HashMap<&Key, usize>) -> Vec<(String, String)> {
    let number = |thing: &Thing| numbers.get(&thing.key).copied();
    let texts: Vec<&Thing> = moment.things.iter().filter(|thing| thing.kind == Kind::Text || (thing.kind == Kind::CodeObject && thing.text.is_some())).collect();
    let mut out = Vec::new();
    for text in &texts {
        let (Some(own), Some(by)) = (number(text), text.covered_by.as_ref().and_then(|key| numbers.get(key))) else { continue };
        if text.covered >= COVERED {
            out.push((format!("{own}/{by}"), format!("Schrift {own} ist zu {} % von {by} verdeckt", percent(text.covered))));
        }
    }
    for (index, a) in texts.iter().enumerate() {
        for b in &texts[index + 1..] {
            let (Some(a_number), Some(b_number)) = (number(a), number(b)) else { continue };
            if a.layer == b.layer || a.text == b.text || shared(a.bounds, b.bounds) < TEXT_MEETING * area(a.bounds).min(area(b.bounds)) {
                continue;
            }
            out.push((format!("{b_number}/{a_number}"), format!("Schrift {a_number} liegt über Schrift {b_number}")));
        }
        for face in moment.things.iter().filter(|thing| thing.kind == Kind::Face) {
            if let (Some(a_number), Some(face_number)) = (number(a), number(face))
                && shared(a.bounds, face.bounds) > FACE_MEETING * area(face.bounds) {
                out.push((format!("{face_number}/{a_number}"), format!("Schrift {a_number} liegt auf Gesicht {face_number}")));
            }
        }
    }
    out
}

fn cut_off(thing: &Thing, [width, height]: [f64; 2]) -> Option<String> {
    let [left, top, right, bottom] = thing.bounds;
    let spans = (left < 0.0 && right > width) || (top < 0.0 && bottom > height);
    if thing.fills || thing.outside < LEAST_TOLD || (spans && thing.kind != Kind::Text) || matches!(thing.kind, Kind::Solid) {
        return None;
    }
    let sides = [("links", -left), ("oben", -top), ("rechts", right - width), ("unten", bottom - height)];
    let told: Vec<String> = sides.iter().filter(|(_, over)| *over >= 1.0).map(|(side, over)| format!("{side} {over:.0} px")).collect();
    (!told.is_empty()).then(|| told.join(", "))
}

fn at_times<T>(moments: &[Moment], facts: impl Fn(&Moment) -> Vec<(String, T)>) -> Vec<(T, Option<f64>)> {
    let mut known: Vec<String> = Vec::new();
    let mut out = Vec::new();
    for moment in moments {
        for (key, fact) in facts(moment) {
            if !known.contains(&key) {
                known.push(key);
                out.push((fact, (moments.len() > 1).then_some(moment.time)));
            }
        }
    }
    out
}

fn joined(facts: Vec<(String, Option<f64>)>, none: &str) -> String {
    if facts.is_empty() {
        return none.into();
    }
    let more = facts.len().saturating_sub(MOST_FACTS);
    let mut told: Vec<String> = facts.into_iter().take(MOST_FACTS).map(|(fact, time)| time.map(|time| format!("{fact} (bei {} s)", seconds(time))).unwrap_or(fact)).collect();
    if more > 0 {
        told.push(format!("{more} weitere"));
    }
    told.join("; ")
}

fn free(areas: &[Quiet], size: [f64; 2]) -> String {
    if areas.is_empty() {
        return "keine ruhige Fläche groß genug für Schrift, Fläche dahinter legen".into();
    }
    let told = |(index, quiet): (usize, &Quiet)| {
        let ink = if quiet.bright_text { "helle" } else { "dunkle" };
        format!("F{} {}, {}, Helligkeit {} %, {ink} Schrift ({:.0}:1)", index + 1, place(quiet.bounds, size), quiet.calm, percent(quiet.light), quiet.contrast)
    };
    areas.iter().enumerate().map(told).collect::<Vec<_>>().join("; ")
}

fn room_line(rooms: &[Room], moments: &[Moment], size: [f64; 2]) -> String {
    let told = |room: &Room| {
        let times: Vec<String> = room.places.iter().map(|place| seconds(moments[*place].time)).collect();
        format!("bei {} s {}", times.join(", "), free(&room.areas, size))
    };
    if let [room] = rooms { free(&room.areas, size) } else { rooms.iter().map(told).collect::<Vec<_>>().join("; ") }
}

fn shot_lines(moments: &[Moment]) -> Vec<String> {
    let told = |shot: &Shot| {
        let name = if shot.name.is_empty() { String::new() } else { format!(" „{}“", short(&shot.name)) };
        format!("Ebene {}{name} zeigt Komposition {} im ganzen Bild, dort {} s", shot.layer, shot.comp.0, seconds(shot.time))
    };
    let facts = at_times(moments, |moment| moment.shots.iter().map(|shot| (format!("{}/{}", shot.layer, shot.comp.0), told(shot))).collect());
    facts.into_iter().map(|(fact, time)| time.map(|time| format!("{fact} (bei {} s).", seconds(time))).unwrap_or_else(|| format!("{fact}."))).collect()
}

pub fn told(head: &Head, moments: &[Moment], rooms: &[Room]) -> String {
    let free = room_line(rooms, moments, head.size);
    let (rows, dropped) = rows(moments);
    let numbers: HashMap<&Key, usize> = rows.iter().map(|row| (&row.seen[0].1.key, row.number)).collect();
    let times: Vec<String> = moments.iter().map(|moment| seconds(moment.time)).collect();
    let when = if moments[0].still { String::new() } else { format!(", bei {} s", times.join(", ")) };
    let mut lines = vec![format!("{}, {:.0}×{:.0} px{when}. Kästen in px ab links oben, in Klammern % des Bildes, vorn nach hinten:", head.title, head.size[0], head.size[1])];
    lines.extend(shot_lines(moments));
    lines.extend(rows.iter().map(|row| row_line(row, moments, head.size, &numbers)));
    if rows.is_empty() {
        lines.push("Nichts zu sehen.".into());
    }
    if !dropped.is_empty() {
        let layers: Vec<String> = dropped.iter().filter_map(|thing| thing.layer).take(20).map(|layer| layer.to_string()).collect();
        lines.push(format!("Dazu {} kleinere: Ebenen {}.", dropped.len(), layers.join(", ")));
    }
    let mut unseen: Vec<u64> = moments.iter().flat_map(|moment| moment.invisible.iter().copied()).filter(|layer| rows.iter().all(|row| row.seen[0].1.layer != Some(*layer))).collect();
    unseen.sort_unstable();
    unseen.dedup();
    if !unseen.is_empty() {
        lines.push(format!("Durchsichtig: Ebenen {}.", unseen.iter().take(20).map(u64::to_string).collect::<Vec<_>>().join(", ")));
    }
    lines.extend(head.notes.iter().cloned());
    let cuts = at_times(moments, |moment| {
        moment.things.iter().filter_map(|thing| Some((format!("{:?}", thing.key), format!("{} {}", numbers.get(&thing.key)?, cut_off(thing, head.size)?)))).collect()
    });
    lines.push(format!("Überlappt: {}.", joined(at_times(moments, |moment| overlaps(moment, &numbers)), "nichts Störendes")));
    lines.push(format!("Angeschnitten: {}.", joined(cuts, "nichts")));
    lines.push(format!("Frei: {free}."));
    lines.join("\n")
}

#[cfg(test)]
#[path = "table_tests.rs"]
mod tests;
