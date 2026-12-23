mod catalog;
mod comeback;
mod compose;
mod curve;
mod special;
mod split;
mod text;

use l8engine_geom::{Mat4, Vec3};
use l8engine_keyframe::Value as KV;
use l8engine_project::build::Ids;
use l8engine_project::{Expression, ItemId, Layer, LayerId, LayerSource, Node, ParamUi, Project, PropGroup, styles::GlobalLight};
use l8engine_render::EvalCtx;
use l8engine_time::{FrameRate, Tick};
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use std::sync::Arc;

use super::{CommandSpec, b_p, bad, f_p, has_comp, layers_p, str_p};
use crate::{EngineError, Result, Session, cmd, query};
use catalog::{Applies, Direction, EaseKind, EffectBlock, Mode, Order, Pivot, Preset, Special, Track, TrackProp, Unit};
use compose::{Blend, Clock, Step, repeat, schedule, silenced, write};
use curve::{Knot, expand};

pub use catalog::{LOOKS_JSON, MOTION_JSON, load};

const APPLY: &str = "motion.apply";
const LAYER_OFFSET: f64 = 0.08;
const REFERENCE_SIDE: f64 = 1080.0;
const BRIGHT: f64 = 0.8;
const DARK: f64 = 0.2;
const INK: [f64; 3] = [0.06, 0.06, 0.09];
const PAPER: [f64; 3] = [1.0, 1.0, 1.0];
const LOOKS: &str = "look";

pub(crate) struct Options {
    pub duration: Option<f64>,
    pub direction: Option<Direction>,
    pub strength: f64,
    pub ease: EaseKind,
    pub stagger: f64,
    pub unit: Unit,
    pub order: Order,
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct Span {
    pub from: Tick,
    pub to: Tick,
    pub period: Tick,
}

#[derive(Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
enum Place {
    Auto,
    Start,
    Playhead,
    End,
}

pub(crate) struct Frame {
    pub bounds: Option<[f64; 4]>,
    pub placed: Option<[f64; 4]>,
    pub local: Mat4,
    pub to_parent: Mat4,
    pub pixel: f64,
    pub comp: [f64; 2],
    pub depth: f64,
    pub origin: [f64; 2],
    pub contrast: Option<[f64; 3]>,
    pub seen: Option<Tick>,
}

impl Frame {
    fn point(&self, share: [f64; 2], size: [f64; 2]) -> [f64; 2] {
        let [x0, y0, x1, y1] = self.bounds.unwrap_or([self.origin[0], self.origin[1], self.origin[0] + size[0], self.origin[1] + size[1]]);
        [x0 + share[0] * (x1 - x0) - self.origin[0], y0 + share[1] * (y1 - y0) - self.origin[1]]
    }
    fn reach(&self, size: [f64; 2]) -> f64 {
        let [x0, y0, x1, y1] = self.bounds.unwrap_or([0.0, 0.0, size[0], size[1]]);
        ((x1 - x0).powi(2) + (y1 - y0).powi(2)).sqrt() / 2.0
    }
}

fn choice<T: DeserializeOwned>(p: &Value, key: &str) -> Result<Option<T>> {
    match p.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(value) => serde_json::from_value(value.clone()).map(Some).map_err(|_| bad(APPLY, format!("`{key}`: {value} ist nicht möglich"))),
    }
}

fn bounded(p: &Value, key: &str, low: f64, high: f64) -> Result<Option<f64>> {
    match p.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(value) => value
            .as_f64()
            .filter(|v| v.is_finite() && (low..=high).contains(v))
            .map(Some)
            .ok_or_else(|| bad(APPLY, format!("`{key}` muss zwischen {low} und {high} liegen"))),
    }
}

fn options(preset: &Preset, p: &Value) -> Result<Options> {
    let direction = choice::<Direction>(p, "direction")?;
    if let Some(wanted) = direction
        && !preset.directions.is_empty()
        && !preset.directions.contains(&wanted)
    {
        return Err(bad(APPLY, format!("„{}“ kennt diese Richtung nicht: {}", preset.name, json!(preset.directions))));
    }
    Ok(Options {
        duration: bounded(p, "duration", 0.01, 600.0)?,
        direction: direction.filter(|_| !preset.directions.is_empty()).or(preset.directions.first().copied()),
        strength: bounded(p, "strength", 0.0, 3.0)?.unwrap_or(1.0),
        ease: choice::<EaseKind>(p, "ease")?.or(preset.ease).unwrap_or(EaseKind::Soft),
        stagger: bounded(p, "stagger", 0.0, 1.0)?.or(preset.stagger).unwrap_or(0.5),
        unit: choice::<Unit>(p, "unit")?.or(preset.unit).unwrap_or_default(),
        order: choice::<Order>(p, "order")?.or(preset.order).unwrap_or_default(),
    })
}

fn contrast_of(layer: &Layer, at: Tick) -> Option<[f64; 3]> {
    let color: Vec<f64> = match layer.source {
        LayerSource::Text => text::document(layer, at)?.fill.iter().take(3).map(|v| f64::from(*v)).collect(),
        LayerSource::Shape => special::fill_color(layer.props.sub("contents")?)?,
        _ => return None,
    };
    let [red, green, blue, ..] = color.as_slice() else { return None };
    let light = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    if light > BRIGHT { Some(INK) } else { (light < DARK).then_some(PAPER) }
}

fn silent(project: &Project, layer: &Layer) -> bool {
    matches!(layer.source, LayerSource::Footage { item } if project.item(item).and_then(|i| i.dimensions()).is_none_or(|(w, h)| w == 0 || h == 0))
}

