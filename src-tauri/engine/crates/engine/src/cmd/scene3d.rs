mod camera;
mod lighting;
mod material;
mod solid;
mod templates;

use l8engine_keyframe::{Keyframe, Value as KV, set_key};
use l8engine_project::{Comp, ItemId, Layer, LayerId, Project};
use l8engine_render::EvalCtx;
use l8engine_time::Tick;
use serde_json::Value;

use super::{CommandSpec, bad, f_p, has_comp, has_layers, layer_mut};
use crate::{EngineError, Result, Session, cmd};

const MIN_REMAINING_SECONDS: f64 = 0.5;

fn comp_of(s: &Session, cid: ItemId) -> Result<&Comp> {
    s.project.comp(cid).ok_or(EngineError::NoComp)
}

fn layer_of(s: &Session, cid: ItemId, lid: LayerId) -> Result<&Layer> {
    comp_of(s, cid)?.layer(lid).ok_or(EngineError::Project(l8engine_project::ProjectError::NoLayer(lid)))
}

fn with_ctx<T>(s: &Session, cid: ItemId, f: impl FnOnce(&EvalCtx) -> T) -> Result<T> {
    with_ctx_at(s, cid, s.time_of(cid), f)
}

fn with_ctx_at<T>(s: &Session, cid: ItemId, t: Tick, f: impl FnOnce(&EvalCtx) -> T) -> Result<T> {
    let mut ctx = EvalCtx::new(&s.project, cid, comp_of(s, cid)?, t);
    ctx.expr = s.expr.as_deref();
    ctx.footage = Some(s.footage.as_ref());
    Ok(f(&ctx))
}

fn layer_id(result: &Value) -> Result<LayerId> {
    result.get("layer").and_then(Value::as_u64).map(LayerId).ok_or_else(|| EngineError::Other("the step created no layer".into()))
}

fn is_animated(l: &Layer, path: &str) -> bool {
    l.props.prop(path).is_some_and(|p| !p.keys.is_empty() || p.expr.is_some())
}

fn has_free_position(l: &Layer) -> bool {
    l.props.prop("transform/positionX").is_none() && !is_animated(l, "transform/position")
}

fn set_static(l: &mut Layer, path: &str, value: KV) {
    if let Some(p) = l.props.prop_mut(path) {
        p.keys.clear();
        p.value = value;
    }
}

fn set_now(l: &mut Layer, path: &str, t: Tick, value: KV) {
    let time = l.layer_time(t);
    if let Some(p) = l.props.prop_mut(path) {
        p.set_value_at(time, value);
    }
}

