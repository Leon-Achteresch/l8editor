use l8engine_geom::Vec3;
use l8engine_project::build::Ids;
use l8engine_project::{Comp, ItemId, ItemKind, Layer, LayerId, LayerSource, Node, TimelineTrack};
use l8engine_render::EvalCtx;
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::app_more::grouped;
use super::comp_more::scale_prop;
use super::layer::offset_position;
use super::{CommandSpec, addons, bad, comp_id, has_comp, str_p};
use crate::{EngineError, Result, Session, cmd};

const CMD: &str = "comp.reframe";
const FULL_FRAME: f64 = 0.95;
const MARGIN: f64 = 0.05;
const NEAR: f64 = 0.04;
const BLUR_EFFECT: &str = "ec.blur.gaussian";
const BLUR_AMOUNT: f64 = 60.0;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Fill {
    Crop,
    Fit,
    Blur,
}

#[derive(Clone, Copy)]
struct Frame {
    width: f64,
    height: f64,
}

type Bounds = [f64; 4];

struct Block {
    layers: Vec<LayerId>,
    bounds: Bounds,
    time: (Tick, Tick),
}

struct Move {
    layers: Vec<LayerId>,
    scale: f64,
    offset: [f64; 2],
}

fn union(a: Bounds, b: Bounds) -> Bounds {
    [a[0].min(b[0]), a[1].min(b[1]), a[2].max(b[2]), a[3].max(b[3])]
}

fn layer_bounds(s: &Session, cid: ItemId, comp: &Comp, layer: &Layer, at: Tick) -> Option<Bounds> {
    let ctx = EvalCtx { footage: Some(s.footage.as_ref()), expr: s.expr.as_deref(), ..EvalCtx::new(&s.project, cid, comp, at) };
    let own = l8engine_render::content_bounds(&ctx, layer).filter(|bounds| bounds.iter().all(|value| value.is_finite()));
    let own = own.map(|b| {
        let world = ctx.world_matrix(layer);
        let corners = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(|p| world.apply(Vec3::from([p[0], p[1], 0.0])));
        corners.iter().fold([f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], |all, p| union(all, [p.x, p.y, p.x, p.y]))
    });
    let children = comp.layers.iter().filter(|child| child.parent == Some(layer.id)).filter_map(|child| layer_bounds(s, cid, comp, child, at));
    own.into_iter().chain(children).reduce(union)
}

fn middle(layer: &Layer, comp: &Comp) -> Tick {
    let start = layer.in_point.max(Tick::ZERO);
    let end = layer.out_point.min(comp.duration).max(start);
    start + Tick((end - start).0 / 2)
}

fn near(a: &Block, b: &Block, margin: f64) -> bool {
    let together = a.time.0 < b.time.1 && b.time.0 < a.time.1;
    let (p, q) = (a.bounds, b.bounds);
    together && p[0] - margin < q[2] && q[0] - margin < p[2] && p[1] - margin < q[3] && q[1] - margin < p[3]
}

fn join(blocks: Vec<Block>, margin: f64) -> Vec<Block> {
    let mut out: Vec<Block> = vec![];
    for mut block in blocks {
        while let Some(index) = out.iter().position(|other| near(other, &block, margin)) {
            let other = out.swap_remove(index);
            block.layers.extend(other.layers);
            block.bounds = union(block.bounds, other.bounds);
            block.time = (block.time.0.min(other.time.0), block.time.1.max(other.time.1));
        }
        out.push(block);
    }
    out
}

fn cover(bounds: Bounds, frame: Frame, focus: f64, fit: bool) -> (f64, [f64; 2]) {
    let (width, height) = (bounds[2] - bounds[0], bounds[3] - bounds[1]);
    let ratios = (frame.width / width, frame.height / height);
    let scale = if fit { ratios.0.min(ratios.1) } else { ratios.0.max(ratios.1) };
    let spare = [(width * scale - frame.width).max(0.0) / 2.0, (height * scale - frame.height).max(0.0) / 2.0];
    let target = [frame.width / 2.0 + spare[0] * (1.0 - 2.0 * focus), frame.height / 2.0 + spare[1] * (1.0 - 2.0 * focus)];
    let center = [(bounds[0] + bounds[2]) / 2.0, (bounds[1] + bounds[3]) / 2.0];
    (scale, [target[0] - center[0] * scale, target[1] - center[1] * scale])
}