fn accepts(preset: &Preset, project: &Project, layer: &Layer) -> std::result::Result<(), String> {
    let text = matches!(layer.source, LayerSource::Text);
    let shape = matches!(layer.source, LayerSource::Shape);
    let camera = layer.is_camera();
    if preset.applies == Applies::Comp {
        return Ok(());
    }
    let solid = matches!(layer.source, LayerSource::Solid { .. });
    let reason = if layer.is_light() || silent(project, layer) {
        Some("geht nur bei Ebenen mit Bild")
    } else if camera && !preset.tracks.iter().any(|t| t.prop != TrackProp::Opacity) {
        Some("geht nicht bei Kameras")
    } else {
        match preset.applies {
            Applies::Text if !text => Some("geht nur bei Text"),
            Applies::Shape if !shape => Some("geht nur bei Formen"),
            Applies::Graphic if !(text || shape || solid) => Some("geht nur bei Text, Formen und Flächen"),
            Applies::Picture if !matches!(layer.source, LayerSource::Footage { .. } | LayerSource::Comp { .. } | LayerSource::Solid { .. }) => {
                Some("geht nur bei Bildern, Videos und Flächen")
            }
            _ => None,
        }
    };
    match reason {
        Some(reason) => Err(format!("„{}“ {reason}. „{}“ passt nicht.", preset.name, layer.name)),
        None => Ok(()),
    }
}

fn unify(world: &Mat4, bounds: [f64; 4]) -> [f64; 4] {
    let corners = [[bounds[0], bounds[1]], [bounds[2], bounds[1]], [bounds[2], bounds[3]], [bounds[0], bounds[3]]];
    let mut out = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    for corner in corners {
        let p = world.apply(Vec3::from([corner[0], corner[1], 0.0]));
        out = [out[0].min(p.x), out[1].min(p.y), out[2].max(p.x), out[3].max(p.y)];
    }
    out
}

fn frame_of(s: &Session, project: &Project, cid: ItemId, id: LayerId, at: Tick, depth: f64) -> Result<Frame> {
    let comp = project.comp(cid).ok_or(EngineError::NoComp)?;
    let layer = comp.layer(id).ok_or_else(|| bad(APPLY, "Die Ebene fehlt."))?;
    let ctx = EvalCtx { footage: Some(s.footage.as_ref()), expr: s.expr.as_deref(), ..EvalCtx::new(project, cid, comp, at) };
    let bounds = l8engine_render::content_bounds(&ctx, layer).filter(|b| b.iter().all(|v| v.is_finite()) && b[2] > b[0] && b[3] > b[1]);
    let world = ctx.world_matrix(layer);
    let to_parent = super::align::to_parent(&ctx, layer);
    let size = [comp.width as f64, comp.height as f64];
    let m = &world.0;
    let area = (m[0][0] * m[1][1] - m[0][1] * m[1][0]).abs().sqrt();
    Ok(Frame {
        bounds,
        placed: bounds.map(|b| unify(&world, b)),
        local: ctx.local_matrix(layer),
        to_parent,
        pixel: size[0].min(size[1]) / REFERENCE_SIDE / area.clamp(0.05, 20.0),
        comp: size,
        depth,
        origin: ctx.effect_bounds(layer).1,
        contrast: contrast_of(layer, layer.layer_time(at)),
        seen: None,
    })
}

fn span_of(
    layer: &Layer,
    end: Tick,
    rate: FrameRate,
    preset: &Preset,
    seconds: Option<f64>,
    place: Place,
    time: Option<Tick>,
    now: Tick,
    delays: [Tick; 2],
) -> Result<Span> {
    let frame = rate.frame_duration();
    let first = rate.snap_nearest(layer.in_point.max(Tick::ZERO));
    let last = rate.snap_nearest(layer.out_point.min(end)) - frame;
    if last - first < frame {
        return Err(bad(APPLY, format!("„{}“ ist zu kurz für eine Animation.", layer.name)));
    }
    let period = Tick::from_seconds_f64(seconds.unwrap_or_else(|| preset.seconds())).max(frame);
    let wanted = rate.snap_nearest(period).max(frame);
    let inside = |t: Tick| t >= first && t < last;
    let anchor = time
        .or((place == Place::Playhead || (place == Place::Auto && preset.mode == Mode::Accent)).then_some(now))
        .map(|t| rate.snap_nearest(t))
        .filter(|t| inside(*t));
    let whole = matches!(preset.mode, Mode::Loop | Mode::Look) || (preset.mode == Mode::Span && seconds.is_none());
    let at_end = place == Place::End || (place == Place::Auto && preset.mode == Mode::Out);
    let [delay, lead] = delays.map(|delay| rate.snap_nearest(delay));
    if at_end && anchor.is_none() && preset.mode == Mode::Out {
        let to = (last - lead).max(first + frame);
        return Ok(Span { from: (to - wanted).max(first), to, period });
    }
    let (from, to) = if whole {
        (anchor.unwrap_or(first), last)
    } else if let Some(from) = anchor {
        (from, (from + wanted).min(last))
    } else if at_end {
        ((last - wanted).max(first), last)
    } else {
        (first, (first + wanted).min(last))
    };
    let length = to - from;
    let shift = delay.min(last - frame - from).max(Tick::ZERO);
    let from = from + shift;
    Ok(Span { from, to: if whole { to } else { (from + length).min(last) }, period })
}

fn steps(knots: &[Knot], mode: Mode, span: &Span, rate: FrameRate, turning: bool) -> (Vec<Step>, bool) {
    if mode == Mode::Loop || mode == Mode::Look {
        repeat(knots, span.from, span.period, span.to, rate, turning)
    } else {
        (schedule(knots, span.from, span.to, rate), true)
    }
}

