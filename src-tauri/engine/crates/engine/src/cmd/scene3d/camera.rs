use l8engine_geom::{Vec3, vec3};
use l8engine_keyframe::{Interp, Keyframe, Value as KV};
use l8engine_project::{ItemId, Layer, LayerId};
use l8engine_render::three_d::camera;
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::{Session, Span, animate, bad, comp_of, layer_id, layer_mut, layer_of, one_of, set_static, span_p, with_ctx_at};
use crate::Result;
use crate::cmd::app_more::grouped;
use crate::cmd::{comp_id, f_p, resolve_layer, str_p};

const MOVE: &str = "scene3d.cameraMove";
const FOCUS: &str = "scene3d.focus";
const CAMERA_NAME: &str = "Kamera";
const MAX_ARC: f64 = 45.0;
const DEFAULT_BLUR: f64 = 35.0;
const SHARPEST_BLUR: f64 = 25.0;
const NEAREST_SHARE: f64 = 0.05;

#[derive(Clone, Copy, PartialEq)]
pub(super) enum Move {
    Orbit,
    DollyIn,
    DollyOut,
    Truck,
    Crane,
}

const MOVES: [(&str, (Move, f64)); 5] = [
    ("orbit", (Move::Orbit, 45.0)),
    ("dollyIn", (Move::DollyIn, 25.0)),
    ("dollyOut", (Move::DollyOut, 35.0)),
    ("truck", (Move::Truck, 30.0)),
    ("crane", (Move::Crane, 35.0)),
];

struct Pose {
    eye: Vec3,
    target: Vec3,
    values: Vec<(String, KV)>,
}

fn active(s: &Session, cid: ItemId, at: Tick) -> Result<Option<&Layer>> {
    Ok(comp_of(s, cid)?.active_camera(at))
}

fn is_steerable(l: &Layer) -> bool {
    let driven = |path: &str| l.props.prop(path).is_some_and(|p| p.expr.is_some());
    camera::is_two_node(l) && l.props.prop("transform/positionX").is_none() && !driven("transform/position") && !driven("transform/poi")
}

fn pose(s: &Session, cid: ItemId, cam: LayerId, at: Tick) -> Result<Option<Pose>> {
    with_ctx_at(s, cid, at, |ctx| {
        let cam = ctx.comp.layer(cam)?;
        let state = camera::layer_camera(ctx, cam);
        let transform = cam.transform()?;
        let aim = Vec3::from(ctx.v3(cam, transform, "poi", [0.0; 3])) - Vec3::from(ctx.position(cam, transform));
        let reach = if camera::is_two_node(cam) { aim.length() } else { state.zoom };
        let options = cam.props.sub("cameraOptions")?.props().map(|p| (format!("cameraOptions/{}", p.match_id), ctx.value(cam, p)));
        let roll = transform.get("rotation").map(|p| ("transform/rotation".to_string(), ctx.value(cam, p)));
        Some(Pose { eye: state.eye, target: state.eye + state.forward() * reach, values: options.chain(roll).collect() })
    })
}

pub(super) fn add(s: &mut Session, cid: ItemId, from: Tick) -> Result<LayerId> {
    add_posed(s, cid, from, None)
}

fn add_first(s: &mut Session, cid: ItemId, at: Tick) -> Result<LayerId> {
    let others = comp_of(s, cid)?.layers.iter().any(Layer::is_camera);
    add(s, cid, if others { at } else { Tick::ZERO })
}

fn add_posed(s: &mut Session, cid: ItemId, from: Tick, pose: Option<Pose>) -> Result<LayerId> {
    let selected = std::mem::take(&mut s.state.selected_layers);
    let made = s.execute("layer.newCamera", json!({"comp": cid.0, "name": CAMERA_NAME}));
    s.state.selected_layers = selected;
    let cam = layer_id(&made?)?;
    s.edit("Camera", None, |proj, _| {
        let l = layer_mut(proj, cid, cam)?;
        l.in_point = from;
        if let Some(pose) = pose {
            set_static(l, "transform/position", KV::Vec3(camera::arr(pose.eye)));
            set_static(l, "transform/poi", KV::Vec3(camera::arr(pose.target)));
            pose.values.into_iter().for_each(|(path, value)| set_static(l, &path, value));
        }
        Ok(())
    })?;
    Ok(cam)
}

fn steerable(s: &mut Session, cid: ItemId, at: Tick) -> Result<LayerId> {
    match active(s, cid, at)?.map(|l| (l.id, is_steerable(l))) {
        Some((id, true)) => Ok(id),
        Some((id, false)) => {
            let pose = pose(s, cid, id, at)?;
            add_posed(s, cid, at, pose)
        }
        None => add_first(s, cid, at),
    }
}

