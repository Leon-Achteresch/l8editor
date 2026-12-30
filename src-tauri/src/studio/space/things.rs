use super::alone::{self, Chain, Seen};
use super::level::{Bounds, Level, Space, Spot, around};
use crate::studio::stage::layout_at;
use crate::studio::stage::types::StageObject;
use crate::studio::tools::cuts::Scenery;
use l8engine_engine::color::BlendMode;
use l8engine_engine::project::{Comp, FootageKind, ItemId, ItemKind, Layer, LayerSource};
use l8engine_engine::time::Tick;
use rayon::prelude::*;
use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const MOST_LEVELS: usize = 4;
const MOST_MEASURED: usize = 90;
const LEAST_OPACITY: f64 = 0.01;
const FULL: f64 = 0.95;
const FULL_SLACK: f64 = 1.0;
const TIGHTER: f64 = 2.0;
const SMALLEST: f64 = 0.5;
const NOTICED: u64 = 64;
const MOST_INNER_TEXTS: usize = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Kind {
    Text,
    Shape,
    Solid,
    Picture,
    Video,
    Scene,
    Model,
    CodeScene,
    CodeObject,
    Face,
    Subject,
}

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub enum Key {
    Layer(Vec<u64>),
    Object(Vec<u64>, String, usize),
    Found(Kind, usize),
}

#[derive(Clone, Debug)]
pub struct Thing {
    pub key: Key,
    pub kind: Kind,
    pub name: String,
    pub text: Option<String>,
    pub layer: Option<u64>,
    pub comp: Option<ItemId>,
    pub outline: Vec<Spot>,
    pub bounds: Bounds,
    pub outside: f64,
    pub covered: f64,
    pub covered_by: Option<Key>,
    pub opacity: f64,
    pub fills: bool,
    pub space: Option<Space>,
}

pub struct Shot {
    pub comp: ItemId,
    pub layer: u64,
    pub name: String,
    pub time: f64,
}

#[derive(Default)]
pub struct Gathered {
    pub things: Vec<Thing>,
    pub shots: Vec<Shot>,
    pub invisible: Vec<u64>,
    pub unmeasured: usize,
}

struct Found {
    thing: Thing,
    chain: Chain,
    covers: bool,
    exact: bool,
    part: bool,
}

struct Layout {
    size: [f64; 2],
    objects: Vec<StageObject>,
}

struct Walk<'a> {
    scenery: &'a Scenery,
    frame: [f64; 2],
    found: Vec<Found>,
    shots: Vec<Shot>,
    invisible: Vec<u64>,
}

pub fn area([left, top, right, bottom]: Bounds) -> f64 {
    (right - left).max(0.0) * (bottom - top).max(0.0)
}

pub fn shared(a: Bounds, b: Bounds) -> f64 {
    area([a[0].max(b[0]), a[1].max(b[1]), a[2].min(b[2]), a[3].min(b[3])])
}

pub fn clipped(points: &[Spot], [width, height]: [f64; 2]) -> Vec<Spot> {
    let sides: [(usize, f64, f64); 4] = [(0, 0.0, 1.0), (0, width, -1.0), (1, 0.0, 1.0), (1, height, -1.0)];
    sides.iter().fold(points.to_vec(), |points, (axis, limit, sign)| {
        let depth = |point: &Spot| (point[*axis] - limit) * sign;
        let mut out = Vec::with_capacity(points.len() + 1);
        for (index, point) in points.iter().enumerate() {
            let next = points[(index + 1) % points.len()];
            if depth(point) >= 0.0 {
                out.push(*point);
            }
            if (depth(point) >= 0.0) != (depth(&next) >= 0.0) {
                let share = depth(point) / (depth(point) - depth(&next));
                out.push([point[0] + (next[0] - point[0]) * share, point[1] + (next[1] - point[1]) * share]);
            }
        }
        out
    })
}

pub fn size_of(points: &[Spot]) -> f64 {
    let turn: f64 = points.iter().enumerate().map(|(index, a)| (a, points[(index + 1) % points.len()])).map(|(a, b)| a[0] * b[1] - b[0] * a[1]).sum();
    turn.abs() / 2.0
}