fn position(layer: &mut Layer, moved: &[Step], clock: &Clock, curved: bool) {
    let Some(transform) = layer.transform_mut() else { return };
    if transform.get("positionX").is_some() {
        for (name, axis) in [("positionX", 0), ("positionY", 1)] {
            let single: Vec<Step> = moved.iter().map(|s| Step { value: vec![s.value.get(axis).copied().unwrap_or(0.0)], ..s.clone() }).collect();
            if let Some(property) = transform.get_mut(name) {
                write(property, &single, Blend::Add, clock, false);
            }
        }
    } else if let Some(property) = transform.get_mut("position") {
        write(property, moved, Blend::Add, clock, curved);
    }
}

fn leaves_frame(direction: Direction, frame: &Frame) -> f64 {
    let margin = 0.06 * frame.comp[0].min(frame.comp[1]);
    let [x0, y0, x1, y1] = frame.placed.unwrap_or([0.0, 0.0, frame.comp[0], frame.comp[1]]);
    let reach = match direction {
        Direction::Left => x1,
        Direction::Right => frame.comp[0] - x0,
        Direction::Up => y1,
        Direction::Down => frame.comp[1] - y0,
    };
    reach.max(0.0) + margin
}

fn recenter(layer: &mut Layer, frame: &Frame, pivot: Pivot) {
    let Some([x0, y0, x1, y1]) = frame.bounds else { return };
    let (cx, cy) = ((x0 + x1) / 2.0, (y0 + y1) / 2.0);
    let target = match pivot {
        Pivot::Keep => return,
        Pivot::Center => [cx, cy],
        Pivot::Top => [cx, y0],
        Pivot::Bottom => [cx, y1],
        Pivot::Left => [x0, cy],
        Pivot::Right => [x1, cy],
    };
    let free = matches!(layer.source, LayerSource::Text | LayerSource::Shape);
    let Some(transform) = layer.transform_mut() else { return };
    let Some(anchor) = transform.get("anchor") else { return };
    let current = anchor.value.as_vec3();
    let untouched = current[0].abs() < 1e-6 && current[1].abs() < 1e-6;
    let busy = !anchor.keys.is_empty() || anchor.expr.is_some();
    let moves = |name: &str| transform.get(name).is_some_and(|p| !p.keys.is_empty() || p.expr.is_some());
    if busy || moves("scale") || moves("rotation") || moves("positionX") || moves("positionY") || transform.get("position").is_some_and(|p| p.expr.is_some()) {
        return;
    }
    if pivot == Pivot::Center && !(free && untouched) {
        return;
    }
    let shift = special::apply_linear(&frame.local, [target[0] - current[0], target[1] - current[1]]);
    if let Some(anchor) = transform.get_mut("anchor") {
        anchor.value = KV::Vec3([target[0], target[1], current[2]]);
    }
    let separated = transform.get("positionX").is_some();
    let nudge = |value: &KV| {
        let c = value.as_vec3();
        KV::Vec3([c[0] + shift[0], c[1] + shift[1], c[2]])
    };
    if separated {
        for (name, delta) in [("positionX", shift[0]), ("positionY", shift[1])] {
            if let Some(property) = transform.get_mut(name) {
                property.value = KV::Scalar(property.value.as_f64() + delta);
            }
        }
    } else if let Some(property) = transform.get_mut("position") {
        property.value = nudge(&property.value);
        for key in &mut property.keys {
            key.value = nudge(&key.value);
        }
    }
}

fn faded_already(layer: &Layer, moved: &[Step], mode: Mode) -> bool {
    let (Some(first), Some(last)) = (moved.first(), moved.last()) else { return false };
    let Some(opacity) = layer.transform().and_then(|t| t.get("opacity")).filter(|p| !p.keys.is_empty()) else { return false };
    let (from, to) = (opacity.value_at(first.time).as_f64(), opacity.value_at(last.time).as_f64());
    match mode {
        Mode::In => from < 0.5 && to > 0.5,
        Mode::Out => from > 0.5 && to < 0.5,
        _ => false,
    }
}

fn camera_track(layer: &mut Layer, track: &Track, moved: &[Step], clock: &Clock, parent_offset: &dyn Fn(&Step) -> Vec<f64>) {
    let inverted = |sign: f64| moved.iter().map(|s| Step { value: parent_offset(s).iter().map(|v| v * sign).collect(), ..s.clone() }).collect::<Vec<_>>();
    match track.prop {
        TrackProp::Scale => {
            if let Some(zoom) = layer.props.prop_mut("cameraOptions/zoom") {
                write(zoom, moved, Blend::Multiply, clock, false);
            }
        }
        TrackProp::Rotation => {
            if let Some(rotation) = layer.props.prop_mut("transform/rotation") {
                let turned: Vec<Step> = moved.iter().map(|s| Step { value: s.value.iter().map(|v| -v).collect(), ..s.clone() }).collect();
                write(rotation, &turned, Blend::Add, clock, false);
            }
        }
        TrackProp::Opacity => {}
        _ => {
            let steps = inverted(-1.0);
            position(layer, &steps, clock, track.curved);
            if let Some(target) = layer.props.prop_mut("transform/poi") {
                write(target, &steps, Blend::Add, clock, track.curved);
            }
        }
    }
}

