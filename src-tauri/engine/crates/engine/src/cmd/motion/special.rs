use l8engine_geom::Mat4;
use l8engine_keyframe::{Interp, Keyframe, ShapePath, Value as KV};
use l8engine_project::build::{self, Ids};
use l8engine_project::{Layer, MaskMode, Node, PropGroup};

use super::catalog::{Amount, KeyEase, Mode, Preset, Special, TrackKey};
use super::compose::{Blend, Clock, Step, keyframes, schedule, write};
use super::curve::{Shape, expand};
use super::{Frame, Options, Span, position};

const FAR: f64 = 20_000.0;
const DRAW_WIDTH: f64 = 12.0;

fn plan(keys: &[TrackKey], preset: &Preset, options: &Options, span: &Span, clock: &Clock) -> Vec<Step> {
    let keys: Vec<TrackKey> = if preset.mode == Mode::Out {
        keys.iter().rev().map(|k| TrackKey::Eased(1.0 - k.at(), k.amount().clone(), KeyEase::Soft)).collect()
    } else {
        keys.to_vec()
    };
    schedule(&expand(&keys, options.ease.monotone(), preset.mode, options.strength), span.from, span.to, clock.rate)
}

fn eased(at: f64, value: f64) -> TrackKey {
    TrackKey::Eased(at, Amount::One(value), KeyEase::Soft)
}

fn key_property(group: &mut PropGroup, path: &str, keys: &[TrackKey], blend: Blend, context: (&Preset, &Options, &Span, &Clock)) {
    let (preset, options, span, clock) = context;
    if let Some(property) = group.prop_mut(path) {
        write(property, &clock.localize(plan(keys, preset, options, span, clock)), blend, clock, false);
    }
}

fn outline(ids: &mut Ids, contents: &mut PropGroup, width: f64, context: (&Preset, &Options, &Span, &Clock)) -> usize {
    let mut painted = 0;
    let has_stroke = contents.groups().any(|g| matches!(g.match_id.as_str(), "stroke" | "gradientStroke"));
    let color = contents.groups().find(|g| g.match_id == "fill").and_then(|g| g.prop("color")).map(|p| p.value.components());
    let filled = contents.groups().any(|g| matches!(g.match_id.as_str(), "fill" | "gradientFill"));
    for child in &mut contents.children {
        let Node::Group(group) = child else { continue };
        if matches!(group.match_id.as_str(), "fill" | "gradientFill") {
            key_property(group, "opacity", &[eased(0.0, 0.0), eased(0.6, 0.0), eased(1.0, 1.0)], Blend::Multiply, context);
            painted += 1;
        } else if matches!(group.match_id.as_str(), "stroke" | "gradientStroke") {
            painted += 1;
        } else if let Some(inner) = group.sub_mut("contents") {
            painted += outline(ids, inner, width, context);
        }
    }
    if filled && !has_stroke {
        let c = color.unwrap_or_else(|| vec![1.0; 4]);
        let channel = |i: usize| c.get(i).copied().unwrap_or(1.0);
        let mut stroke = build::shape_stroke(ids, [channel(0), channel(1), channel(2), 1.0], width);
        if let Some(cap) = stroke.get_mut("cap") {
            cap.value = KV::Enum(1);
        }
        key_property(&mut stroke, "width", &[eased(0.0, 1.0), eased(0.75, 1.0), eased(1.0, 0.0)], Blend::Multiply, context);
        let first_paint = contents.children.iter().position(|c| matches!(c.match_id(), "fill" | "gradientFill")).unwrap_or(contents.children.len());
        contents.children.insert(first_paint, stroke.into());
    }
    painted
}

pub fn fill_color(contents: &PropGroup) -> Option<Vec<f64>> {
    contents.groups().find_map(|group| {
        if group.match_id == "fill" {
            return group.prop("color").map(|p| p.value.components());
        }
        group.sub("contents").and_then(fill_color)
    })
}

pub fn draw(ids: &mut Ids, layer: &mut Layer, frame: &Frame, context: (&Preset, &Options, &Span, &Clock)) -> Result<(), String> {
    let contents = layer.props.sub_mut("contents").ok_or("nur für Formen")?;
    if outline(ids, contents, DRAW_WIDTH * frame.pixel, context) == 0 {
        return Err("Die Form hat weder Füllung noch Kontur.".into());
    }
    let mut trim = build::shape_trim(ids, 0.0, 100.0, 0.0);
    trim.name = format!("{} · Pfade kürzen", context.0.name);
    key_property(&mut trim, "end", &[eased(0.0, 0.0), eased(0.8, 1.0), eased(1.0, 1.0)], Blend::Multiply, context);
    contents.children.push(trim.into());
    Ok(())
}