fn eased(time: Tick, at: Vec3) -> Keyframe {
    Keyframe::new(time, KV::Vec3(camera::arr(at))).eased()
}

fn passing(time: Tick, at: Vec3) -> Keyframe {
    let mut k = Keyframe::new(time, KV::Vec3(camera::arr(at)));
    k.roving = true;
    k.in_interp = Interp::Bezier;
    k.out_interp = Interp::Bezier;
    k.auto_bezier = true;
    k
}

fn around(pivot: Vec3, offset: Vec3, degrees: f64) -> Vec3 {
    let (sin, cos) = degrees.to_radians().sin_cos();
    pivot + vec3(offset.x * cos + offset.z * sin, offset.y, offset.z * cos - offset.x * sin)
}

fn arc(span: &Span, pivot: Vec3, offset: Vec3, degrees: f64) -> Vec<Keyframe> {
    let pieces = (degrees.abs() / MAX_ARC).ceil().max(1.0);
    let step = degrees / pieces;
    let handle = 4.0 / 3.0 * (step.to_radians() / 4.0).tan();
    (0..=pieces as usize)
        .map(|i| {
            let part = i as f64 / pieces;
            let at = around(pivot, offset, degrees * part);
            let time = span.at(part);
            let mut k = if part == 0.0 || part == 1.0 { eased(time, at) } else { passing(time, at) };
            let out = at - pivot;
            let tangent = vec3(out.z, 0.0, -out.x) * handle;
            k.spatial_auto = false;
            k.spatial_continuous = true;
            k.spatial_out = camera::arr(tangent);
            k.spatial_in = camera::arr(-tangent);
            k
        })
        .collect()
}

pub(super) fn fly(s: &mut Session, cid: ItemId, cam: LayerId, span: &Span, stops: &[(f64, [f64; 3], [f64; 3])]) -> Result<()> {
    let last = stops.len().saturating_sub(1);
    let path = |pick: fn(&(f64, [f64; 3], [f64; 3])) -> [f64; 3]| {
        stops
            .iter()
            .enumerate()
            .map(|(i, stop)| {
                let (time, at) = (span.at(stop.0), Vec3::from(pick(stop)));
                if i == 0 || i == last {
                    return eased(time, at);
                }
                let mut k = passing(time, at);
                k.roving = false;
                k
            })
            .collect::<Vec<_>>()
    };
    s.edit("Camera Move", None, |proj, _| {
        animate(proj, cid, cam, "transform/position", path(|stop| stop.1))?;
        animate(proj, cid, cam, "transform/poi", path(|stop| stop.2))
    })
}

pub(super) fn run(s: &mut Session, cid: ItemId, kind: Move, amount: f64, span: &Span) -> Result<LayerId> {
    let cam = steerable(s, cid, span.start)?;
    let l = layer_of(s, cid, cam)?;
    let start = l.layer_time(span.start);
    let at = |path: &str| l.props.prop(path).map_or([0.0; 3], |p| p.value_at(start).as_vec3());
    let (eye, pivot) = (Vec3::from(at("transform/position")), Vec3::from(at("transform/poi")));
    let offset = eye - pivot;
    let distance = offset.length();
    if distance < 1.0 {
        return Err(bad(MOVE, "the camera sits on its target; move it away first"));
    }
    let share = amount / 100.0;
    let side = vec3(-offset.z, 0.0, offset.x).normalize() * (distance * share);
    let line = |from: Vec3, to: Vec3| vec![eased(span.start, from), eased(span.end, to)];
    let stay = l.props.prop("transform/poi").is_some_and(|p| !p.keys.is_empty()).then(|| line(pivot, pivot));
    let (path, target) = match kind {
        Move::Orbit => (arc(span, pivot, offset, amount), stay),
        Move::DollyIn => (line(eye, pivot + offset * (1.0 - share).max(NEAREST_SHARE)), stay),
        Move::DollyOut => (line(eye, pivot + offset * (1.0 + share).max(NEAREST_SHARE)), stay),
        Move::Truck => (line(eye, eye + side), Some(line(pivot, pivot + side))),
        Move::Crane => (line(eye, eye - vec3(0.0, distance * share, 0.0)), stay),
    };
    s.edit("Camera Move", None, |proj, _| {
        animate(proj, cid, cam, "transform/position", path)?;
        target.map_or(Ok(()), |keys| animate(proj, cid, cam, "transform/poi", keys))
    })?;
    Ok(cam)
}