fn animate_track(layer: &mut Layer, preset: &Preset, track: &Track, options: &Options, span: &Span, clock: &Clock, frame: &Frame) -> bool {
    let base = track.ease.unwrap_or(options.ease);
    let ease = if track.prop == TrackProp::Opacity { base.monotone() } else { base };
    let mode = if preset.mode == Mode::Look { Mode::Loop } else { preset.mode };
    let flight = if track.prop == TrackProp::Fly { 0.35 } else { 1.0 };
    let knots = expand(&track.keys, ease, mode, options.strength * flight);
    let (planned, complete) = steps(&knots, mode, span, clock.rate, track.prop == TrackProp::Rotation);
    let depth = if preset.parallax { frame.depth } else { 1.0 };
    let strength = options.strength;
    let side = frame.comp[0].min(frame.comp[1]);
    let direction = options.direction;
    let turn = direction.map_or(1.0, Direction::turn);
    let offset = |step: &Step| -> Vec<f64> {
        let first = step.value.first().copied().unwrap_or(0.0);
        let on_screen = match track.prop {
            TrackProp::Position => [first * side * strength * depth, step.value.get(1).copied().unwrap_or(0.0) * side * strength * depth],
            TrackProp::Fly => {
                let heading = direction.unwrap_or(Direction::Left);
                heading.vector().map(|axis| axis * first * leaves_frame(heading, frame))
            }
            _ => direction.unwrap_or(Direction::Down).vector().map(|axis| axis * first * side * strength * depth),
        };
        let local = special::apply_linear(&frame.to_parent, on_screen);
        vec![local[0], local[1], 0.0]
    };
    let local = clock.localize(planned);
    if layer.is_camera() {
        let scaled: Vec<Step> = match track.prop {
            TrackProp::Scale => {
                local.iter().map(|s| Step { value: vec![(1.0 + (s.value.first().copied().unwrap_or(1.0) - 1.0) * strength).max(0.05)], ..s.clone() }).collect()
            }
            TrackProp::Rotation => local.iter().map(|s| Step { value: s.value.iter().map(|v| v * strength * turn).collect(), ..s.clone() }).collect(),
            _ => local,
        };
        camera_track(layer, track, &scaled, clock, &offset);
        return complete;
    }
    match track.prop {
        TrackProp::Move | TrackProp::Fly | TrackProp::Position => {
            let moved: Vec<Step> = local.iter().map(|s| Step { value: offset(s), ..s.clone() }).collect();
            position(layer, &moved, clock, track.curved);
        }
        TrackProp::Scale => {
            let moved: Vec<Step> = local
                .iter()
                .map(|s| {
                    let grow = |axis: usize| {
                        let raw = s.value.get(axis).or(s.value.first()).copied().unwrap_or(1.0);
                        (1.0 + (raw - 1.0) * strength * depth).max(0.0)
                    };
                    Step { value: vec![grow(0), grow(1), 1.0], ..s.clone() }
                })
                .collect();
            if let Some(property) = layer.props.prop_mut("transform/scale") {
                write(property, &moved, Blend::Multiply, clock, false);
            }
        }
        TrackProp::Rotation => {
            let moved: Vec<Step> = local.iter().map(|s| Step { value: s.value.iter().map(|v| v * strength * turn).collect(), ..s.clone() }).collect();
            if let Some(property) = layer.props.prop_mut("transform/rotation") {
                write(property, &moved, Blend::Add, clock, false);
            }
        }
        TrackProp::Opacity => {
            if faded_already(layer, &local, preset.mode) {
                return complete;
            }
            if let Some(property) = layer.props.prop_mut("transform/opacity") {
                write(property, &local, Blend::Multiply, clock, false);
            }
        }
    }
    complete
}

fn tune(block: &EffectBlock, path: &str, raw: Vec<f64>, neutral: &[f64], options: &Options, frame: &Frame, size: [f64; 2]) -> Vec<f64> {
    let strong = block.strength.iter().any(|p| p == path);
    let pixels = block.px.iter().any(|p| p == path);
    raw.into_iter()
        .enumerate()
        .map(|(index, value)| {
            let rest = neutral.get(index).or(neutral.first()).copied().unwrap_or(0.0);
            let value = if strong { rest + (value - rest) * options.strength } else { value };
            if pixels {
                value * frame.pixel
            } else if block.reach.iter().any(|p| p == path) {
                value * frame.reach(size)
            } else {
                value
            }
        })
        .collect()
}

fn numbers(value: &Value) -> Option<Vec<f64>> {
    match value {
        Value::Array(list) => list.iter().map(Value::as_f64).collect(),
        other => other.as_f64().map(|v| vec![v]),
    }
}

#[allow(clippy::too_many_arguments)]
fn add_effect(
    ids: &mut Ids,
    layer: &mut Layer,
    preset: &Preset,
    block: &EffectBlock,
    options: &Options,
    span: &Span,
    clock: &Clock,
    frame: &Frame,
    size: [f64; 2],
) -> std::result::Result<(u64, bool), String> {
    let spec = l8engine_effects::lookup(&block.effect).ok_or_else(|| format!("Effekt `{}` fehlt.", block.effect))?;
    let effects = layer.props.sub_mut("effects").ok_or_else(|| format!("„{}“ kann keine Effekte tragen.", layer.name))?;
    let wanted = format!("{} · {}", preset.name, spec.name);
    let twins = effects.groups().filter(|g| g.name.starts_with(&wanted)).count();
    let name = if twins == 0 { wanted } else { format!("{wanted} {}", twins + 1) };
    let mut group = l8engine_effects::instantiate(spec, ids, &name, size);
    let complete = fill(&mut group, preset, block, options, span, clock, frame, size)?;
    let uid = group.uid;
    effects.children.push(Node::Group(group));
    Ok((uid, complete))
}