pub fn corners([left, top, right, bottom]: Bounds) -> Vec<Spot> {
    vec![[left, top], [right, top], [right, bottom], [left, bottom]]
}

fn outside(points: &[Spot], frame: [f64; 2]) -> f64 {
    (1.0 - size_of(&clipped(points, frame)) / size_of(points).max(SMALLEST)).clamp(0.0, 1.0)
}

fn fills(bounds: Bounds, [width, height]: [f64; 2]) -> bool {
    let slack = [width * (1.0 - FULL) / 2.0 + FULL_SLACK, height * (1.0 - FULL) / 2.0 + FULL_SLACK];
    bounds[0] <= slack[0] && bounds[1] <= slack[1] && bounds[2] >= width - slack[0] && bounds[3] >= height - slack[1]
}

fn is_straight(outline: &[Spot]) -> bool {
    matches!(outline, [a, b, c, _] if (a[1] - b[1]).abs() < SMALLEST && (b[0] - c[0]).abs() < SMALLEST)
}

fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

impl<'a> Walk<'a> {
    fn kind(&self, layer: &Layer) -> Kind {
        let of_item = |item: ItemId| match self.scenery.project.item(item).map(|item| &item.kind) {
            Some(ItemKind::Footage(footage)) if footage.kind == FootageKind::Still => Kind::Picture,
            _ => Kind::Video,
        };
        match layer.source {
            LayerSource::Text => Kind::Text,
            LayerSource::Shape => Kind::Shape,
            LayerSource::Comp { .. } => Kind::Scene,
            LayerSource::Footage { item } => of_item(item),
            LayerSource::Model { .. } | LayerSource::Primitive { .. } => Kind::Model,
            _ => Kind::Solid,
        }
    }

    fn text_of(level: &Level, layer: &Layer) -> Option<String> {
        let own = layer.props.prop("text/sourceText")?;
        let value = level.context.value(layer, own);
        value.as_text().map(|document| one_line(&document.text)).filter(|text| !text.is_empty())
    }

    fn inner_texts(&self, level: &Level<'a>, layer: &Layer, depth: usize) -> Vec<String> {
        let Some((_, inner)) = level.inside(self.scenery, layer).filter(|_| depth < MOST_LEVELS) else { return Vec::new() };
        let shown = |layer: &&Layer| layer.has_video() && !layer.switches.guide && layer.is_active_at(inner.context.time) && inner.context.opacity(layer) > LEAST_OPACITY;
        let texts = inner.context.comp.layers.iter().filter(shown).flat_map(|layer| match layer.source {
            LayerSource::Text => Self::text_of(&inner, layer).into_iter().collect(),
            LayerSource::Comp { .. } => self.inner_texts(&inner, layer, depth + 1),
            _ => Vec::new(),
        });
        texts.take(MOST_INNER_TEXTS).collect()
    }