fn place(bounds: Bounds, from: Frame, to: Frame) -> (f64, [f64; 2]) {
    let (width, height) = ((bounds[2] - bounds[0]).max(1.0), (bounds[3] - bounds[1]).max(1.0));
    let ratios = (to.width / from.width, to.height / from.height);
    let room = 1.0 - 2.0 * MARGIN;
    let largest = (to.width * room / width).min(to.height * room / height);
    let inside = bounds[0] >= 0.0 && bounds[1] >= 0.0 && bounds[2] <= from.width && bounds[3] <= from.height;
    let even = (ratios.0 * ratios.1).sqrt();
    let scale = if inside { even.min(largest.max(ratios.0.min(ratios.1))) } else { even };
    let center = [(bounds[0] + bounds[2]) / 2.0, (bounds[1] + bounds[3]) / 2.0];
    let mut target = [center[0] * ratios.0, center[1] * ratios.1];
    if inside {
        for (axis, (size, frame)) in [(width * scale, to.width), (height * scale, to.height)].into_iter().enumerate() {
            let (low, high) = (size / 2.0 + frame * MARGIN, frame - size / 2.0 - frame * MARGIN);
            target[axis] = if low <= high { target[axis].clamp(low, high) } else { frame / 2.0 };
        }
    }
    (scale, [target[0] - center[0] * scale, target[1] - center[1] * scale])
}

fn plan(s: &Session, cid: ItemId, comp: &Comp, to: Frame, fill: Fill, focus: f64) -> (Vec<Move>, Vec<(LayerId, Move)>) {
    let from = Frame { width: f64::from(comp.width), height: f64::from(comp.height) };
    let mut backgrounds = vec![];
    let mut blurred = vec![];
    let mut blocks = vec![];
    for layer in comp.layers.iter().filter(|layer| layer.parent.is_none() && layer.transform().is_some()) {
        if addons::adapts(&s.project, layer) {
            continue;
        }
        let Some(bounds) = layer_bounds(s, cid, comp, layer, middle(layer, comp)) else { continue };
        let covers = bounds[2] - bounds[0] >= from.width * FULL_FRAME && bounds[3] - bounds[1] >= from.height * FULL_FRAME;
        let picture = matches!(layer.source, LayerSource::Footage { .. } | LayerSource::Comp { .. }) && !layer.switches.adjustment;
        if covers && (picture || matches!(layer.source, LayerSource::Solid { .. })) {
            let (scale, offset) = cover(bounds, to, focus, picture && fill != Fill::Crop);
            backgrounds.push(Move { layers: vec![layer.id], scale, offset });
            if picture && fill == Fill::Blur {
                let (scale, offset) = cover(bounds, to, focus, false);
                blurred.push((layer.id, Move { layers: vec![], scale, offset }));
            }
        } else {
            blocks.push(Block { layers: vec![layer.id], bounds, time: (layer.in_point, layer.out_point) });
        }
    }
    let placed = join(blocks, from.height * NEAR).into_iter().map(|block| {
        let (scale, offset) = place(block.bounds, from, to);
        Move { layers: block.layers, scale, offset }
    });
    (backgrounds.into_iter().chain(placed).collect(), blurred)
}

fn apply(layer: &mut Layer, scale: f64, offset: [f64; 2]) {
    let Some(transform) = layer.transform_mut() else { return };
    for name in ["position", "positionX", "positionY", "scale"] {
        if let Some(property) = transform.get_mut(name) {
            scale_prop(property, scale);
        }
    }
    offset_position(transform, offset[0], offset[1]);
}