#[allow(clippy::too_many_arguments)]
fn fill(
    group: &mut PropGroup,
    preset: &Preset,
    block: &EffectBlock,
    options: &Options,
    span: &Span,
    clock: &Clock,
    frame: &Frame,
    size: [f64; 2],
) -> std::result::Result<bool, String> {
    let mut complete = true;
    let missing = |path: &str| format!("{}: `{path}` fehlt.", block.effect);
    let neutral = |path: &str, fallback: Vec<f64>| block.neutral.get(path).and_then(numbers).unwrap_or(fallback);
    for (path, value) in &block.set {
        let property = group.prop_mut(path).ok_or_else(|| missing(path))?;
        let next = match numbers(value) {
            Some(raw) if matches!(property.value, KV::Scalar(_) | KV::Vec2(_) | KV::Vec3(_)) => {
                let tuned = tune(block, path, raw, &neutral(path, vec![0.0]), options, frame, size);
                Some(property.value.with_components(&tuned))
            }
            _ => property.value.coerce_json(value),
        };
        property.value = place_point(frame, &property.ui, next.ok_or_else(|| format!("{}: `{path}` nimmt {value} nicht an.", block.effect))?, size);
    }
    if let Some(color) = frame.contrast {
        for path in &block.contrast {
            let property = group.prop_mut(path).ok_or_else(|| missing(path))?;
            let mut value = property.value.components();
            value.iter_mut().zip(color).for_each(|(channel, wanted)| *channel = wanted);
            property.value = property.value.with_components(&value);
        }
    }
    for (path, angles) in &block.directional {
        let property = group.prop_mut(path).ok_or_else(|| missing(path))?;
        if let Some(angle) = options.direction.and_then(|d| angles.get(&d)) {
            property.value = property.value.with_components(&[*angle]);
        }
    }
    for (path, keys) in &block.keys {
        let property = group.prop_mut(path).ok_or_else(|| missing(path))?;
        let rest = match preset.mode {
            Mode::In => keys.last(),
            _ => keys.first(),
        };
        let rest = neutral(path, rest.map(|k| k.amount().components()).unwrap_or_default());
        let mut knots = expand(keys, options.ease.monotone(), preset.mode, 1.0);
        for knot in &mut knots {
            let tuned = property.value.with_components(&tune(block, path, std::mem::take(&mut knot.value), &rest, options, frame, size));
            knot.value = place_point(frame, &property.ui, tuned, size).components();
        }
        let (planned, whole) = steps(&knots, preset.mode, span, clock.rate, matches!(property.ui, ParamUi::Angle));
        complete &= whole;
        let local = clock.localize(planned);
        if let Some(first) = local.first() {
            property.value = property.value.with_components(&first.value);
        }
        property.keys.clear();
        write(property, &local, Blend::Replace, clock, false);
    }
    for (path, text) in &block.expr {
        let property = group.prop_mut(path).ok_or_else(|| missing(path))?;
        property.expr = Some(Expression { text: text.clone(), enabled: true });
    }
    Ok(complete)
}

fn place_point(frame: &Frame, ui: &ParamUi, value: KV, size: [f64; 2]) -> KV {
    match value {
        KV::Vec2(share) if matches!(ui, ParamUi::Point) => KV::Vec2(frame.point(share, size)),
        other => other,
    }
}

fn driven(layer: &Layer, preset: &Preset) -> Vec<String> {
    let names = preset.tracks.iter().map(|t| match t.prop {
        TrackProp::Scale => ("scale", "Skalierung"),
        TrackProp::Rotation => ("rotation", "Drehung"),
        TrackProp::Opacity => ("opacity", "Deckkraft"),
        _ => ("position", "Position"),
    });
    let mut notes: Vec<String> = names
        .filter(|(id, _)| layer.transform().and_then(|t| t.get(id)).is_some_and(|p| p.has_expression()))
        .map(|(_, label)| format!("„{}“: {label} folgt weiter der vorhandenen Expression.", layer.name))
        .collect();
    notes.dedup();
    notes
}

struct Outcome {
    effects: Vec<u64>,
    animators: Vec<u64>,
    notes: Vec<String>,
}

