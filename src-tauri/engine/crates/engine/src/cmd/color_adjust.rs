use std::sync::Arc;

use l8engine_keyframe::Value as KV;
use l8engine_project::build::Ids;
use l8engine_project::{Comp, ItemId, Layer, LayerId, Project, PropGroup};
use serde_json::{Map, Value, json};

use super::{CommandSpec, bad, has_layers, layer_p, layers_p, merge_p, time_p, unlocked};
use crate::{EngineError, Result, Session, cmd, query};

const EFFECT: &str = "ec.color.lumetri";
const LOOK: &str = "creative/look";
const LOOK_FILE: &str = "creative/lookFile";
const NO_LOOK: u32 = 0;
const FILE_LOOK: u32 = 1;
const MAX_COMPARE_SIDE: u64 = 1920;

const CONTROLS: [(&str, &str, f64, f64, f64); 11] = [
    ("exposure", "basicCorrection/tone/exposure", -5.0, 5.0, 0.0),
    ("contrast", "basicCorrection/tone/contrast", -100.0, 100.0, 0.0),
    ("highlights", "basicCorrection/tone/highlights", -100.0, 100.0, 0.0),
    ("shadows", "basicCorrection/tone/shadows", -100.0, 100.0, 0.0),
    ("whites", "basicCorrection/tone/whites", -100.0, 100.0, 0.0),
    ("blacks", "basicCorrection/tone/blacks", -100.0, 100.0, 0.0),
    ("temperature", "basicCorrection/whiteBalance/temperature", -100.0, 100.0, 0.0),
    ("tint", "basicCorrection/whiteBalance/tint", -100.0, 100.0, 0.0),
    ("saturation", "basicCorrection/saturation", 0.0, 200.0, 100.0),
    ("vibrance", "creative/adjustments/vibrance", -100.0, 100.0, 0.0),
    ("lutStrength", "creative/lookIntensity", 0.0, 200.0, 100.0),
];

fn correction(layer: &Layer) -> Option<&PropGroup> {
    layer.effects()?.groups().find(|group| group.match_id == EFFECT)
}

fn correction_mut(layer: &mut Layer) -> Option<&mut PropGroup> {
    layer.props.sub_mut("effects")?.children.iter_mut().filter_map(l8engine_project::Node::as_group_mut).find(|group| group.match_id == EFFECT)
}

fn state(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, id) = layer_p(s, p, "color.state")?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let layer = comp.layer(id).ok_or(EngineError::NoComp)?;
    let at = layer.layer_time(time_p(s, p, Some(comp)));
    let group = correction(layer);
    let mut values = Map::new();
    let mut animated = vec![];
    for (name, path, _, _, default) in CONTROLS {
        let property = group.and_then(|group| group.prop(path));
        values.insert(name.into(), json!(property.map_or(default, |property| property.value_at(at).as_f64())));
        if property.is_some_and(l8engine_project::Property::is_animated) {
            animated.push(name);
        }
    }
    let text =
        |path: &str| group.and_then(|group| group.prop(path)).and_then(|property| if let KV::Str(text) = &property.value { Some(text.clone()) } else { None });
    let from_file = group.and_then(|group| group.prop(LOOK)).is_some_and(|look| look.value == KV::Enum(FILE_LOOK));
    let lut = text(LOOK_FILE).filter(|path| from_file && !path.is_empty() && !path.contains('\n'));
    Ok(json!({
        "layer": id.0, "present": group.is_some(), "enabled": group.is_none_or(|group| group.enabled), "values": values, "animated": animated, "lut": lut,
    }))
}