fn blurred_copy(layer: &Layer, change: &Move, frame: Frame, next: &mut u64) -> Option<Layer> {
    let mut copy = layer.clone();
    super::edit::reid(&mut copy, next);
    copy.switches.audio = false;
    copy.name = format!("{} (Hintergrund)", layer.name);
    apply(&mut copy, change.scale, change.offset);
    let spec = l8engine_effects::find(BLUR_EFFECT)?;
    let mut effect = l8engine_effects::instantiate(spec, &mut Ids(next), spec.name, [frame.width, frame.height]);
    if let Some(amount) = effect.get_mut("blurriness") {
        amount.value = l8engine_keyframe::Value::Scalar(BLUR_AMOUNT);
    }
    if let Some(edges) = effect.get_mut("repeatEdge") {
        edges.value = l8engine_keyframe::Value::Bool(true);
    }
    copy.props.sub_mut("effects")?.children.push(Node::Group(effect));
    Some(copy)
}

fn add_background_tracks(comp: &mut Comp, backgrounds: &[(LayerId, LayerId)]) {
    for index in (0..comp.timeline_tracks.len()).rev() {
        let front = &comp.timeline_tracks[index];
        let layers: Vec<LayerId> = backgrounds.iter().filter(|(clip, _)| front.layers.contains(clip)).map(|(_, background)| *background).collect();
        if !layers.is_empty() {
            let track = TimelineTrack { id: format!("{}-background", front.id), name: "Hintergrund".into(), kind: front.kind.clone(), layers };
            comp.timeline_tracks.insert(index + 1, track);
        }
    }
}

fn size_of(format: &str, comp: &Comp) -> Result<(u32, u32)> {
    let (w, h) = format
        .split_once(':')
        .and_then(|(w, h)| Some((w.parse::<f64>().ok()?, h.parse::<f64>().ok()?)))
        .filter(|(w, h)| (1.0..=100.0).contains(w) && (1.0..=100.0).contains(h) && w / h <= 10.0 && h / w <= 10.0)
        .ok_or_else(|| bad(CMD, format!("unknown format `{format}` (use 9:16, 4:5, 1:1 or 16:9)")))?;
    let short = f64::from(comp.width.min(comp.height));
    let even = |value: f64| (value / 2.0).round() as u32 * 2;
    let (width, height) = if w >= h { (even(short * w / h), even(short)) } else { (even(short), even(short * h / w)) };
    if width.max(height) > l8engine_project::limits::MAX_SIZE {
        return Err(bad(CMD, "the new format would be too large"));
    }
    Ok((width, height))
}

fn is_spatial(comp: &Comp) -> bool {
    comp.layers.iter().any(|layer| layer.is_3d() || layer.is_camera())
}

fn reframe(s: &mut Session, p: &Value) -> Result<Value> {
    grouped(s, "Reframe Composition", |s| {
        let made = copies(s, p)?;
        made["comps"].as_array().into_iter().flatten().filter_map(Value::as_u64).try_for_each(|comp| addons::fit_into(s, ItemId(comp)))?;
        Ok(made)
    })
}

