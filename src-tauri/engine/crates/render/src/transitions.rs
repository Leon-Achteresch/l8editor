use super::{Buf, EffectCtx, EffectEnv, EvalCtx, Image, ItemId, Layer, Params, Quality, Renderer, Tick, color, styles, vec2};
use crate::accel::{CpuFx, FxStep, FxTarget};
use crate::frames::content_bounds;
use l8engine_color::BlendMode;
use l8engine_effects::EffectSpec;
use l8engine_geom::Mat3;
use l8engine_keyframe::Value;
use l8engine_project::{ClipEdge, LayerId, TransitionDirection, TransitionKind};
use l8engine_raster::{Sampling, WarpOpts, accumulate_warp, composite_warp};

const ZOOM_SCALE: f64 = 2.0;
const BLUR_SHARE: f64 = 0.04;
const WIPE_EDGE: f64 = 2.0;
const BOUNDS_MARGIN: f64 = 0.02;

pub enum StackItem<'a> {
    Layers(Vec<&'a Layer>),
    Transition(TransitionGroup<'a>),
}

pub struct TransitionGroup<'a> {
    pub parts: Vec<TransitionPart<'a>>,
    pub mode: BlendMode,
    pub seed: u32,
}

pub struct TransitionPart<'a> {
    pub layer: &'a Layer,
    pub time: Tick,
    pub gain: f32,
    pub over: bool,
    pub sampling: Sampling,
    matrix: Mat3,
    effects: Vec<(&'static EffectSpec, Params)>,
}

impl TransitionPart<'_> {
    pub fn matrix(&self, scale: f64) -> Mat3 {
        Mat3::scale(vec2(scale, scale)) * self.matrix * Mat3::scale(vec2(1.0 / scale, 1.0 / scale))
    }

    pub fn has_effects(&self) -> bool {
        !self.effects.is_empty()
    }
}

#[derive(Clone, Copy)]
struct Moment {
    edge: ClipEdge,
    kind: TransitionKind,
    direction: TransitionDirection,
    progress: f64,
    partner: Option<LayerId>,
}

impl Moment {
    fn incoming(&self) -> bool {
        self.edge == ClipEdge::Start
    }

    fn weight(&self) -> f64 {
        if self.incoming() { self.progress } else { 1.0 - self.progress }
    }
}

fn moment(ctx: &EvalCtx, layer: &Layer) -> Option<Moment> {
    let t = ctx.time;
    let [fade_in, fade_out] = layer.transitions.effective(layer.out_point - layer.in_point);
    for edge in [ClipEdge::Start, ClipEdge::End] {
        let Some(transition) = layer.transitions.at(edge) else { continue };
        let found = |progress, partner| Moment { edge, kind: transition.kind, direction: transition.direction, progress, partner };
        if let Some(window) = ctx.comp.transition_window(layer, edge) {
            if window.contains(t) {
                let partner = ctx.comp.transition_partner(layer, edge).map(|l| l.id);
                return Some(found(transition.curve.progress(window.progress(t)), partner));
            }
            continue;
        }
        let (length, distance) = match edge {
            ClipEdge::Start => (fade_in, t - layer.in_point),
            ClipEdge::End => (fade_out, layer.out_point - t),
        };
        if length > Tick::ZERO && distance >= Tick::ZERO && distance < length && layer.is_active_at(t) {
            let shown = transition.curve.progress(distance.0 as f64 / length.0 as f64);
            return Some(found(if edge == ClipEdge::Start { shown } else { 1.0 - shown }, None));
        }
    }
    None
}

fn isolates(layer: &Layer) -> bool {
    !layer.switches.adjustment && !layer.blend_mode.is_stencil() && !layer.preserve_transparency && layer.switches.quality != Quality::Wireframe
}

fn draws_plain(layer: &Layer, m: &Moment) -> bool {
    !isolates(layer) || (m.kind == TransitionKind::Dissolve && m.partner.is_none())
}

pub(crate) fn plain_gain(ctx: &EvalCtx, layer: &Layer) -> f64 {
    if layer.transitions.is_empty() {
        return 1.0;
    }
    moment(ctx, layer).filter(|m| draws_plain(layer, m)).map_or(1.0, |m| m.weight())
}

pub(crate) fn isolating_at(ctx: &EvalCtx) -> bool {
    ctx.comp.has_transitions() && ctx.comp.layers.iter().any(|l| moment(ctx, l).is_some_and(|m| !draws_plain(l, &m)))
}