fn build_layer(
    ids: &mut Ids,
    layer: &mut Layer,
    preset: &Preset,
    options: &Options,
    span: &Span,
    frame: &Frame,
    rate: FrameRate,
    size: [f64; 2],
    light: &GlobalLight,
) -> std::result::Result<Outcome, String> {
    let clock = Clock::of(layer, rate).leaving(preset.mode == Mode::Out);
    let silent = silenced(layer);
    let context = (preset, options, span, &clock);
    let mut outcome = Outcome { effects: vec![], animators: vec![], notes: driven(layer, preset) };
    let mut complete = true;
    if preset.mode == Mode::In {
        comeback::come_back(layer, frame.seen, span.from, &clock);
    }
    if preset.tracks.iter().any(|t| matches!(t.prop, TrackProp::Scale | TrackProp::Rotation)) && !layer.is_camera() {
        recenter(layer, frame, preset.pivot);
    }
    match preset.special {
        Some(Special::Draw) => special::draw(ids, layer, frame, context)?,
        Some(Special::Morph) => special::morph(ids, layer, frame, context)?,
        Some(Special::Reveal | Special::Wipe | Special::Window) => special::reveal(ids, layer, frame, context)?,
        Some(Special::Counter) => {
            let source = layer.props.prop("text/sourceText").ok_or("nur für Text")?;
            if !source.keys.is_empty() || source.expr.is_some() {
                return Err(format!("Der Text von „{}“ ist schon animiert.", layer.name));
            }
            let doc = text::document(layer, layer.layer_time(span.from)).ok_or("Der Text fehlt.")?;
            let figure = text::figure(&doc.text).ok_or_else(|| format!("„{}“ enthält keine Zahl, die sich hochzählen lässt.", layer.name))?;
            let block = EffectBlock {
                effect: "ec.control.slider".into(),
                set: Default::default(),
                keys: [("slider".to_string(), vec![counter_key(0.0, 0.0), counter_key(1.0, figure.value)])].into_iter().collect(),
                expr: Default::default(),
                px: vec![],
                reach: vec![],
                strength: vec![],
                neutral: Default::default(),
                directional: Default::default(),
                contrast: vec![],
            };
            let (uid, _) = add_effect(ids, layer, preset, &block, options, span, &clock, frame, size)?;
            let name = layer.effects().and_then(|fx| fx.groups().find(|g| g.uid == uid)).map(|g| g.name.clone()).unwrap_or_default();
            text::count(layer, &name, &figure);
            outcome.effects.push(uid);
        }
        Some(Special::Backdrop) | None => {}
    }
    for track in &preset.tracks {
        complete &= animate_track(layer, preset, track, options, span, &clock, frame);
    }
    if !layer.is_camera() {
        for block in &preset.effects {
            let (uid, whole) = add_effect(ids, layer, preset, block, options, span, &clock, frame, size)?;
            complete &= whole;
            outcome.effects.push(uid);
        }
        for block in &preset.styles {
            let uid =
                l8engine_project::styles::add_style(layer, ids, &block.effect, light, true).ok_or_else(|| format!("Ebenenstil `{}` fehlt.", block.effect))?;
            let group = layer.props.find_group_mut(uid).ok_or("Der Ebenenstil fehlt.")?;
            group.enabled = true;
            complete &= fill(group, preset, block, options, span, &clock, frame, size)?;
        }
        if !preset.text.is_empty() {
            outcome.animators = text::apply(ids, layer, preset, options, span, &clock);
        }
    }
    if silenced(layer) > silent {
        outcome.notes.push(format!("„{}“ ist danach weg. Spätere Keyframes sind stummgeschaltet.", layer.name));
    }
    if !complete {
        outcome.notes.push(format!("„{}“ ist sehr lang. Die Schleife endet vor dem Ebenenende.", layer.name));
    }
    Ok(outcome)
}

fn counter_key(at: f64, value: f64) -> catalog::TrackKey {
    catalog::TrackKey::Plain(at, catalog::Amount::One(value))
}

fn effect_size(project: &Project, cid: ItemId, layer: &Layer) -> [f64; 2] {
    project.comp(cid).map_or([1.0, 1.0], |comp| l8engine_render::effect_bounds(project, comp, layer).0)
}