fn copies(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let fill = match str_p(p, "fill").unwrap_or("crop") {
        "crop" => Fill::Crop,
        "fit" => Fill::Fit,
        "blur" => Fill::Blur,
        other => return Err(bad(CMD, format!("fill: crop|fit|blur, got `{other}`"))),
    };
    let focus = super::f_p(p, "focus").unwrap_or(0.5);
    if !(0.0..=1.0).contains(&focus) {
        return Err(bad(CMD, "focus must be 0 (left or top) to 1 (right or bottom)"));
    }
    let formats: Vec<String> =
        p.get("formats").and_then(Value::as_array).map(|list| list.iter().filter_map(Value::as_str).map(str::to_string).collect()).unwrap_or_default();
    if formats.is_empty() || formats.len() > 8 {
        return Err(bad(CMD, "formats: one to eight of 9:16, 4:5, 1:1, 16:9"));
    }
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?.clone();
    let item = s.project.item(cid).cloned().ok_or(EngineError::NoComp)?;
    let mut jobs = vec![];
    for format in &formats {
        let (width, height) = size_of(format, &comp)?;
        if (width, height) == (comp.width, comp.height) {
            return Err(bad(CMD, format!("the composition already has the format {format}")));
        }
        let frame = Frame { width: f64::from(width), height: f64::from(height) };
        jobs.push((format!("{} {}", item.name, format.replace(':', "x")), (width, height), frame, plan(s, cid, &comp, frame, fill, focus)));
    }
    let nested = is_spatial(&comp);
    let created = s.edit("Reframe Composition", None, |project, state| {
        let mut created = vec![];
        for (name, (width, height), frame, (moves, blurred)) in &jobs {
            let copy = if nested {
                nest(project, cid, &comp, &item.name, (*width, *height), *frame, fill, focus)
            } else {
                let mut copy = super::project_items::copy_comp(project, &comp);
                let ids: std::collections::HashMap<LayerId, LayerId> = comp.layers.iter().zip(&copy.layers).map(|(old, new)| (old.id, new.id)).collect();
                for change in moves {
                    for layer in copy.layers.iter_mut_where(|layer| change.layers.iter().any(|id| ids.get(id) == Some(&layer.id))) {
                        apply(layer, change.scale, change.offset);
                    }
                }
                let mut backgrounds = vec![];
                for (id, change) in blurred {
                    let Some(original) = comp.layer(*id) else { continue };
                    let Some(index) = copy.layers.iter().position(|layer| ids.get(id) == Some(&layer.id)) else { continue };
                    if let Some(mut layer) = blurred_copy(original, change, *frame, &mut project.next_id) {
                        layer.parent = None;
                        layer.track_matte = None;
                        backgrounds.push((copy.layers[index].id, layer.id));
                        copy.layers.insert(index + 1, layer);
                    }
                }
                add_background_tracks(&mut copy, &backgrounds);
                copy
            };
            let mut copy = Comp { width: *width, height: *height, guides: vec![], ..copy };
            addons::take_format(&mut copy);
            let taken = |name: &String| project.items.values().any(|item| item.name == *name);
            let name = std::iter::once(name.clone()).chain((2..).map(|number| format!("{name} ({number})"))).find(|name| !taken(name)).unwrap_or_default();
            created.push(project.add_item(&name, item.label, item.parent, ItemKind::Comp(copy.into())));
        }
        state.project_selection = created.clone();
        Ok(created)
    })?;
    if let Some(first) = created.first().filter(|_| p.get("open").and_then(Value::as_bool).unwrap_or(true)) {
        s.open_comp(*first);
    }
    Ok(json!({"comps": created.iter().map(|id| id.0).collect::<Vec<_>>(), "nested": nested}))
}

#[allow(clippy::too_many_arguments)]
fn nest(
    project: &mut l8engine_project::Project,
    cid: ItemId,
    comp: &Comp,
    name: &str,
    (width, height): (u32, u32),
    frame: Frame,
    fill: Fill,
    focus: f64,
) -> Comp {
    let mut outer = comp.nested_like(width, height, comp.duration);
    outer.work_area = comp.work_area;
    outer.markers = comp.markers.clone();
    let size = (comp.width, comp.height);
    let bounds = [0.0, 0.0, f64::from(comp.width), f64::from(comp.height)];
    let mut layer = l8engine_project::build::layer(project, &outer, name, LayerSource::Comp { item: cid }, size, Some(comp.duration));
    if let Some(position) = layer.transform_mut().and_then(|transform| transform.get_mut("position")) {
        position.value = l8engine_keyframe::Value::Vec3([bounds[2] / 2.0, bounds[3] / 2.0, 0.0]);
    }
    let plain = layer.clone();
    let (scale, offset) = cover(bounds, frame, focus, fill != Fill::Crop);
    apply(&mut layer, scale, offset);
    outer.layers.push(layer);
    if fill == Fill::Blur {
        let (scale, offset) = cover(bounds, frame, focus, false);
        if let Some(copy) = blurred_copy(&plain, &Move { layers: vec![], scale, offset }, frame, &mut project.next_id) {
            outer.layers.push(copy);
        }
    }
    outer
}

pub fn specs() -> Vec<CommandSpec> {
    vec![cmd!(
        "comp.reframe",
        "Adapt to Other Formats",
        [],
        None,
        "{comp?, formats: [9:16|4:5|1:1|16:9], fill?: crop|fit|blur (crop), focus?: 0-1 (0.5; which part of a cropped picture stays), open? (true)} new compositions with pictures filling the frame and text kept inside",
        has_comp,
        reframe
    )]
}

#[cfg(test)]
mod tests;