fn held_time(ctx: &EvalCtx, layer: &Layer) -> Tick {
    let t = ctx.time;
    let frame = ctx.comp.frame_duration();
    let (start, end) = ctx.project.material_span(ctx.comp, layer);
    let (first, in_point) = if layer.stretch < 0.0 {
        let first = start + frame;
        (first, layer.in_point.max(first.min(layer.in_point + frame)))
    } else {
        (start, layer.in_point)
    };
    if t < in_point {
        t.max(first).min(in_point)
    } else if t >= layer.out_point {
        t.min(end - frame).max(layer.out_point - frame)
    } else {
        t
    }
}

fn effect(id: &str, values: &[(&str, Value)]) -> Option<(&'static EffectSpec, Params)> {
    let spec = l8engine_effects::find(id)?;
    let mut params = Params { values: spec.params.iter().map(|p| (p.id.to_string(), p.default.clone())).collect() };
    for (id, value) in values {
        params.values.insert((*id).to_string(), value.clone());
    }
    Some((spec, params))
}

fn tint(rgb: f64, amount: f64) -> Option<(&'static EffectSpec, Params)> {
    let color = Value::Color([rgb, rgb, rgb, 1.0]);
    effect("ec.color.tint", &[("black", color.clone()), ("white", color), ("amount", Value::Scalar(amount * 100.0))])
}

struct Frame {
    size: [f64; 2],
    bounds: [f64; 4],
}

impl Frame {
    fn of(ctx: &EvalCtx, layer: &Layer, paired: bool) -> Frame {
        let size = [f64::from(ctx.comp.width), f64::from(ctx.comp.height)];
        let whole = [0.0, 0.0, size[0], size[1]];
        let spills = (layer.switches.effects && layer.effects().is_some_and(|fx| fx.groups().any(|g| g.enabled))) || styles::active(ctx, layer);
        let bounds = if paired || spills || layer.is_3d() { None } else { Self::shown(ctx, layer, size) };
        Frame { size, bounds: bounds.unwrap_or(whole) }
    }

    fn shown(ctx: &EvalCtx, layer: &Layer, size: [f64; 2]) -> Option<[f64; 4]> {
        let b = content_bounds(ctx, layer)?;
        let m = ctx.layer_to_comp(layer).0;
        let corners = [(b[0], b[1]), (b[2], b[1]), (b[2], b[3]), (b[0], b[3])].map(|(x, y)| m.apply(vec2(x, y)));
        let margin = BOUNDS_MARGIN * size[0].max(size[1]);
        let low = |v: [f64; 4], limit: f64| (v.into_iter().fold(f64::INFINITY, f64::min) - margin).clamp(0.0, limit);
        let high = |v: [f64; 4], limit: f64| (v.into_iter().fold(f64::NEG_INFINITY, f64::max) + margin).clamp(0.0, limit);
        let (xs, ys) = (corners.map(|p| p.x), corners.map(|p| p.y));
        let r = [low(xs, size[0]), low(ys, size[1]), high(xs, size[0]), high(ys, size[1])];
        (r[2] - r[0] >= 1.0 && r[3] - r[1] >= 1.0).then_some(r)
    }

    fn travel(&self, direction: TransitionDirection, incoming: bool) -> f64 {
        let [x0, y0, x1, y1] = self.bounds;
        let [w, h] = self.size;
        match (direction, incoming) {
            (TransitionDirection::Right, true) | (TransitionDirection::Left, false) => x1,
            (TransitionDirection::Left, true) | (TransitionDirection::Right, false) => w - x0,
            (TransitionDirection::Down, true) | (TransitionDirection::Up, false) => y1,
            (TransitionDirection::Up, true) | (TransitionDirection::Down, false) => h - y0,
        }
    }

    fn wipe(&self, direction: TransitionDirection, progress: f64, incoming: bool) -> Option<(&'static EffectSpec, Params)> {
        let [x0, y0, x1, y1] = self.bounds;
        let [w, h] = self.size;
        let (angle, from, to, length) = match direction {
            TransitionDirection::Right => (90.0, x0, x1, w),
            TransitionDirection::Left => (270.0, w - x1, w - x0, w),
            TransitionDirection::Down => (180.0, y0, y1, h),
            TransitionDirection::Up => (0.0, h - y1, h - y0, h),
        };
        let edge = (from - WIPE_EDGE) + (to - from + 2.0 * WIPE_EDGE) * progress;
        let done = (edge + WIPE_EDGE) / (length + 2.0 * WIPE_EDGE);
        let (angle, done) = if incoming { (angle + 180.0, 1.0 - done) } else { (angle, done) };
        effect(
            "ec.transition.linearwipe",
            &[("completion", Value::Scalar(done * 100.0)), ("angle", Value::Scalar(angle)), ("feather", Value::Scalar(WIPE_EDGE))],
        )
    }