    fn ordered(level: &Level<'a>) -> Vec<&'a Layer> {
        let comp: &'a Comp = level.context.comp;
        let solo = comp.any_solo();
        let shown = |layer: &&Layer| layer.has_video() && !layer.environment && !layer.switches.guide && !layer.switches.adjustment && (!solo || layer.switches.solo) && layer.is_active_at(level.context.time);
        let mut layers: Vec<&Layer> = comp.layers.iter().filter(shown).collect();
        let depth = |layer: &&Layer| level.space(layer).map_or(f64::INFINITY, |space| space.depth);
        layers.chunk_by_mut(|a, b| a.is_3d() && b.is_3d()).filter(|run| run.len() > 1).for_each(|run| run.sort_by(|a, b| depth(a).total_cmp(&depth(b))));
        layers
    }

    fn visit(&mut self, id: ItemId, level: &Level<'a>, above: &Chain, dim: f64, covers: bool) {
        for layer in Self::ordered(level) {
            let opacity = dim * level.context.opacity(layer);
            if opacity <= LEAST_OPACITY {
                self.invisible.push(layer.id.0);
                continue;
            }
            let outline = level.shape(layer);
            let Some(bounds) = around(&outline) else { continue };
            if size_of(&outline) < SMALLEST || outside(&outline, self.frame) >= 1.0 {
                continue;
            }
            let covers = covers && matches!(layer.blend_mode, BlendMode::Normal);
            let mut chain = above.clone();
            chain.push((id, layer.id));
            if let Some((inner_id, inner)) = level.inside(self.scenery, layer).filter(|(_, inner)| inner.context.comp.addon.is_none() && above.len() + 1 < MOST_LEVELS && fills(bounds, self.frame)) {
                self.shots.push(Shot { comp: inner_id, layer: layer.id.0, name: self.name(layer), time: inner.context.time.seconds() });
                self.visit(inner_id, &inner, &chain, opacity, covers);
                continue;
            }
            let layout = self.layout(level, layer);
            let kind = if layout.is_some() { Kind::CodeScene } else { self.kind(layer) };
            let text = match kind {
                Kind::Text => Self::text_of(level, layer),
                Kind::Scene => Some(self.inner_texts(level, layer, chain.len()).join(" / ")).filter(|text| !text.is_empty()),
                _ => None,
            };
            if kind == Kind::Text && text.is_none() {
                continue;
            }
            let plain = layer.masks().is_none_or(|masks| masks.children.is_empty()) && layer.track_matte.is_none() && !(layer.switches.effects && layer.effects().is_some_and(|effects| effects.groups().any(|effect| effect.enabled)));
            let exact = plain && above.is_empty() && (kind == Kind::Solid || (matches!(kind, Kind::Text | Kind::Shape) && is_straight(&outline)));
            let thing = Thing {
                key: Key::Layer(chain.iter().map(|(_, layer)| layer.0).collect()),
                kind,
                name: self.name(layer),
                text,
                layer: Some(layer.id.0),
                comp: (!above.is_empty()).then_some(id),
                outside: outside(&outline, self.frame),
                fills: fills(bounds, self.frame),
                space: level.space(layer),
                outline,
                bounds,
                covered: 0.0,
                covered_by: None,
                opacity,
            };
            if let Some(layout) = layout {
                let objects = self.objects(level, (layer, &thing), &chain, layout);
                self.found.extend(objects);
            }
            self.found.push(Found { thing, chain, covers, exact, part: false });
        }
    }

    fn layout(&self, level: &Level, layer: &Layer) -> Option<Layout> {
        let LayerSource::Footage { item } = layer.source else { return None };
        let layout = layout_at(&self.scenery.project, item, level.context.source_time(layer).seconds()).filter(|layout| layout.width > 0 && layout.height > 0)?;
        Some(Layout { size: [layout.width, layout.height].map(f64::from), objects: layout.objects })
    }

    fn objects(&self, level: &Level, (layer, whole): (&Layer, &Thing), chain: &Chain, layout: Layout) -> Vec<Found> {
        let (width, height) = level.context.source_size(layer);
        let scale = [f64::from(width) / layout.size[0], f64::from(height) / layout.size[1]];
        let Key::Layer(place) = &whole.key else { return Vec::new() };
        let mut objects = layout.objects;
        objects.sort_by(|a, b| a.distance.total_cmp(&b.distance));
        let mut same: HashMap<String, usize> = HashMap::new();
        let found = objects.into_iter().filter(|object| object.visible > LEAST_OPACITY).filter_map(|object| {
            let [left, top, across, down] = object.area;
            let outline = level.mapped(layer, [left * scale[0], top * scale[1], (left + across) * scale[0], (top + down) * scale[1]]);
            let bounds = around(&outline)?;
            let twin = same.entry(object.name.clone()).or_default();
            *twin += 1;
            let beyond = outside(&outline, self.frame);
            let thing = Thing {
                key: Key::Object(place.clone(), object.name.clone(), *twin),
                kind: Kind::CodeObject,
                name: one_line(&object.name),
                text: object.text.as_deref().map(one_line).filter(|text| !text.is_empty()),
                layer: whole.layer,
                comp: whole.comp,
                outside: beyond,
                covered: (1.0 - object.visible / (1.0 - beyond).max(LEAST_OPACITY)).clamp(0.0, 1.0),
                covered_by: None,
                opacity: whole.opacity,
                fills: fills(bounds, self.frame),
                space: Some(Space { position: object.world, distance: object.distance, depth: object.distance, facing: None }),
                outline,
                bounds,
            };
            Some(Found { thing, chain: chain.clone(), covers: false, exact: true, part: true })
        });
        found.collect()
    }

    fn name(&self, layer: &Layer) -> String {
        if !layer.name.trim().is_empty() {
            return one_line(&layer.name);
        }
        layer.source.item().and_then(|item| self.scenery.project.item(item)).map(|item| one_line(&item.name)).unwrap_or_default()
    }
}

fn tightened(thing: &mut Thing, seen: &Seen, frame: [f64; 2]) {
    let (Some(soft), Some(solid)) = (seen.soft, seen.solid) else { return };
    let known = thing.bounds;
    let limit = [0.0, 0.0, frame[0], frame[1]];
    let merged = [0, 1, 2, 3].map(|side| {
        let outward = if side < 2 { -1.0 } else { 1.0 };
        let inside = if side < 2 { known[side].max(limit[side]) } else { known[side].min(limit[side]) };
        if (inside - soft[side]) * outward > TIGHTER {
            soft[side]
        } else if (solid[side] - known[side]) * outward > TIGHTER {
            solid[side]
        } else {
            known[side]
        }
    });
    if merged != known {
        thing.bounds = merged;
        thing.outline = corners(merged);
        thing.outside = outside(&thing.outline, frame);
        thing.fills = fills(merged, frame);
    }
}

fn hidden(index: usize, found: &[Found], seen: &[Option<Arc<Seen>>]) -> Option<(f64, Option<Key>)> {
    let own = seen[index].as_ref().filter(|_| !found[index].thing.fills)?;
    let place = if found[index].part { found[index].thing.bounds } else { own.soft? };
    let mut whole: Vec<u32> = own.alpha.iter().map(|alpha| u32::from(*alpha) * 255).collect();
    if found[index].part {
        own.keep_within(place, &mut whole);
    }
    let total: u64 = whole.iter().map(|whole| u64::from(*whole)).sum();
    let mut open = whole.clone();
    let (mut most, mut by) = (total / NOTICED, None);
    for (above, other) in found[..index].iter().zip(seen).filter(|(above, _)| above.covers) {
        let Some(other) = other.as_ref().filter(|other| other.soft.is_some_and(|bounds| shared(bounds, place) > 0.0)) else { continue };
        let mut taken = 0_u64;
        for (left, alpha) in open.iter_mut().zip(&other.alpha) {
            let share = *left * u32::from(*alpha) / 255;
            *left -= share;
            taken += u64::from(share);
        }
        if taken > most {
            (most, by) = (taken, Some(above.thing.key.clone()));
        }
    }
    let gone: u64 = whole.iter().zip(&open).filter(|(whole, open)| **open * 2 < **whole).map(|(whole, _)| u64::from(*whole)).sum();
    (total > 0).then(|| (gone as f64 / total as f64, by.filter(|_| gone > 0)))
}

fn cover(found: &mut [Found], seen: &[Option<Arc<Seen>>]) {
    let hidden: Vec<Option<(f64, Option<Key>)>> = (0..found.len()).into_par_iter().map(|index| hidden(index, found, seen)).collect();
    for (found, hidden) in found.iter_mut().zip(hidden) {
        if let Some((share, by)) = hidden {
            found.thing.covered = (1.0 - (1.0 - found.thing.covered) * (1.0 - share)).clamp(0.0, 1.0);
            found.thing.covered_by = by;
        }
    }
}

fn walked<'a>(scenery: &'a Scenery, root: ItemId, time: Tick) -> Option<Walk<'a>> {
    let comp = scenery.project.comp(root)?;
    let mut walk = Walk { scenery, frame: [f64::from(comp.width), f64::from(comp.height)], found: Vec::new(), shots: Vec::new(), invisible: Vec::new() };
    walk.visit(root, &Level::root(scenery, root, comp, time), &Vec::new(), 1.0, true);
    Some(walk)
}