fn apply(s: &mut Session, p: &Value) -> Result<Value> {
    let want = str_p(p, "preset").ok_or_else(|| bad(APPLY, "`preset` fehlt (siehe motion.presets)"))?;
    let preset = catalog::find(want).ok_or_else(|| {
        let near: Vec<String> = catalog::search(catalog::catalog().iter(), want).into_iter().take(5).map(|p| format!("{} ({})", p.id, p.name)).collect();
        bad(APPLY, format!("Animation `{want}` gibt es nicht. Ähnlich: {}", if near.is_empty() { "keine".into() } else { near.join(", ") }))
    })?;
    let chosen = options(preset, p)?;
    let place = choice::<Place>(p, "at")?.unwrap_or(Place::Auto);
    let time = bounded(p, "time", -86_400.0, 86_400.0)?.map(Tick::from_seconds_f64);
    let gap = bounded(p, "layerOffset", 0.0, 60.0)?.unwrap_or(LAYER_OFFSET);
    let (cid, listed) = layers_p(s, p)?;
    if let Some(builtin) = preset.builtin.as_deref().filter(|_| preset.applies == Applies::Comp) {
        return apply_background(s, preset, builtin, cid, listed, p.get("replace").is_some_and(|r| *r == true || *r == "similar"));
    }
    if listed.is_empty() {
        return Err(bad(APPLY, "Wähle zuerst eine Ebene."));
    }
    let mut layers: Vec<LayerId> = Vec::new();
    for id in listed {
        if !layers.contains(&id) {
            layers.push(id);
        }
    }
    let merge = format!("motion:{}:{}", cid.0, layers.iter().map(|l| l.0.to_string()).collect::<Vec<_>>().join(","));
    let similar = str_p(p, "replace") == Some("similar") && similar_to_last(s, preset, &merge);
    let replacing = similar || b_p(p, "replace").unwrap_or(false);
    let base: Arc<Project> = if replacing {
        let previous = s.history.undo.last().filter(|_| s.history.merge_key.as_deref() == Some(merge.as_str())).map(|(_, project)| project.clone());
        match previous {
            Some(project) => project,
            None => return Ok(json!({"preset": preset.id, "stale": true})),
        }
    } else {
        s.history.merge_key = None;
        s.project.clone()
    };
    if let Some(builtin) = &preset.builtin {
        return apply_builtin(s, preset, builtin, &layers, cid, &base, replacing, &merge);
    }
    let anchored = time.is_none() && (place == Place::Playhead || (place == Place::Auto && preset.mode == Mode::Accent));
    let now = s.motion.as_ref().filter(|m| replacing && m.anchored && !similar).map_or_else(|| s.time(), |m| m.playhead);
    let comp = base.comp(cid).ok_or(EngineError::NoComp)?;
    let rate = comp.frame_rate;
    let deepest = comp.layers.iter().filter(|l| layers.contains(&l.id)).count().max(1) as f64;
    let mut plans = Vec::new();
    for (index, id) in layers.iter().enumerate() {
        let layer = comp.layer(*id).ok_or_else(|| bad(APPLY, "Die Ebene fehlt."))?;
        if layer.switches.locked {
            return Err(bad(APPLY, format!("„{}“ ist gesperrt.", layer.name)));
        }
        accepts(preset, &base, layer).map_err(|reason| bad(APPLY, reason))?;
        let delays = [index, layers.len() - 1 - index].map(|steps| Tick::from_seconds_f64(gap * steps as f64));
        let span = span_of(layer, comp.duration, rate, preset, chosen.duration, place, time, now, delays)?;
        let rest = if preset.mode == Mode::In { span.to } else { span.from };
        let stacked = comp.layers.iter().filter(|l| layers.contains(&l.id)).position(|l| l.id == *id).unwrap_or(0) as f64;
        let seen = if preset.mode == Mode::In && !layer.is_camera() { comeback::last_seen(s, &base, cid, layer, &span, rate) } else { None };
        let mut frame = frame_of(s, &base, cid, *id, seen.unwrap_or(rest), 1.0 - 0.8 * stacked / deepest)?;
        frame.seen = seen;
        plans.push((*id, span, frame, effect_size(&base, cid, layer)));
    }
    let clean = base.clone();
    let outcome = s.edit(&preset.name, Some(&merge), |proj, _| {
        if replacing {
            restore(proj, &clean, cid);
        }
        let mut total = Outcome { effects: vec![], animators: vec![], notes: vec![] };
        for (id, span, frame, size) in &plans {
            let mut next = proj.next_id;
            let mut ids = Ids(&mut next);
            let comp = proj.comp_mut(cid).ok_or(EngineError::NoComp)?;
            if preset.special == Some(Special::Backdrop) {
                let index = comp.layers.iter().position(|l| l.id == *id).ok_or(EngineError::NoComp)?;
                let source = comp.layers.get(index).cloned().ok_or(EngineError::NoComp)?;
                let mut copy = source.clone();
                super::edit::reid(&mut copy, ids.0);
                special::backdrop(&mut ids, &mut copy, &source, frame, &chosen, frame.comp).map_err(|reason| bad(APPLY, reason))?;
                copy.name = comp.unique_layer_name(&copy.name);
                comp.layers.insert(index + 1, copy);
            } else {
                let light = comp.global_light.clone();
                let layer = comp.layer_mut(*id).ok_or(EngineError::NoComp)?;
                let done = build_layer(&mut ids, layer, preset, &chosen, span, frame, rate, *size, &light).map_err(|reason| bad(APPLY, reason))?;
                total.effects.extend(done.effects);
                total.animators.extend(done.animators);
                total.notes.extend(done.notes);
            }
            proj.next_id = next;
        }
        Ok(total)
    })?;
    let from = plans.iter().map(|plan| plan.1.from).min().unwrap_or(Tick::ZERO);
    remember(s, preset, &merge, &layers, outcome.notes.clone(), from, anchored.then_some(now));
    let to = plans.iter().map(|plan| plan.1.to).max().unwrap_or(Tick::ZERO);
    Ok(json!({
        "preset": preset.id,
        "name": preset.name,
        "layers": layers.iter().map(|l| l.0).collect::<Vec<_>>(),
        "start": from.seconds(),
        "end": to.seconds(),
        "effects": outcome.effects,
        "animators": outcome.animators,
        "notes": outcome.notes,
        "stale": false,
    }))
}

fn restore(project: &mut Project, clean: &Project, cid: ItemId) {
    if let (Some(target), Some(source)) = (project.comp_mut(cid), clean.comp(cid)) {
        let resolution = target.resolution;
        *target = source.clone();
        target.resolution = resolution;
    }
}

#[allow(clippy::too_many_arguments)]
fn apply_builtin(
    s: &mut Session,
    preset: &Preset,
    builtin: &str,
    layers: &[LayerId],
    cid: ItemId,
    base: &Arc<Project>,
    replacing: bool,
    merge: &str,
) -> Result<Value> {
    let comp = base.comp(cid).ok_or(EngineError::NoComp)?;
    for id in layers {
        let layer = comp.layer(*id).ok_or_else(|| bad(APPLY, "Die Ebene fehlt."))?;
        if layer.switches.locked {
            return Err(bad(APPLY, format!("„{}“ ist gesperrt.", layer.name)));
        }
        accepts(preset, base, layer).map_err(|reason| bad(APPLY, reason))?;
    }
    let clean = replacing.then(|| base.clone());
    let reset = |project: &mut Project| {
        if let Some(clean) = &clean {
            restore(project, clean, cid);
        }
    };
    let done = super::anim_presets::apply_to(s, builtin, cid, layers, Some((&preset.name, merge)), &reset)?;
    let start = layers.iter().filter_map(|id| comp.layer(*id)).map(|l| l.in_point).min().unwrap_or(Tick::ZERO);
    remember(s, preset, merge, layers, vec![], start, None);
    Ok(json!({
        "preset": preset.id,
        "name": preset.name,
        "layers": layers.iter().map(|l| l.0).collect::<Vec<_>>(),
        "effects": done["effects"],
        "animators": [],
        "notes": [],
        "stale": false,
    }))
}

