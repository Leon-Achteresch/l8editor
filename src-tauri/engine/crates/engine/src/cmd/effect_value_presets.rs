//! Explicit, value-only effect snapshots using the existing .ecpreset format and application path.
use super::animation::{PRESET_TAG, PRESET_VERSION};
use super::{CommandSpec, bad, has_comp, str_p};
use crate::{Result, Session, cmd, query};
use l8engine_keyframe::Value as KV;
use l8engine_project::build::Ids;
use l8engine_project::{GroupKind, ItemId, Layer, LayerId, Node, ParamUi, PropGroup};
use serde_json::{Value, json};
use std::path::Path;

use crate::settings::prefs::MAX_EFFECT_VALUE_PRESETS;
pub(super) const MAX_EFFECT_PRESET_BYTES: usize = 2 * 1024 * 1024;
const NAME_LIMIT: usize = 96;

fn name_valid(name: &str) -> bool {
    !name.trim().is_empty()
        && name.trim() == name
        && name.chars().count() <= NAME_LIMIT
        && !name.chars().any(char::is_control)
        && !name.contains(['/', '\\', ':'])
}

fn validate_path(path: &str) -> Result<String> {
    let p = Path::new(path);
    let name = p.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    if !p.is_absolute()
        || path.contains('\0')
        || p.components().any(|part| matches!(part, std::path::Component::ParentDir))
        || !name_valid(name)
        || !p.extension().is_some_and(|e| e.eq_ignore_ascii_case("ecpreset"))
    {
        return Err(bad("anim.saveEffectValues", "expected an absolute .ecpreset path with a valid name (1–96 characters)"));
    }
    Ok(name.into())
}

fn target<'a>(s: &'a Session, p: &Value) -> Result<(ItemId, LayerId, &'a Layer)> {
    let cid = ItemId(p["comp"].as_u64().ok_or_else(|| bad("anim.effectPresetContext", "missing comp"))?);
    let lid = LayerId(p["layer"].as_u64().ok_or_else(|| bad("anim.effectPresetContext", "missing layer"))?);
    let layer = s
        .project
        .comp(cid)
        .and_then(|comp| comp.layer(lid))
        .filter(|layer| layer.effects().is_some())
        .ok_or_else(|| bad("anim.effectPresetContext", "effect target no longer exists"))?;
    Ok((cid, lid, layer))
}

fn check_revision(s: &Session, p: &Value) -> Result<()> {
    if p["expectedRevision"].as_u64() != Some(s.revision) {
        return Err(bad("anim.applyPreset", "preset context is outdated; select the target again"));
    }
    Ok(())
}

fn context(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, lid, layer) = target(s, p)?;
    let name = match p.get("effect") {
        None => None,
        Some(value) => {
            let uid = value.as_u64().ok_or_else(|| bad("anim.effectPresetContext", "invalid effect"))?;
            Some(
                layer
                    .effects()
                    .and_then(|fx| fx.groups().find(|g| g.uid == uid))
                    .ok_or_else(|| bad("anim.effectPresetContext", "effect no longer exists"))?
                    .name
                    .clone(),
            )
        }
    };
    Ok(json!({"revision":s.revision,"comp":cid.0,"layer":lid.0,"effect":p.get("effect"),"name":name}))
}

fn validate_group(source: &PropGroup, expected: &PropGroup) -> Result<()> {
    let invalid = || bad("anim.applyPreset", "incompatible effect start values");
    if source.match_id != expected.match_id
        || source.children.len() != expected.children.len()
        || std::mem::discriminant(&source.kind) != std::mem::discriminant(&expected.kind)
    {
        return Err(invalid());
    }
    let mut seen = std::collections::HashSet::new();
    for node in &source.children {
        if !seen.insert(node.match_id()) {
            return Err(invalid());
        }
        let original = expected.children.iter().find(|other| other.match_id() == node.match_id()).ok_or_else(invalid)?;
        match (node, original) {
            (Node::Group(group), Node::Group(template)) => validate_group(group, template)?,
            (Node::Prop(property), Node::Prop(template)) => {
                if !property.keys.is_empty()
                    || property.expr.is_some()
                    || property.ui != template.ui
                    || std::mem::discriminant(&property.value) != std::mem::discriminant(&template.value)
                    || !property.value.components().iter().all(|n| n.is_finite())
                {
                    return Err(invalid());
                }
                let primitive = matches!(property.value, KV::Scalar(_) | KV::Vec2(_) | KV::Vec3(_) | KV::Color(_) | KV::Bool(_) | KV::Enum(_) | KV::Str(_));
                let reference = matches!(template.ui, ParamUi::Layer | ParamUi::Mask | ParamUi::Path | ParamUi::File { .. });
                if (!primitive || reference) && property.value != template.value {
                    return Err(bad("anim.applyPreset", "non-default resource references or complex values are not supported by effect start values"));
                }
                if let (ParamUi::Slider { min, max, .. }, KV::Scalar(value)) = (&template.ui, &property.value)
                    && (*value < *min || *value > *max)
                {
                    return Err(invalid());
                }
                if let (ParamUi::Popup { options }, KV::Enum(index)) = (&template.ui, &property.value)
                    && *index as usize >= options.len()
                {
                    return Err(invalid());
                }
            }
            _ => return Err(invalid()),
        }
    }
    Ok(())
}