fn hides(found: &[Found], above: usize, below: usize) -> bool {
    let (front, back) = (&found[above], &found[below]);
    front.covers && !back.thing.fills && shared(front.thing.bounds, back.thing.bounds) > 0.0
}

fn looked(scenery: &Scenery, place: (ItemId, Tick), found: &[Found], needed: &[bool], cancel: &Arc<AtomicBool>) -> Result<(Vec<Option<Arc<Seen>>>, usize), String> {
    let wanted: Vec<usize> = (0..found.len()).filter(|index| needed[*index]).collect();
    let mut chains: Vec<Chain> = wanted.iter().map(|index| found[*index].chain.clone()).collect();
    chains.dedup();
    let wanted = chains.len();
    chains.truncate(MOST_MEASURED);
    let looks: Vec<Option<Arc<Seen>>> = alone::look(scenery, place, &chains, cancel)?.into_iter().map(|seen| seen.map(Arc::new)).collect();
    let of = |(found, needed): (&Found, &bool)| chains.iter().position(|chain| *needed && *chain == found.chain).and_then(|place| looks[place].clone());
    let measured = looks.iter().filter(|look| look.is_some()).count();
    Ok((found.iter().zip(needed).map(of).collect(), wanted - measured))
}

pub fn gather(scenery: &Scenery, root: ItemId, time: Tick, cancel: &Arc<AtomicBool>) -> Result<Gathered, String> {
    let Some(Walk { mut found, shots, invisible, frame, .. }) = walked(scenery, root, time) else { return Ok(Gathered::default()) };
    let mut needed: Vec<bool> = found.iter().map(|found| !found.exact).collect();
    for below in 0..found.len() {
        for above in (0..below).filter(|above| hides(&found, *above, below)) {
            (needed[above], needed[below]) = (true, true);
        }
    }
    let (seen, unmeasured) = looked(scenery, (root, time), &found, &needed, cancel)?;
    for (found, seen) in found.iter_mut().zip(&seen) {
        if let Some(seen) = seen.as_ref().filter(|_| !found.exact) {
            tightened(&mut found.thing, seen, frame);
        }
    }
    cover(&mut found, &seen);
    let things = found.into_iter().zip(&seen).filter(|(_, seen)| seen.as_ref().is_none_or(|seen| seen.soft.is_some())).map(|(found, _)| found.thing).collect();
    Ok(Gathered { things, shots, invisible, unmeasured })
}

