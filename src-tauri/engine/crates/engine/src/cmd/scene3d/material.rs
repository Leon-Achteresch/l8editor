use l8engine_keyframe::Value as KV;
use l8engine_project::build::{self, FINISH_OPTIONS, Ids};
use l8engine_project::{ItemId, Layer, LayerId, LayerSource, Node, PropGroup};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::solid::{Shape, ensure_solid};
use super::{Session, bad, layer_mut, layer_of, one_of};
use crate::Result;
use crate::cmd::app_more::grouped;
use crate::cmd::layer::color_p;
use crate::cmd::{layers_p, str_p};

const CMD: &str = "material.preset";

#[derive(Clone, Copy)]
pub(super) struct Finish {
    metallic: f64,
    roughness: f64,
    glass: f64,
    shadows: bool,
}

pub(super) const FINISHES: [(&str, Finish); 4] = [
    ("matte", Finish { metallic: 0.0, roughness: 88.0, glass: 0.0, shadows: true }),
    ("plastic", Finish { metallic: 0.0, roughness: 26.0, glass: 0.0, shadows: true }),
    ("metal", Finish { metallic: 100.0, roughness: 20.0, glass: 0.0, shadows: true }),
    ("glass", Finish { metallic: 0.0, roughness: 3.0, glass: 94.0, shadows: false }),
];

fn is_primitive(l: &Layer) -> bool {
    matches!(l.source, LayerSource::Primitive { .. })
}

fn material_mut(l: &mut Layer) -> Result<&mut PropGroup> {
    l.props.sub_mut("materialOptions").ok_or_else(|| bad(CMD, "this layer has no material"))
}

fn apply_finish(next: &mut u64, l: &mut Layer, finish: Finish, t: Tick) -> Result<()> {
    let time = l.layer_time(t);
    let group = material_mut(l)?;
    for (id, value) in FINISH_OPTIONS.into_iter().zip([finish.metallic, finish.roughness, finish.glass]) {
        if group.get(id).is_none() {
            group.children.push(build::finish_option(&mut Ids(next), id).into());
        }
        if let Some(p) = group.get_mut(id) {
            p.set_value_at(time, KV::Scalar(value));
        }
    }
    set_group_shadows(group, finish.shadows, time);
    Ok(())
}

fn set_group_shadows(group: &mut PropGroup, on: bool, time: Tick) {
    if let Some(p) = group.get_mut("castsShadows") {
        p.set_value_at(time, KV::Enum(on as u32));
    }
}

fn restore_original(l: &mut Layer, t: Tick) -> Result<()> {
    let time = l.layer_time(t);
    if is_primitive(l) {
        return Err(bad(CMD, "original: only imported models carry materials of their own"));
    }
    let group = material_mut(l)?;
    set_group_shadows(group, true, time);
    group.children.retain(|c| !matches!(c, Node::Prop(p) if p.match_id == "baseColor" || FINISH_OPTIONS.contains(&p.match_id.as_str())));
    Ok(())
}

fn paint_fills(g: &mut PropGroup, color: [f64; 4], time: Tick) {
    let is_fill = g.match_id == "fill";
    for c in &mut g.children {
        match c {
            Node::Group(g) => paint_fills(g, color, time),
            Node::Prop(p) if is_fill && p.match_id == "color" => p.set_value_at(time, KV::Color(color)),
            Node::Prop(_) => {}
        }
    }
}

pub(super) fn paint(s: &mut Session, cid: ItemId, lid: LayerId, color: [f32; 3], t: Tick) -> Result<()> {
    if matches!(layer_of(s, cid, lid)?.source, LayerSource::Text) {
        return s.execute("layer.setText", json!({"comp": cid.0, "layer": lid.0, "fill": color})).map(|_| ());
    }
    let color = [color[0] as f64, color[1] as f64, color[2] as f64, 1.0];
    s.edit("Material Color", None, |proj, _| {
        let mut next = proj.next_id;
        let l = layer_mut(proj, cid, lid)?;
        let time = l.layer_time(t);
        if matches!(l.source, LayerSource::Shape) {
            if let Some(g) = l.props.sub_mut("contents") {
                paint_fills(g, color, time);
            }
            return Ok(());
        }
        let group = material_mut(l)?;
        if group.get("baseColor").is_none() {
            group.children.push(build::base_color_option(&mut Ids(&mut next)).into());
        }
        if let Some(p) = group.get_mut("baseColor") {
            p.set_value_at(time, KV::Color(color));
        }
        proj.next_id = next;
        Ok(())
    })
}

pub(super) fn finish(s: &mut Session, cid: ItemId, layers: &[LayerId], preset: &str) -> Result<()> {
    let finish = *one_of(CMD, "material", preset, &FINISHES)?;
    let t = s.time_of(cid);
    s.edit("Material Preset", None, |proj, _| {
        let mut next = proj.next_id;
        for lid in layers {
            apply_finish(&mut next, layer_mut(proj, cid, *lid)?, finish, t)?;
        }
        proj.next_id = next;
        Ok(())
    })
}

pub(super) fn preset(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, layers) = layers_p(s, p)?;
    if layers.is_empty() {
        return Err(bad(CMD, "select a 3D layer"));
    }
    let preset = str_p(p, "preset").map(str::to_ascii_lowercase);
    let color = color_p(p, "color");
    if preset.is_none() && color.is_none() {
        return Err(bad(CMD, "give `preset` (matte|plastic|metal|glass|original), `color` or both"));
    }
    if p.get("color").is_some_and(|c| !c.is_null()) && color.is_none() {
        return Err(bad(CMD, "color: #hex or [r, g, b]"));
    }
    for lid in &layers {
        let l = layer_of(s, cid, *lid)?;
        if !matches!(l.source, LayerSource::Text | LayerSource::Shape | LayerSource::Primitive { .. } | LayerSource::Model { .. }) {
            return Err(bad(CMD, format!("`{}` has no 3D surface (use text, shape, solid or model layers)", l.name)));
        }
    }
    let t = s.time_of(cid);
    grouped(s, "Material Preset", |s| {
        match preset.as_deref() {
            Some("original") => s.edit("Material Preset", None, |proj, _| layers.iter().try_for_each(|lid| restore_original(layer_mut(proj, cid, *lid)?, t)))?,
            Some(preset) => {
                for lid in &layers {
                    ensure_solid(s, cid, *lid, &Shape::default())?;
                }
                finish(s, cid, &layers, preset)?;
            }
            None => {}
        }
        if let Some(color) = color {
            for lid in &layers {
                paint(s, cid, *lid, color, t)?;
            }
        }
        Ok(())
    })?;
    Ok(json!({"layers": layers.iter().map(|l| l.0).collect::<Vec<_>>(), "preset": preset}))
}