pub fn morph(ids: &mut Ids, layer: &mut Layer, frame: &Frame, context: (&Preset, &Options, &Span, &Clock)) -> Result<(), String> {
    let bounds = frame.bounds.ok_or("Die Form ist leer.")?;
    let contents = layer.props.sub_mut("contents").ok_or("nur für Formen")?;
    let reach = (bounds[2] - bounds[0]).max(bounds[3] - bounds[1]);
    let mut round = build::shape_simple_op(ids, "round").ok_or("Form-Werkzeug fehlt.")?;
    round.name = format!("{} · Ecken abrunden", context.0.name);
    if let Some(radius) = round.get_mut("radius") {
        radius.value = KV::Scalar(0.0);
    }
    key_property(&mut round, "radius", &[eased(0.0, reach), eased(0.45, reach * 0.6), eased(1.0, 0.0)], Blend::Add, context);
    let mut pucker = build::shape_simple_op(ids, "pucker").ok_or("Form-Werkzeug fehlt.")?;
    pucker.name = format!("{} · Zusammenziehen & Aufblasen", context.0.name);
    let bloat = 55.0 * context.1.strength;
    key_property(&mut pucker, "amount", &[eased(0.0, bloat), eased(0.4, -bloat * 0.5), eased(0.72, bloat * 0.2), eased(1.0, 0.0)], Blend::Add, context);
    contents.children.push(pucker.into());
    contents.children.push(round.into());
    Ok(())
}

#[derive(Clone, Copy)]
struct Shutter {
    bounds: [f64; 4],
    direction: [f64; 2],
    travel: [f64; 2],
    wiping: bool,
}

impl Shutter {
    fn path(&self, share: f64, open: bool) -> ShapePath {
        let b = self.bounds;
        let mut edges = [b[0] - FAR, b[1] - FAR, b[2] + FAR, b[3] + FAR];
        let mut shift = [self.travel[0] * share, self.travel[1] * share];
        if !open {
            let facing = if self.wiping { [-self.direction[0], -self.direction[1]] } else { self.direction };
            let side = match facing {
                [x, _] if x < 0.0 => 0,
                [x, _] if x > 0.0 => 2,
                [_, y] if y < 0.0 => 1,
                _ => 3,
            };
            if let (Some(edge), Some(bound)) = (edges.get_mut(side), b.get(side)) {
                *edge = *bound;
            }
        }
        if self.wiping {
            shift = [-shift[0], -shift[1]];
        }
        let [x0, y0, x1, y1] = edges;
        let corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(|p| [p[0] - shift[0], p[1] - shift[1]]);
        ShapePath::polygon(&corners, true)
    }
}

pub fn reveal(ids: &mut Ids, layer: &mut Layer, frame: &Frame, context: (&Preset, &Options, &Span, &Clock)) -> Result<(), String> {
    let (preset, options, span, clock) = context;
    let raw = frame.bounds.ok_or("Die Ebene ist leer.")?;
    let direction = options.direction.map_or([0.0, 1.0], super::catalog::Direction::vector);
    let pad = ((raw[3] - raw[1]) * 0.08).max(2.0);
    let bounds = [raw[0] - pad, raw[1] - pad, raw[2] + pad, raw[3] + pad];
    let extent = if direction[0] == 0.0 { bounds[3] - bounds[1] } else { bounds[2] - bounds[0] };
    let fixed = preset.special == Some(Special::Window);
    let wiping = preset.special == Some(Special::Wipe);
    let feather = if wiping { extent * 0.12 } else { 0.0 };
    let reach = if fixed { 0.0 } else { extent + feather };
    let shutter = Shutter { bounds, direction, travel: [direction[0] * reach, direction[1] * reach], wiping };
    let keys = if preset.mode == Mode::Out { [(0.0, 0.0), (1.0, 1.0)] } else { [(0.0, 1.0), (1.0, 0.0)] };
    let keys = keys.map(|(at, value)| TrackKey::Plain(at, Amount::One(value)));
    let ease = if wiping { options.ease.monotone() } else { options.ease };
    let steps = schedule(&expand(&keys, ease, preset.mode, options.strength), span.from, span.to, clock.rate);
    let share = |step: &Step| step.value.first().copied().unwrap_or(0.0);
    if !wiping && !fixed {
        let moved: Vec<Step> = steps
            .iter()
            .map(|step| {
                let offset = apply_linear(&frame.local, [shutter.travel[0] * share(step), shutter.travel[1] * share(step)]);
                Step { value: vec![offset[0], offset[1], 0.0], ..step.clone() }
            })
            .collect();
        position(layer, &clock.localize(moved), clock, false);
    }
    let masks = layer.props.sub_mut("masks").ok_or("Diese Ebene kann keine Maske tragen.")?;
    let count = masks.groups().count();
    let mode = if count == 0 { MaskMode::Add } else { MaskMode::Intersect };
    let color = build::MASK_COLORS.get(count % build::MASK_COLORS.len()).copied().unwrap_or([177, 180, 79]);
    let mut mask = build::mask(ids, &format!("{} · Maske", preset.name), shutter.path(0.0, true), mode, color);
    if let Some(softness) = mask.get_mut("feather") {
        softness.value = KV::Vec2([feather, feather]);
    }
    let local = clock.localize(steps);
    let mut path: Vec<Keyframe> = keyframes(&KV::Scalar(0.0), &local, false, false);
    for (key, step) in path.iter_mut().zip(&local) {
        key.value = KV::Path(shutter.path(share(step), false));
    }
    normalize_speeds(&mut path, &local);
    let gap = clock.frame();
    let open = KV::Path(shutter.path(0.0, true));
    let rests_last = (preset.mode != Mode::Out) == (clock.stretch >= 0.0);
    if rests_last {
        if let Some(last) = path.last_mut() {
            last.out_interp = Interp::Hold;
            let time = last.time + gap;
            path.push(Keyframe::new(time, open));
        }
    } else if let Some(time) = path.first().map(|k| k.time - gap) {
        path.insert(0, Keyframe::new(time, open).hold());
    }
    if let Some(property) = mask.get_mut("path") {
        property.keys = path;
    }
    masks.children.push(mask.into());
    Ok(())
}

