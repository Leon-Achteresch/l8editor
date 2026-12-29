use l8engine_keyframe::Value as KV;
use l8engine_project::PropGroup;
use l8engine_project::build::{self, Ids};

use super::keys::{Curve, Key, OUT, key};
use super::sound::{Sound, Tempo, word_times};
use super::stage::{Area, Handle, INK, Lettering, PAPER, Stage, mixed, readable_on};
use super::values::Values;
use super::words::{Pace, Page, Word, joined, pages};

const TEXT: f64 = 76.0;
const GROWTH: f64 = 1.7;
const GLIDE: f64 = 0.16;
const GLIDE_SHARE: f64 = 0.55;
const FADE: f64 = 0.5;
const POP: f64 = 0.08;

const MARKER_SIZE: &str = "contents/group/contents/rect/size";
const MARKER_PLACE: &str = "contents/group/transform/position";

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Spot {
    pub area: Area,
    pub line: usize,
}

pub fn size_factor(values: &Values) -> f64 {
    match values.text("size") {
        "small" => 0.76,
        "large" => 1.3,
        _ => 1.0,
    }
}

pub fn centre_of(stage: &Stage, place: &str, height: f64) -> [f64; 2] {
    let safe = stage.safe;
    let y = match place {
        "top" => safe.y + height / 2.0,
        "bottom" => safe.bottom() - height / 2.0,
        _ => safe.center()[1],
    };
    [safe.center()[0], y]
}

pub fn word_animator(ids: &mut Ids, name: &str, kind: &str, value: KV) -> PropGroup {
    let mut properties = build::text_anim_props(ids, kind, false);
    if let Some(property) = properties.last_mut() {
        property.value = value;
    }
    let mut animator = build::text_animator(ids, name, properties);
    if let Some(advanced) = animator.group_mut("selectors/rangeSelector/advanced") {
        for (name, choice) in [("units", 1), ("basedOn", 2)] {
            if let Some(property) = advanced.get_mut(name) {
                property.value = KV::Enum(choice);
            }
        }
    }
    animator
}

pub fn select_words(stage: &mut Stage, text: Handle, animator: usize, times: &[f64], trail: bool) {
    let path = |side: &str| format!("text/animators/#{}/selectors/rangeSelector/{side}", animator + 1);
    let steps = |shift: f64| -> Vec<Key> {
        let early = times.first().is_some_and(|first| *first > 0.0).then(|| key(0.0, &[0.0], Curve::Hold));
        early.into_iter().chain(times.iter().enumerate().map(|(index, time)| key(*time, &[index as f64 + shift], Curve::Hold))).collect()
    };
    if !trail {
        stage.keys(text, &path("start"), &steps(0.0));
    }
    stage.keys(text, &path("end"), &steps(1.0));
}

pub fn add_animator(stage: &mut Stage, text: Handle, name: &str, kind: &str, value: KV) -> usize {
    let animator = word_animator(&mut Ids(&mut stage.project.next_id), name, kind, value);
    let Some(animators) = stage.layer(text).and_then(|layer| layer.props.group_mut("text/animators")) else { return 0 };
    animators.children.push(animator.into());
    animators.children.len() - 1
}

fn spot(shape: &str, word: &Word, size: f64) -> Spot {
    let area = word.area;
    let area = match shape {
        "line" => Area::new(area.x, area.y + size * 1.05, area.width, size * 0.13),
        "pen" => Area::new(area.x - size * 0.1, area.y + size * 0.2, area.width + size * 0.2, size * 0.86),
        _ => area.grown(size * 0.12, size * 0.02),
    };
    Spot { area, line: word.line }
}

pub fn marker(stage: &mut Stage, shape: &str, color: [f64; 4], size: f64) -> Handle {
    let unit = Area::new(-0.5, -0.5, 1.0, 1.0);
    let mut group = if shape == "frame" { stage.frame_line("Marker", unit, 0.0, color, size * 0.09) } else { stage.block("Marker", unit, 0.0, color) };
    let (radius, slant) = match shape {
        "line" => (0.07, 0.0),
        "pen" => (0.12, 9.0),
        _ => (0.18, 0.0),
    };
    for (path, value) in [("contents/rect/roundness", radius * size), ("transform/skew", slant)] {
        if let Some(property) = group.prop_mut(path) {
            property.value = KV::Scalar(value);
        }
    }
    stage.shape("Marker", vec![group])
}

pub fn glide(stage: &mut Stage, marker: Handle, spots: &[Spot], times: &[f64], jump: bool, wipe: bool) {
    let (mut sizes, mut places) = (Vec::new(), Vec::new());
    let mut put = |at: f64, area: Area, next: Curve| {
        sizes.push(key(at, &[area.width, area.height], next));
        places.push(key(at, &area.center(), next));
    };
    let mut before: Option<&Spot> = None;
    for (spot, span) in spots.iter().zip(times.windows(2)) {
        let [from, to] = span else { continue };
        let area = spot.area;
        let first = if wipe { Area { width: area.height * 0.1, ..area } } else { area.grown(area.height * -POP, area.height * -POP) };
        let start = before.filter(|earlier| earlier.line == spot.line).map_or(first, |earlier| earlier.area);
        if jump {
            put(*from, area, Curve::Hold);
        } else {
            put(*from, start, OUT);
            put(from + GLIDE.min((to - from) * GLIDE_SHARE), area, Curve::Hold);
        }
        before = Some(spot);
    }
    stage.keys(marker, MARKER_SIZE, &sizes);
    stage.keys(marker, MARKER_PLACE, &places);
}