    fn zoom(&self, scale: f64) -> Mat3 {
        let [x0, y0, x1, y1] = self.bounds;
        let center = vec2((x0 + x1) * 0.5, (y0 + y1) * 0.5);
        Mat3::translate(center) * Mat3::scale(vec2(scale, scale)) * Mat3::translate(vec2(-center.x, -center.y))
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Pairing {
    Alone,
    Paired,
    Under,
}

fn part<'a>(ctx: &EvalCtx<'a>, layer: &'a Layer, m: &Moment, pairing: Pairing) -> Option<TransitionPart<'a>> {
    let time = held_time(ctx, layer);
    let frame = Frame::of(&ctx.at(time), layer, m.partner.is_some());
    let (e, incoming, weight) = (m.progress, m.incoming(), m.weight());
    let mut out = TransitionPart { layer, time, gain: 1.0, over: false, sampling: Sampling::Bilinear, matrix: Mat3::IDENTITY, effects: vec![] };
    let cover = if pairing == Pairing::Under { 1.0 } else { weight as f32 };
    match m.kind {
        TransitionKind::Dissolve => out.gain = cover,
        TransitionKind::DipBlack | TransitionKind::DipWhite => {
            let shade = if m.kind == TransitionKind::DipBlack { 0.0 } else { 1.0 };
            let amount = match m.partner {
                None => 1.0 - weight,
                Some(_) if incoming == (e >= 0.5) => 1.0 - (2.0 * e - 1.0).abs(),
                Some(_) => return None,
            };
            out.effects.extend(tint(shade, amount));
        }
        TransitionKind::Wipe => {
            if pairing != Pairing::Under {
                out.effects.extend(frame.wipe(m.direction, e, incoming));
            }
        }
        TransitionKind::Push | TransitionKind::Slide => {
            let still = m.kind == TransitionKind::Slide && pairing != Pairing::Alone && !incoming;
            if !still {
                let [x, y] = m.direction.vector();
                let length = frame.travel(m.direction, incoming) * if incoming { e - 1.0 } else { e };
                out.matrix = Mat3::translate(vec2(x * length, y * length));
                out.over = m.kind == TransitionKind::Slide && pairing == Pairing::Paired;
            }
        }
        TransitionKind::Zoom => {
            out.gain = cover;
            out.matrix = frame.zoom(1.0 + (ZOOM_SCALE - 1.0) * (1.0 - weight));
        }
        TransitionKind::Blur => {
            out.gain = cover;
            let radius = BLUR_SHARE * frame.size[0].max(frame.size[1]) * (1.0 - weight);
            out.effects.extend(effect("ec.blur.gaussian", &[("blurriness", Value::Scalar(radius)), ("repeatEdge", Value::Bool(true))]));
        }
    }
    Some(out)
}

enum Entry<'a> {
    Plain(&'a Layer),
    Moving(&'a Layer, Moment),
}

impl<'a> Renderer<'a> {
    pub fn stack(&self, ctx: &EvalCtx<'a>) -> Vec<StackItem<'a>> {
        if !ctx.comp.has_transitions() {
            return vec![StackItem::Layers(self.visible_layers(ctx))];
        }
        let any_solo = ctx.comp.any_solo();
        let entries: Vec<Entry<'a>> = ctx
            .comp
            .layers
            .iter()
            .rev()
            .filter(|l| self.drawable(l, any_solo))
            .filter_map(|l| match moment(ctx, l) {
                Some(m) if !draws_plain(l, &m) => Some(Entry::Moving(l, m)),
                Some(_) => Some(Entry::Plain(l)),
                None => l.is_active_at(ctx.time).then_some(Entry::Plain(l)),
            })
            .collect();
        let mut out = vec![];
        let mut run = vec![];
        let mut i = 0;
        while let Some(entry) = entries.get(i) {
            i += 1;
            let (layer, m) = match entry {
                Entry::Plain(layer) => {
                    run.push(*layer);
                    continue;
                }
                Entry::Moving(layer, m) => (*layer, m),
            };
            if !run.is_empty() {
                out.push(StackItem::Layers(std::mem::take(&mut run)));
            }
            let group = match entries.get(i) {
                Some(Entry::Moving(next, n)) if m.partner == Some(next.id) && n.partner == Some(layer.id) && next.blend_mode == layer.blend_mode => {
                    i += 1;
                    let mut pair = [(layer, m), (*next, n)];
                    pair.sort_by_key(|(_, m)| m.incoming());
                    pair.into_iter().filter_map(|(l, m)| part(ctx, l, m, Pairing::Paired)).collect()
                }
                _ => {
                    let covered = m.partner.is_some_and(|p| entries.iter().skip(i).any(|e| matches!(e, Entry::Moving(l, _) if l.id == p)));
                    part(ctx, layer, m, if covered { Pairing::Under } else { Pairing::Alone }).into_iter().collect::<Vec<_>>()
                }
            };
            if !group.is_empty() {
                out.push(StackItem::Transition(TransitionGroup { parts: group, mode: layer.blend_mode, seed: layer.id.0 as u32 }));
            }
        }
        if !run.is_empty() {
            out.push(StackItem::Layers(run));
        }
        out
    }

    pub fn run_transition_effects(&self, ctx: &EvalCtx, part: &TransitionPart, target: &mut dyn FxTarget) {
        for (spec, params) in &part.effects {
            let effect_ctx = || EffectCtx {
                params,
                time: part.layer.layer_time(ctx.time).seconds(),
                layer_size: [f64::from(ctx.comp.width), f64::from(ctx.comp.height)],
                seed: part.layer.id.0 as u32,
                adjustment: true,
                env: EffectEnv {
                    comp_time: ctx.time.seconds(),
                    frame_rate: ctx.comp.frame_rate.as_f64(),
                    working_space: self.pipe.space,
                    working_linear: self.pipe.linear,
                    float_depth: self.pipe.levels.is_none(),
                    ..Default::default()
                },
            };
            let accelerated = self.active_accel().is_some_and(|a| spec.gpu && a.supports_effect(spec.id));
            if accelerated && target.gpu(&[FxStep { spec, ctx: effect_ctx() }]) {
                continue;
            }
            target.cpu(&mut |buf| {
                let mut buf = l8engine_effects::apply(spec, &effect_ctx(), buf);
                self.pipe.quantize(&mut buf.img);
                buf
            });
        }
    }

    pub(crate) fn draw_transition(&self, ctx: &EvalCtx<'a>, group: &TransitionGroup<'a>, canvas: &mut Image) {
        let mut mixed = Image::new(canvas.width, canvas.height);
        for part in &group.parts {
            let at = ctx.at(part.time);
            let mut picture = Image::new(canvas.width, canvas.height);
            self.draw_layers(&at, &[part.layer], &mut picture, true);
            if part.has_effects() {
                picture = self.transition_picture(&at, part, picture);
            }
            let m = part.matrix(self.opts.scale);
            if part.over {
                composite_warp(&mut mixed, &picture, &m, &WarpOpts { sampling: part.sampling, ..Default::default() });
            } else {
                accumulate_warp(&mut mixed, &picture, &m, part.sampling, part.gain);
            }
        }
        canvas.blend_from(&mixed, group.mode, 1.0, group.seed);
    }

    fn transition_picture(&self, ctx: &EvalCtx, part: &TransitionPart, mut picture: Image) -> Image {
        if let Some(c) = self.pipe.from_blend() {
            color::convert(&mut picture, &c);
        }
        let size = (picture.width, picture.height);
        let mut target =
            CpuFx { accel: self.active_accel(), levels: self.pipe.levels, buf: Some(Buf { img: picture, offset: [0.0; 2], scale: self.opts.scale }) };
        self.run_transition_effects(ctx, part, &mut target);
        let Some(buf) = target.buf else { return Image::new(size.0, size.1) };
        let mut picture = match l8engine_effects::adjustment_crop(buf.offset, [0.0; 2], (buf.img.width, buf.img.height), size) {
            Some((dx, dy)) => buf.img.crop(dx, dy, size.0, size.1),
            None => buf.img,
        };
        if let Some(c) = self.pipe.to_blend() {
            color::convert(&mut picture, &c);
        }
        picture
    }

    pub(crate) fn nested_isolates(&self, ctx: &EvalCtx, layer: &Layer, item: ItemId) -> bool {
        self.project
            .comp(item)
            .is_some_and(|comp| comp.has_transitions() && isolating_at(&EvalCtx { comp_id: item, comp, time: ctx.nested_time(layer), ..*ctx }))
    }
}