fn normalize_speeds(path: &mut [Keyframe], steps: &[Step]) {
    for (index, pair) in steps.windows(2).enumerate() {
        let [from, to] = pair else { continue };
        let seconds = (to.time - from.time).seconds().max(1e-9);
        if let Shape::Bezier([x1, y1, x2, y2]) = from.next {
            let rate = |run: f64, rise: f64| if run > 1e-6 { rise / run / seconds } else { 0.0 };
            if let Some(ease) = path.get_mut(index).and_then(|k| k.out_ease.first_mut()) {
                ease.speed = rate(x1, y1);
            }
            if let Some(ease) = path.get_mut(index + 1).and_then(|k| k.in_ease.first_mut()) {
                ease.speed = rate(1.0 - x2, 1.0 - y2);
            }
        }
    }
}

pub fn apply_linear(matrix: &Mat4, v: [f64; 2]) -> [f64; 2] {
    let m = &matrix.0;
    [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]]
}

pub fn backdrop(ids: &mut Ids, layer: &mut Layer, source: &Layer, frame: &Frame, options: &Options, comp: [f64; 2]) -> Result<(), String> {
    let bounds = frame.bounds.ok_or("Die Ebene ist leer.")?;
    let size = [(bounds[2] - bounds[0]).max(1.0), (bounds[3] - bounds[1]).max(1.0)];
    let cover = (comp[0] / size[0]).max(comp[1] / size[1]) * 110.0;
    layer.name = format!("{} · Hintergrund", source.name);
    layer.parent = None;
    layer.track_matte = None;
    layer.switches.audio = false;
    layer.switches.three_d = false;
    if let Some(effects) = layer.props.sub_mut("effects") {
        effects.children.clear();
    }
    if let Some(masks) = layer.props.sub_mut("masks") {
        masks.children.clear();
    }
    let center = [(bounds[0] + bounds[2]) / 2.0, (bounds[1] + bounds[3]) / 2.0];
    let fresh = build::transform(ids, center, [comp[0] / 2.0, comp[1] / 2.0]);
    if let Some(transform) = layer.transform_mut() {
        *transform = fresh;
        if let Some(scale) = transform.get_mut("scale") {
            scale.value = KV::Vec3([cover, cover, 100.0]);
        }
    }
    let shrink = 100.0 / cover;
    for (id, values) in [
        ("ec.blur.gaussian", vec![("blurriness", 60.0 * options.strength * comp[0].min(comp[1]) / 1080.0 * shrink), ("repeatEdge", 1.0)]),
        ("ec.color.brightnesscontrast", vec![("brightness", -28.0 * options.strength)]),
    ] {
        let spec = l8engine_effects::lookup(id).ok_or("Effekt fehlt.")?;
        let mut group = l8engine_effects::instantiate(spec, ids, spec.name, size);
        for (path, value) in values {
            let property = group.prop_mut(path).ok_or_else(|| format!("{id}: {path} fehlt."))?;
            property.value = property.value.with_components(&[value]);
        }
        if let Some(effects) = layer.props.sub_mut("effects") {
            effects.children.push(group.into());
        }
    }
    Ok(())
}
