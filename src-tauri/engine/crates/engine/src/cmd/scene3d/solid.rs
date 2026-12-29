use l8engine_keyframe::Value as KV;
use l8engine_project::{ItemId, LayerId, LayerSource};
use l8engine_render::content_bounds;
use serde_json::{Value, json};

use super::{Session, bad, comp_of, has_free_position, is_animated, layer_id, layer_mut, layer_of, lighting, material, one_of, set_now, set_static, with_ctx};
use crate::Result;
use crate::cmd::app_more::grouped;
use crate::cmd::model3d::use_advanced_3d;
use crate::cmd::{b_p, comp_id, f_p, layers_p, str_p};

const MAKE: &str = "scene3d.make3d";
const MODEL: &str = "scene3d.model";
const TEXT_DEPTH: f64 = 0.26;
const SHAPE_DEPTH: f64 = 0.16;
const BEVEL_SHARE: f64 = 0.14;
const MAX_DEPTH: f64 = 10_000.0;
const DEPTH: &str = "geometryOptions/extrusionDepth";
const BEVELS: [(&str, u32); 4] = [("none", 0), ("angular", 1), ("concave", 2), ("convex", 3)];

#[derive(Default)]
pub(super) struct Shape {
    pub depth: Option<f64>,
    pub bevel: Option<u32>,
    pub bevel_depth: Option<f64>,
}

impl Shape {
    fn of(p: &Value) -> Result<Shape> {
        let size = |k: &str| match f_p(p, k) {
            Some(v) if !v.is_finite() || !(0.0..=MAX_DEPTH).contains(&v) => Err(bad(MAKE, format!("{k}: 0 to {MAX_DEPTH} px"))),
            v => Ok(v),
        };
        let bevel = str_p(p, "bevel").map(|b| one_of(MAKE, "bevel", b, &BEVELS).copied()).transpose()?;
        Ok(Shape { depth: size("depth")?, bevel, bevel_depth: size("bevelDepth")? })
    }

    fn is_default(&self) -> bool {
        self.depth.is_none() && self.bevel.is_none() && self.bevel_depth.is_none()
    }
}

pub(super) fn is_extrudable(source: &LayerSource) -> bool {
    matches!(source, LayerSource::Text | LayerSource::Shape)
}

fn own_depth(s: &Session, cid: ItemId, lid: LayerId) -> Result<Option<f64>> {
    let (l, t) = (layer_of(s, cid, lid)?, s.time_of(cid));
    let depth = l.props.prop(DEPTH).map_or(0.0, |p| p.value_at(l.layer_time(t)).as_f64());
    Ok((depth > 0.0 || is_animated(l, DEPTH)).then_some(depth))
}

fn default_depth(s: &Session, cid: ItemId, lid: LayerId, bounds: Option<[f64; 4]>) -> Result<f64> {
    let l = layer_of(s, cid, lid)?;
    if let Some(KV::Text(doc)) = l.props.prop("text/sourceText").map(|p| &p.value) {
        return Ok((doc.size * TEXT_DEPTH).max(1.0));
    }
    let side = bounds.map_or(200.0, |b| (b[2] - b[0]).min(b[3] - b[1]));
    Ok((side * SHAPE_DEPTH).max(1.0))
}

pub(super) fn ensure_solid(s: &mut Session, cid: ItemId, lid: LayerId, shape: &Shape) -> Result<()> {
    let l = layer_of(s, cid, lid)?;
    let (source, name, flat) = (l.source.clone(), l.name.clone(), !l.is_3d());
    if matches!(source, LayerSource::Camera | LayerSource::Light { .. } | LayerSource::Null) || !l.has_video() {
        return Err(bad(MAKE, format!("`{name}` has no picture to place in 3D")));
    }
    let own = own_depth(s, cid, lid)?;
    let extrude = is_extrudable(&source) && (own.is_none() || !shape.is_default());
    let bounds = with_ctx(s, cid, |ctx| ctx.comp.layer(lid).and_then(|l| content_bounds(ctx, l)))?;
    let depth = match shape.depth.or(own) {
        Some(depth) => depth,
        None => default_depth(s, cid, lid, bounds)?,
    };
    let t = s.time_of(cid);
    s.edit("Make 3D", None, |proj, _| {
        layer_mut(proj, cid, lid)?.switches.three_d = true;
        use_advanced_3d(proj, cid)?;
        let l = layer_mut(proj, cid, lid)?;
        if !extrude {
            return Ok(());
        }
        if own.is_none() || shape.depth.is_some() {
            set_now(l, DEPTH, t, KV::Scalar(depth));
        }
        if flat || shape.bevel.is_some() {
            set_now(l, "geometryOptions/bevelStyle", t, KV::Enum(shape.bevel.unwrap_or(BEVELS[3].1)));
        }
        if flat || shape.bevel_depth.is_some() {
            set_now(l, "geometryOptions/bevelDepth", t, KV::Scalar(shape.bevel_depth.unwrap_or(depth * BEVEL_SHARE)));
        }
        set_now(l, "materialOptions/castsShadows", t, KV::Enum(1));
        if flat && has_free_position(l) && let Some(b) = bounds {
            centre_anchor(l, [(b[0] + b[2]) / 2.0, (b[1] + b[3]) / 2.0, depth / 2.0]);
        }
        Ok(())
    })
}