pub(super) fn camera_move(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let wanted = str_p(p, "move").ok_or_else(|| bad(MOVE, "missing `move` (orbit|dollyIn|dollyOut|truck|crane)"))?;
    let (kind, usual) = *one_of(MOVE, "move", wanted, &MOVES)?;
    let amount = f_p(p, "amount").unwrap_or(usual);
    let limit = if kind == Move::Orbit { 3600.0 } else { 1000.0 };
    if !amount.is_finite() || amount.abs() > limit {
        return Err(bad(MOVE, format!("amount: -{limit} to {limit}")));
    }
    let span = span_p(s, p, cid, MOVE)?;
    if span.end <= span.start {
        return Err(bad(MOVE, "the composition is a single frame; a move needs at least two"));
    }
    let cam = grouped(s, "Camera Move", |s| run(s, cid, kind, amount, &span))?;
    Ok(json!({"camera": cam.0, "start": span.start.seconds(), "end": span.end.seconds()}))
}

pub(super) fn set_focus(s: &mut Session, cid: ItemId, target: Option<LayerId>, blur: f64, t: Tick) -> Result<Option<LayerId>> {
    let found = active(s, cid, t)?.map(|l| (l.id, camera::is_two_node(l)));
    let (cam, aims) = match found {
        Some(found) => found,
        None if blur <= 0.0 => return Ok(None),
        None => (add_first(s, cid, t)?, true),
    };
    let width = comp_of(s, cid)?.width as f64;
    s.edit("Camera Focus", None, |proj, _| {
        let l = layer_mut(proj, cid, cam)?;
        set_static(l, "cameraOptions/dof", KV::Bool(blur > 0.0));
        if blur > 0.0 {
            set_static(l, "cameraOptions/aperture", KV::Scalar(camera::default_aperture(width) * blur / SHARPEST_BLUR));
        }
        Ok(())
    })?;
    if blur <= 0.0 {
        return Ok(Some(cam));
    }
    let link = match target {
        Some(l) => Some(("camera.linkFocusToLayer", json!({"comp": cid.0, "camera": cam.0, "layer": l.0}))),
        None if aims => Some(("camera.linkFocusToPoi", json!({"comp": cid.0, "camera": cam.0}))),
        None => None,
    };
    if let Some((command, params)) = link.filter(|_| s.expr.is_some()) {
        s.execute(command, params)?;
        return Ok(Some(cam));
    }
    let depth = with_ctx_at(s, cid, t, |ctx| {
        let cam = ctx.comp.layer(cam)?;
        let state = camera::layer_camera(ctx, cam);
        let at = match target.and_then(|t| ctx.comp.layer(t)) {
            Some(l) => ctx.world_matrix(l).apply(l.transform().map_or([0.0; 3], |tr| ctx.v3(l, tr, "anchor", [0.0; 3])).into()),
            None if aims => cam.transform().map_or([0.0; 3], |tr| ctx.v3(cam, tr, "poi", [0.0; 3])).into(),
            None => return Some(state.zoom),
        };
        Some(state.depth(at))
    })?;
    if let Some(depth) = depth.filter(|d| d.is_finite() && *d > 0.0) {
        s.edit("Camera Focus", None, |proj, _| {
            let l = layer_mut(proj, cid, cam)?;
            if let Some(p) = l.props.prop_mut("cameraOptions/focusDistance") {
                p.expr = None;
            }
            set_static(l, "cameraOptions/focusDistance", KV::Scalar(depth));
            Ok(())
        })?;
    }
    Ok(Some(cam))
}

pub(super) fn focus(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let blur = f_p(p, "blur").unwrap_or(DEFAULT_BLUR);
    if !blur.is_finite() || !(0.0..=100.0).contains(&blur) {
        return Err(bad(FOCUS, "blur: 0 to 100"));
    }
    let comp = comp_of(s, cid)?;
    let usable = |id: &LayerId| comp.layer(*id).is_some_and(|l| l.is_3d() && !l.is_camera() && !l.is_light());
    let target = match p.get("layer").filter(|v| !v.is_null()) {
        Some(v) => Some(resolve_layer(comp, v).filter(usable).ok_or_else(|| bad(FOCUS, "layer: a 3D layer of this composition"))?),
        None => s.state.selected_layers.iter().copied().find(usable),
    };
    let t = s.time_of(cid);
    let cam = grouped(s, "Camera Focus", |s| set_focus(s, cid, target, blur, t))?;
    Ok(json!({"camera": cam.map(|c| c.0), "layer": target.map(|l| l.0), "blur": blur}))
}