fn adjust(s: &mut Session, p: &Value) -> Result<Value> {
    const CMD: &str = "color.adjust";
    let (cid, ids) = layers_p(s, p)?;
    let ids = unlocked(s, cid, ids, CMD)?;
    let empty = Map::new();
    let wanted = p.get("values").and_then(Value::as_object).unwrap_or(&empty);
    let mut changes: Vec<(&str, f64)> = vec![];
    for (name, value) in wanted {
        let (_, path, low, high, _) = CONTROLS.iter().find(|control| control.0 == name).ok_or_else(|| bad(CMD, format!("unknown control `{name}`")))?;
        let value = value.as_f64().filter(|value| (*low..=*high).contains(value)).ok_or_else(|| bad(CMD, format!("{name} must be {low} to {high}")))?;
        changes.push((path, value));
    }
    let lut = match p.get("lut") {
        None => None,
        Some(Value::Null) => Some(None),
        Some(Value::String(path)) => {
            if l8engine_effects::linked_file::choose(path) {
                s.events.push(crate::Event::PurgeCaches);
            }
            let known = path.to_ascii_lowercase().ends_with(".cube") && l8engine_effects::load_lut(path).is_some();
            Some(Some(known.then(|| path.clone()).ok_or_else(|| bad(CMD, "this file is not a readable .cube LUT"))?))
        }
        Some(_) => return Err(bad(CMD, "lut: path to a .cube file or null")),
    };
    if changes.is_empty() && lut.is_none() {
        return Err(bad(CMD, "give `values` or `lut`"));
    }
    let spec = l8engine_effects::find(EFFECT).ok_or_else(|| bad(CMD, "color correction is not available"))?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let time = time_p(s, p, Some(comp));
    let targets: Vec<(LayerId, [f64; 2])> = comp
        .layers
        .iter()
        .filter(|layer| ids.contains(&layer.id) && layer.effects().is_some() && layer.has_video())
        .map(|layer| (layer.id, l8engine_render::effect_bounds(&s.project, comp, layer).0))
        .collect();
    if targets.is_empty() {
        return Err(bad(CMD, "select a visible clip"));
    }
    s.edit("Color Correction", merge_p(p), |project, _| {
        let mut next = project.next_id;
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        for (id, size) in &targets {
            let Some(layer) = comp.layers.find_mut(|layer| layer.id == *id) else { continue };
            let at = layer.layer_time(time);
            if correction(layer).is_none() {
                let group = l8engine_effects::instantiate(spec, &mut Ids(&mut next), spec.name, *size);
                if let Some(effects) = layer.props.sub_mut("effects") {
                    effects.children.insert(0, group.into());
                }
            }
            let Some(group) = correction_mut(layer) else { continue };
            for (path, value) in &changes {
                if let Some(property) = group.prop_mut(path) {
                    property.set_value_at(at, KV::Scalar(*value));
                }
            }
            if let Some(file) = &lut {
                for (path, value) in
                    [(LOOK, KV::Enum(if file.is_some() { FILE_LOOK } else { NO_LOOK })), (LOOK_FILE, KV::Str(file.clone().unwrap_or_default()))]
                {
                    if let Some(property) = group.prop_mut(path) {
                        property.value = value;
                        property.keys.clear();
                    }
                }
            }
        }
        project.next_id = next;
        Ok(())
    })?;
    Ok(json!({"layers": targets.iter().map(|(id, _)| id.0).collect::<Vec<_>>()}))
}

fn reset(s: &mut Session, p: &Value) -> Result<Value> {
    const CMD: &str = "color.reset";
    let (cid, ids) = layers_p(s, p)?;
    let ids = unlocked(s, cid, ids, CMD)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    if !comp.layers.iter().any(|layer| ids.contains(&layer.id) && correction(layer).is_some()) {
        return Err(bad(CMD, "there is no color correction"));
    }
    s.edit("Reset Color Correction", None, |project, state| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        for layer in comp.layers.iter_mut_where(|layer| ids.contains(&layer.id)) {
            if let Some(effects) = layer.props.sub_mut("effects") {
                effects.children.retain(|child| child.match_id() != EFFECT);
            }
        }
        state.selected_props.clear();
        state.selected_keys.clear();
        Ok(())
    })?;
    Ok(Value::Null)
}

fn without_correction(comp: &mut Comp, ids: &[LayerId]) {
    for layer in comp.layers.iter_mut_where(|layer| ids.contains(&layer.id)) {
        if let Some(effects) = layer.props.sub_mut("effects") {
            effects.children.retain(|child| child.match_id() != EFFECT);
        }
    }
}

fn picture(s: &Session, cid: ItemId, time: l8engine_time::Tick, side: u32) -> Result<Value> {
    let (width, height, rgba) = s.render_rgba8(cid, time, side)?;
    let png = super::comp_more::encode_png(&rgba, width, height).map_err(EngineError::Other)?;
    Ok(json!({"width": width, "height": height, "src": format!("data:image/png;base64,{}", l8engine_track::roto::rle::base64_encode(&png))}))
}

struct Swapped<'a> {
    session: &'a mut Session,
    project: Arc<Project>,
}

impl<'a> Swapped<'a> {
    fn new(session: &'a mut Session, project: Arc<Project>) -> Self {
        let project = std::mem::replace(&mut session.project, project);
        Self { session, project }
    }
}

impl Drop for Swapped<'_> {
    fn drop(&mut self) {
        std::mem::swap(&mut self.session.project, &mut self.project);
    }
}

fn compare(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, ids) = layers_p(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let time = time_p(s, p, Some(comp));
    let side = p.get("maxSide").and_then(Value::as_u64).unwrap_or(960).clamp(64, MAX_COMPARE_SIDE) as u32;
    let after = picture(s, cid, time, side)?;
    let mut plain = (*s.project).clone();
    without_correction(plain.comp_mut(cid).ok_or(EngineError::NoComp)?, &ids);
    let shown = Swapped::new(s, Arc::new(plain));
    let before = picture(shown.session, cid, time, side)?;
    Ok(json!({"before": before, "after": after}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!("color.state", "Color Correction Values", "{layer?} → {present, enabled, values: {exposure, contrast, …}, animated, lut}", state),
        cmd!(
            "color.adjust",
            "Color Correction",
            [],
            None,
            "{layers?, values?: {exposure -5..5, contrast, highlights, shadows, whites, blacks, temperature, tint, vibrance -100..100, saturation 0..200, lutStrength 0..200}, lut?: .cube path | null, merge?}",
            has_layers,
            adjust
        ),
        cmd!("color.reset", "Remove Color Correction", [], None, "{layers?}", has_layers, reset),
        query!("color.compare", "Compare Before and After Color Correction", "{layers?, time?, maxSide?} → {before, after: {width, height, src}}", compare),
    ]
}

#[cfg(test)]
mod tests;