pub(super) fn validate_document(doc: &Value) -> Result<()> {
    if doc[PRESET_TAG].as_u64() != Some(PRESET_VERSION)
        || doc["effectValuesOnly"] != true
        || !doc["name"].as_str().is_some_and(name_valid)
        || !doc["properties"].as_array().is_some_and(Vec::is_empty)
        || !doc["effects"].as_array().is_some_and(|effects| effects.len() == 1)
    {
        return Err(bad("anim.applyPreset", "not a compatible effect start-value preset"));
    }
    let group: PropGroup = serde_json::from_value(doc["effects"][0].clone()).map_err(|e| bad("anim.applyPreset", format!("invalid effect preset: {e}")))?;
    let GroupKind::Effect { effect } = &group.kind else {
        return Err(bad("anim.applyPreset", "not an effect"));
    };
    let spec = l8engine_effects::find(effect).ok_or_else(|| bad("anim.applyPreset", "effect is not available"))?;
    let mut next = 1;
    let expected = l8engine_effects::instantiate(spec, &mut Ids(&mut next), spec.name, [100.0, 100.0]);
    validate_group(&group, &expected)
}

pub(super) fn validate_application(s: &Session, p: &Value, doc: &Value) -> Result<()> {
    check_revision(s, p)?;
    if let Some(path) = str_p(p, "path") {
        validate_path(path)?;
    }
    validate_document(doc)?;
    let layers =
        p["layers"].as_array().filter(|layers| layers.len() == 1).ok_or_else(|| bad("anim.applyPreset", "select exactly one explicit target layer"))?;
    target(s, &json!({"comp":p["comp"],"layer":layers[0]}))?;
    Ok(())
}

fn save(s: &mut Session, p: &Value) -> Result<Value> {
    check_revision(s, p)?;
    let path = str_p(p, "path").ok_or_else(|| bad("anim.saveEffectValues", "missing path"))?;
    let name = validate_path(path)?;
    if !s.prefs.effect_value_presets.iter().any(|old| old == path) && s.prefs.effect_value_presets.len() >= MAX_EFFECT_VALUE_PRESETS {
        return Err(bad("anim.saveEffectValues", "the local effect preset library is full (100)"));
    }
    let (cid, _, layer) = target(s, p)?;
    let uid = p["effect"].as_u64().ok_or_else(|| bad("anim.saveEffectValues", "missing effect"))?;
    let mut effect = layer
        .effects()
        .and_then(|fx| fx.groups().find(|group| group.uid == uid))
        .cloned()
        .ok_or_else(|| bad("anim.saveEffectValues", "effect no longer exists"))?;
    let duration = s.project.comp(cid).ok_or_else(|| bad("anim.saveEffectValues", "composition no longer exists"))?.duration.seconds();
    let time = p["time"]
        .as_f64()
        .filter(|time| time.is_finite() && *time >= 0.0 && *time <= duration)
        .ok_or_else(|| bad("anim.saveEffectValues", "invalid source time"))?;
    let lt = layer.layer_time(l8engine_time::Tick::from_seconds_f64(time));
    effect.walk_mut(&mut |property| {
        property.value = property.value_at(lt);
        property.keys.clear();
        property.expr = None;
    });
    let doc = json!({PRESET_TAG:PRESET_VERSION,"name":name,"properties":[],"effects":[effect],"effectValuesOnly":true});
    validate_document(&doc)?;
    let bytes = serde_json::to_vec_pretty(&doc).map_err(|e| bad("anim.saveEffectValues", e.to_string()))?;
    if bytes.len() > MAX_EFFECT_PRESET_BYTES {
        return Err(bad("anim.saveEffectValues", "preset is larger than 2 MB"));
    }
    s.write_output(path, &bytes)?;
    s.prefs.effect_value_presets.retain(|old| old != path);
    s.prefs.effect_value_presets.insert(0, path.into());
    s.prefs_revision += 1;
    let registered = s.config.as_ref().is_some_and(|store| store.write(crate::settings::prefs::PREFS_FILE, &s.prefs.to_json()).is_ok());
    Ok(
        json!({"path":path,"name":name,"registered":registered,"warning":if registered { None } else { Some("Datei gespeichert. Die Bibliothek wurde nur für diese Sitzung aktualisiert.") }}),
    )
}

fn list(s: &mut Session, _: &Value) -> Result<Value> {
    let entries: Vec<Value> = s
        .prefs
        .effect_value_presets
        .iter()
        .map(|path| {
            let loaded = (|| -> Result<Value> {
                validate_path(path)?;
                let bytes = s.services.read_file(path).map_err(|e| bad("anim.effectPresets", e.to_string()))?;
                if bytes.len() > MAX_EFFECT_PRESET_BYTES {
                    return Err(bad("anim.effectPresets", "preset is larger than 2 MB"));
                }
                let doc: Value = serde_json::from_slice(&bytes).map_err(|e| bad("anim.effectPresets", e.to_string()))?;
                validate_document(&doc)?;
                Ok(doc)
            })();
            match loaded {
                Ok(doc) => json!({"path":path,"name":doc["name"]}),
                Err(error) => json!({"path":path,"name":Path::new(path).file_stem().map(|stem| stem.to_string_lossy()).unwrap_or_else(|| path.as_str().into()),"error":error.to_string()}),
            }
        })
        .collect();
    Ok(json!(entries))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!("anim.effectPresetContext", "Effect Preset Context", "{comp, layer, effect?} → revision, comp, layer, effect, name", context),
        query!("anim.effectPresets", "Saved Effect Start Values", "{} → saved local .ecpreset references and load errors", list),
        cmd!("anim.saveEffectValues", "Save Effect Start Values", [], None, "{comp,layer,effect,time,expectedRevision,path (.ecpreset)}", has_comp, save),
    ]
}

#[cfg(test)]
mod tests;