fn one_of<'a, T>(cmd: &str, name: &str, wanted: &str, options: &'a [(&'static str, T)]) -> Result<&'a T> {
    options.iter().find(|(id, _)| id.eq_ignore_ascii_case(wanted)).map(|(_, v)| v).ok_or_else(|| {
        let ids: Vec<&str> = options.iter().map(|(id, _)| *id).collect();
        bad(cmd, format!("{name}: {}, not `{wanted}`", ids.join("|")))
    })
}

fn animate(proj: &mut Project, cid: ItemId, lid: LayerId, path: &str, keys: Vec<Keyframe>) -> Result<()> {
    let l = layer_mut(proj, cid, lid)?;
    let (first, last) = match (keys.first(), keys.last()) {
        (Some(a), Some(b)) => (l.layer_time(a.time), l.layer_time(b.time)),
        _ => return Ok(()),
    };
    let times: Vec<Tick> = keys.iter().map(|k| l.layer_time(k.time)).collect();
    if let Some(p) = l.props.prop_mut(path) {
        p.keys.retain(|k| k.time < first || k.time > last);
        for (mut k, time) in keys.into_iter().zip(times) {
            k.time = time;
            set_key(&mut p.keys, k);
        }
    }
    Ok(())
}

struct Span {
    start: Tick,
    end: Tick,
}

impl Span {
    fn at(&self, fraction: f64) -> Tick {
        self.start + Tick(((self.end - self.start).0 as f64 * fraction) as i64)
    }
}

fn span_p(s: &Session, p: &Value, cid: ItemId, cmd: &str) -> Result<Span> {
    let comp = comp_of(s, cid)?;
    let (rate, total) = (comp.frame_rate, comp.duration);
    let frame = rate.frame_duration();
    let last = rate.snap_nearest((total - frame).max(Tick::ZERO));
    let start = match f_p(p, "start") {
        Some(v) if !v.is_finite() || v < 0.0 => return Err(bad(cmd, "start: seconds from 0")),
        Some(v) => rate.snap_nearest(Tick::from_seconds_f64(v)).min(last),
        None => {
            let now = s.time_of(cid);
            if (total - now).seconds() < MIN_REMAINING_SECONDS || now >= last { Tick::ZERO } else { now }
        }
    };
    let end = match f_p(p, "duration") {
        Some(v) if !v.is_finite() || v <= 0.0 => return Err(bad(cmd, "duration: seconds above 0")),
        Some(v) => rate.snap_nearest(start + Tick::from_seconds_f64(v).max(frame)).min(last),
        None => last,
    };
    if (end - start).0 < frame.0 / 2 && last > Tick::ZERO {
        return Err(bad(cmd, "start: at least one frame before the end of the composition"));
    }
    Ok(Span { start, end })
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        cmd!(
            "scene3d.template",
            "3D Template",
            [],
            None,
            "{template: title|product|logo|flythrough, text? (title), path? (product: .glb/.gltf/.obj/.stl/.fbx), item? (product: imported model), layer? (product: model layer; logo: shape, text or image layer; default the selected one, else a sample), color?, material?: matte|plastic|metal|glass, lighting?: studio|daylight|sunset|neon|spotlight, background? (gradient backdrop behind all layers; default only in an empty comp), start? (s), duration? (s)}: builds a lit, animated 3D scene in one undo step → {template, layer, layers, camera}",
            has_comp,
            templates::template
        ),
        cmd!(
            "scene3d.make3d",
            "Make 3D",
            [],
            None,
            "{layers?, depth? (px), bevel?: none|angular|concave|convex, bevelDepth? (px), material?: matte|plastic|metal|glass, light? (add studio light when the comp has none; default true)}: gives text and shape layers real depth, places other layers in 3D space",
            has_layers,
            solid::make3d
        ),
        cmd!(
            "scene3d.model",
            "3D Model",
            [],
            None,
            "{path? | item?, name?, light? (default true)}: imports a glTF/GLB/OBJ/STL/FBX model centred on its middle, sized to half the comp and lit → {layer, item, missingTextures}",
            has_comp,
            solid::model
        ),
        cmd!(
            "material.preset",
            "Material Preset",
            [],
            None,
            "{layers?, preset?: matte|plastic|metal|glass|original, color?: #hex|[r,g,b]}: finish and colour of 3D text, shapes, solids and models (flat text and shapes get depth first; original: the model file's own materials)",
            has_layers,
            material::preset
        ),
        cmd!(
            "scene3d.lighting",
            "3D Lighting",
            [],
            None,
            "{preset: studio|daylight|sunset|neon|spotlight|none, intensity? (%, 100), shadows? (default true), rotation? (degrees)}: replaces the lights of the previous preset, keeps your own",
            has_comp,
            lighting::lighting
        ),
        cmd!(
            "scene3d.cameraMove",
            "Camera Move",
            [],
            None,
            "{move: orbit|dollyIn|dollyOut|truck|crane, amount? (orbit: degrees, 45; others: % of the distance; negative turns the move around), start? (s, default the current time), duration? (s, default to the end)}: keyframes the active camera from where it is at `start`, adding one when needed → {camera}",
            has_comp,
            camera::camera_move
        ),
        cmd!(
            "scene3d.focus",
            "Camera Focus",
            [],
            None,
            "{layer? (stays in focus; default the selected 3D layer, else the camera's target), blur? (0..100, 35; 0 = everything sharp)}: depth of field of the active camera, adding one when needed → {camera}",
            has_comp,
            camera::focus
        ),
    ]
}