fn growing(spots: &[Spot], line: usize) -> (usize, Vec<Spot>) {
    let mut full: Option<Area> = None;
    let grown = spots
        .iter()
        .filter(|spot| spot.line == line)
        .map(|spot| {
            let area = full.map_or(spot.area, |before| joined(before, spot.area));
            full = Some(area);
            Spot { area, line }
        })
        .collect();
    (spots.iter().position(|spot| spot.line == line).unwrap_or(0), grown)
}

pub fn panel(stage: &mut Stage, values: &Values, area: Area) -> Option<Handle> {
    if stage.backing(values) != "panel" {
        return None;
    }
    let color = if readable_on(values.color("textColor")) == INK { INK } else { mixed(INK, PAPER, 0.94) };
    let block = stage.block("Fläche", area, stage.px(34.0), color);
    let handle = stage.shape("Fläche", vec![block]);
    stage.set(handle, "transform/opacity", &[72.0]);
    Some(handle)
}

struct Show<'a> {
    page: &'a Page,
    name: String,
    times: Vec<f64>,
    from: f64,
    to: f64,
}

fn show(stage: &mut Stage, values: &Values, style: &Lettering, show: &Show) -> Vec<Handle> {
    let Show { page, name, times, from, to } = show;
    let size = page.size;
    let panelled = stage.backing(values) == "panel";
    let centre = centre_of(stage, values.text("place"), page.bounds.height + if panelled { size } else { 0.0 });
    let at = [centre[0], centre[1] - page.bounds.center()[1]];
    let (shape, color, trail) = (values.text("shape"), values.color("color"), values.on("trail"));
    let covers = matches!(shape, "block" | "pen");
    let mut parts: Vec<Handle> = panel(stage, values, page.bounds.grown(size * 0.55, size * 0.45)).into_iter().collect();
    let spots: Vec<Spot> = page.words.iter().map(|word| spot(shape, word, size)).collect();
    let runs = if trail { (0..=spots.last().map_or(0, |spot| spot.line)).map(|line| growing(&spots, line)).collect() } else { vec![(0, spots)] };
    for (first, spots) in runs.into_iter().filter(|(_, spots)| !spots.is_empty()) {
        let handle = marker(stage, shape, color, size);
        let own: Vec<f64> = times.iter().skip(first).take(spots.len() + 1).copied().collect();
        glide(stage, handle, &spots, &own, values.text("motion") == "jump", !covers);
        stage.show(handle, own.first().copied().unwrap_or(*from), *to);
        parts.push(handle);
    }
    let doc = Lettering { size, ..*style }.boxed(&page.text, page.box_size[0], page.box_size[1]);
    let text = stage.text(name, doc, at);
    if covers {
        let animator = add_animator(stage, text, "Aktives Wort", "fillColor", KV::Color(readable_on(color)));
        let starts: Vec<f64> = times.iter().take(page.words.len()).copied().collect();
        select_words(stage, text, animator, &starts, trail);
    }
    if stage.backing(values) == "shadow" {
        stage.shadow(text, 55.0);
    }
    for part in &parts {
        stage.set(*part, "transform/position", &at);
    }
    for part in parts.iter().take(usize::from(panelled)).chain([&text]) {
        stage.show(*part, *from, *to);
    }
    parts.push(text);
    parts
}

pub fn build(stage: &mut Stage, values: &Values, sound: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let size = stage.px(TEXT) * size_factor(values);
    let style = stage.lettering(values, size);
    let area = [stage.safe.width - size * 0.5, stage.safe.height * 0.86];
    let pages = pages(&style, values.text("text"), area, [size, size * GROWTH]);
    let words: Vec<String> = pages.iter().flat_map(|page| page.words.iter().map(|word| word.text.clone())).collect();
    let tempo = Tempo { start: values.number("startSpeed"), end: values.number("endSpeed"), pace: Pace::named(values.text("curve")), lead: true };
    let times = word_times(sound, &tempo, &words, stage.rate);
    let time = |index: usize| times.get(index).copied();
    let end = times.last().copied().unwrap_or(0.0) + values.number("hold");
    let mut last = Vec::new();
    for (index, page) in pages.iter().enumerate() {
        let name = if pages.len() > 1 { format!("Text {}", index + 1) } else { "Text".into() };
        let from = if index == 0 { 0.0 } else { time(page.first).unwrap_or(0.0) };
        let to = pages.get(index + 1).and_then(|next| time(next.first)).unwrap_or(end);
        let times = times.iter().skip(page.first).take(page.words.len() + 1).copied().collect();
        last = show(stage, values, &style, &Show { page, name, times, from, to });
    }
    if values.text("ending") == "fade" {
        for part in last {
            stage.fade_out(part, end, FADE);
        }
    }
    Ok(end)
}