fn centre_anchor(l: &mut l8engine_project::Layer, centre: [f64; 3]) {
    let still = |path: &str| l.props.prop(path).filter(|p| p.keys.is_empty() && p.expr.is_none()).map(|p| p.value.clone());
    let turned = ["transform/rotation", "transform/rotationX", "transform/rotationY"].iter().any(|path| still(path).is_none_or(|v| v.as_f64() != 0.0));
    let (Some(anchor), Some(position), Some(scale)) = (still("transform/anchor"), still("transform/position"), still("transform/scale")) else { return };
    if turned {
        return;
    }
    let (from, at, scale) = (anchor.as_vec3(), position.as_vec3(), scale.as_vec3());
    let moved: [f64; 3] = std::array::from_fn(|k| at[k] + (centre[k] - from[k]) * scale[k] / 100.0);
    set_static(l, "transform/anchor", KV::Vec3(centre));
    set_static(l, "transform/position", KV::Vec3(moved));
}

pub(super) fn make3d(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, layers) = layers_p(s, p)?;
    if layers.is_empty() {
        return Err(bad(MAKE, "select a layer"));
    }
    let shape = Shape::of(p)?;
    let finish = str_p(p, "material").map(str::to_string);
    let light = b_p(p, "light").unwrap_or(true);
    grouped(s, "Make 3D", |s| {
        for lid in &layers {
            ensure_solid(s, cid, *lid, &shape)?;
        }
        if let Some(finish) = &finish {
            let solid: Vec<LayerId> = layers.iter().copied().filter(|l| layer_of(s, cid, *l).is_ok_and(|l| is_extrudable(&l.source) || l.source.is_model())).collect();
            material::finish(s, cid, &solid, finish)?;
        }
        if light { lighting::ensure(s, cid) } else { Ok(()) }
    })?;
    Ok(json!({"layers": layers.iter().map(|l| l.0).collect::<Vec<_>>()}))
}

pub(super) fn add_model(s: &mut Session, p: &Value, cid: ItemId) -> Result<(LayerId, Value)> {
    let mut q = json!({"comp": cid.0});
    for k in ["path", "item", "name"] {
        if let Some(v) = p.get(k).filter(|v| !v.is_null()) {
            q[k] = v.clone();
        }
    }
    let mut made = s.execute("layer.newModel", q)?;
    let lid = layer_id(&made)?;
    let model = centre_model(s, cid, lid)?;
    s.edit("3D Model", None, |proj, _| {
        set_static(layer_mut(proj, cid, lid)?, "materialOptions/castsShadows", KV::Enum(1));
        Ok(())
    })?;
    let triangles = model.drawn_triangles();
    made["missingTextures"] = json!(model.missing);
    made["triangles"] = json!(triangles);
    if !model.missing.is_empty() {
        s.toast(format!("3D model: {} missing or unreadable texture(s): {}", model.missing.len(), model.missing.join(", ")));
    }
    if triangles > l8engine_model::SLOW_TRIANGLES {
        s.toast(format!("3D model: {triangles} triangles; the preview may stutter"));
    }
    Ok((lid, made))
}

pub(super) fn model_of(s: &Session, cid: ItemId, lid: LayerId) -> Result<std::sync::Arc<l8engine_model::Model>> {
    let LayerSource::Model { item } = layer_of(s, cid, lid)?.source else { return Err(bad(MODEL, "not a 3D model")) };
    let model = s.project.item(item).and_then(|i| match &i.kind {
        l8engine_project::ItemKind::Footage(f) => s.footage.model(item, f),
        _ => None,
    });
    model.ok_or_else(|| bad(MODEL, "the model file can't be read"))
}

pub(super) fn centre_model(s: &mut Session, cid: ItemId, lid: LayerId) -> Result<std::sync::Arc<l8engine_model::Model>> {
    let model = model_of(s, cid, lid)?;
    let (low, high) = model.bounds().ok_or_else(|| bad(MODEL, "the model has no visible surface"))?;
    let unit = layer_of(s, cid, lid)?.props.prop("geometryOptions/unitScale").map_or(1.0, |p| p.value.as_f64());
    let middle: [f64; 3] = std::array::from_fn(|k| (low[k] + high[k]) / 2.0 * unit);
    s.edit("Centre Model", None, |proj, _| {
        let l = layer_mut(proj, cid, lid)?;
        if has_free_position(l) && !is_animated(l, "transform/anchor") {
            set_static(l, "transform/anchor", KV::Vec3([middle[0], -middle[1], -middle[2]]));
        }
        Ok(())
    })?;
    Ok(model)
}

pub(super) fn model(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    if p.get("path").is_none() && p.get("item").is_none() {
        return Err(bad(MODEL, "missing `path` or `item`"));
    }
    comp_of(s, cid)?;
    grouped(s, "3D Model", |s| {
        let (_, made) = add_model(s, p, cid)?;
        if b_p(p, "light").unwrap_or(true) {
            lighting::ensure(s, cid)?;
        }
        Ok(made)
    })
}