fn apply_background(s: &mut Session, preset: &Preset, builtin: &str, cid: ItemId, selected: Vec<LayerId>, swap: bool) -> Result<Value> {
    let merge = format!("motion:{}:background", cid.0);
    let last = s.motion.clone().filter(|m| swap && m.merge == merge && s.history.merge_key.as_deref() == Some(merge.as_str()));
    let base = last.as_ref().and_then(|_| s.history.undo.last()).map(|(_, project)| project.clone());
    let targets = last.map_or(selected, |m| m.layers.into_iter().map(LayerId).collect());
    let made = super::app_more::grouped(s, &preset.name, |s| {
        if let Some(base) = &base {
            s.edit(&preset.name, None, |project, _| {
                *project = (**base).clone();
                Ok(())
            })?;
        }
        let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
        let solids = !targets.is_empty()
            && targets
                .iter()
                .all(|id| comp.layer(*id).is_some_and(|l| matches!(l.source, LayerSource::Solid { .. }) && !l.switches.locked && !l.switches.adjustment));
        let layers = if solids {
            targets.clone()
        } else {
            let id = s.execute("layer.newSolid", json!({"comp": cid.0, "name": preset.name, "color": "#808080"}))?["layer"]
                .as_u64()
                .map(LayerId)
                .ok_or(EngineError::NoComp)?;
            s.execute("layer.arrange", json!({"comp": cid.0, "layers": [id.0], "to": "back"}))?;
            vec![id]
        };
        super::anim_presets::apply_to(s, builtin, cid, &layers, None, &|_| {})?;
        Ok(layers)
    })?;
    if base.is_some() {
        s.history.undo.pop();
    }
    s.history.merge_key = Some(merge.clone());
    remember(s, preset, &merge, &targets, vec![], Tick::ZERO, None);
    Ok(
        json!({"preset": preset.id, "name": preset.name, "layers": made.iter().map(|l| l.0).collect::<Vec<_>>(), "effects": [], "animators": [], "notes": [], "stale": false}),
    )
}

fn similar_to_last(s: &Session, preset: &Preset, merge: &str) -> bool {
    let Some(last) = s.motion.as_ref().filter(|m| m.merge == merge && s.history.merge_key.as_deref() == Some(merge)) else { return false };
    catalog::find(&last.preset).is_some_and(|p| p.category == preset.category && p.mode == preset.mode)
        && (preset.mode != Mode::Accent || last.playhead == s.time())
}

fn remember(s: &mut Session, preset: &Preset, merge: &str, layers: &[LayerId], notes: Vec<String>, start: Tick, anchor: Option<Tick>) {
    if let Some((label, _)) = s.history.undo.last_mut().filter(|_| s.history.merge_key.as_deref() == Some(merge)) {
        *label = preset.name.clone();
    }
    s.motion = Some(crate::doc_state::MotionApplied {
        merge: merge.into(),
        preset: preset.id.clone(),
        layers: layers.iter().map(|l| l.0).collect(),
        notes,
        start,
        playhead: anchor.unwrap_or_else(|| s.time()),
        anchored: anchor.is_some(),
    });
}

fn state(s: &mut Session, _: &Value) -> Result<Value> {
    let current = s.motion.as_ref().filter(|m| s.history.merge_key.as_deref() == Some(m.merge.as_str()));
    Ok(current.map_or(Value::Null, |m| json!({"preset": m.preset, "layers": m.layers, "notes": m.notes, "start": m.start.seconds()})))
}

fn list(s: &mut Session, p: &Value) -> Result<Value> {
    let category = str_p(p, "category").map(catalog::fold);
    let targets = if p.get("layers").is_some() || p.get("layer").is_some() { Some(layers_p(s, p)?) } else { None };
    let comp = targets.as_ref().and_then(|(cid, _)| s.project.comp(*cid));
    let fits = |preset: &&Preset| {
        category.as_ref().is_none_or(|c| catalog::fold(&preset.category) == *c || (c == LOOKS && preset.mode == Mode::Look && preset.applies != Applies::Comp))
            && targets
                .as_ref()
                .is_none_or(|(_, ids)| ids.iter().all(|id| comp.and_then(|c| c.layer(*id)).is_some_and(|l| accepts(preset, &s.project, l).is_ok())))
    };
    let found = catalog::search(catalog::catalog().iter().filter(fits), str_p(p, "search").unwrap_or_default());
    let limit = f_p(p, "limit").map_or(usize::MAX, |v| v.max(1.0) as usize);
    Ok(Value::Array(found.into_iter().take(limit).map(Preset::describe).collect()))
}

pub fn names() -> Vec<(String, String, String)> {
    catalog::catalog().iter().map(|p| (p.id.clone(), p.name.clone(), p.category.clone())).collect()
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        cmd!(
            "motion.apply",
            "Animation oder Look anwenden",
            [],
            None,
            "{preset: id|name (see motion.presets), layers?, direction?: left|right|up|down (side it comes from or leaves to), duration?: s (length, or loop period), strength?: 0-3 (1 = normal), ease?: soft|snappy|overshoot|bounce|elastic|linear, at?: auto|start|playhead|end, time?: s (comp time, overrides at), unit?: character|word|line (text), stagger?: 0-1 (text, spread between units), order?: forward|backward|random (text), layerOffset?: s (delay per further layer; exits at the layer end finish in this order), replace?: true (redo the last motion.apply on the same layers with new options)|similar (the same, but only if it was of the same kind; otherwise add)}",
            has_comp,
            apply
        ),
        query!(
            "motion.presets",
            "Animationen und Looks",
            "{search?: German or English words, category?: Einblenden|Betonen|Ausblenden|Schleife|Text|Kamera|Look (all looks)|Licht|Farbe|Film|Stil|Schatten|Verlauf|Hintergrund, layers? (only presets that fit them), limit?}",
            list
        ),
        query!("motion.state", "Zuletzt angewendete Animation", "{}", state),
    ]
}