pub struct Hidden {
    pub chain: Vec<u64>,
    pub share: f64,
    pub by: u64,
}

pub fn hidden_texts(scenery: &Scenery, root: ItemId, time: Tick, cancel: &Arc<AtomicBool>) -> Result<Vec<Hidden>, String> {
    let Some(Walk { found, .. }) = walked(scenery, root, time) else { return Ok(Vec::new()) };
    let mut needed = vec![false; found.len()];
    let mut texts = Vec::new();
    for text in (0..found.len()).filter(|index| found[*index].thing.kind == Kind::Text) {
        let above: Vec<usize> = (0..text).filter(|above| hides(&found, *above, text)).collect();
        if !above.is_empty() {
            texts.push(text);
            above.into_iter().chain([text]).for_each(|index| needed[index] = true);
        }
    }
    let (seen, _) = looked(scenery, (root, time), &found, &needed, cancel)?;
    let told = |text: &usize| {
        let (share, by) = hidden(*text, &found, &seen)?;
        let front = found.iter().find(|found| Some(&found.thing.key) == by.as_ref()).filter(|front| front.thing.kind != Kind::Text)?;
        Some(Hidden { chain: found[*text].chain.iter().map(|(_, layer)| layer.0).collect(), share, by: front.thing.layer? })
    };
    Ok(texts.iter().filter_map(told).collect())
}
