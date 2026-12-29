//! Strict value-only mode of prop.get/prop.set. Never copies or creates keyframes.
use super::prop::{KeyTimeBase, key_time, prop_ref};
use super::{bad, layer_mut};
use crate::{Result, Session};
use l8engine_keyframe::Value as KV;
use l8engine_project::{ItemId, Layer, LayerId, Property, Uid};
use l8engine_time::Tick;
use serde_json::{Value, json};

fn address(s: &Session, p: &Value) -> Result<(ItemId, LayerId, Uid)> {
    for field in ["comp", "layer", "prop"] {
        if p[field].as_u64().is_none() {
            return Err(bad("prop.get", format!("explicit {field} is required for vector values")));
        }
    }
    if p["timeBase"] != "comp" || p.get("time").is_none() {
        return Err(bad("prop.get", "vector value time must use explicit composition seconds"));
    }
    prop_ref(s, p, "prop.get")
}

pub(super) fn read(s: &Session, p: &Value) -> Result<Value> {
    let (cid, lid, uid) = address(s, p)?;
    let comp = s.project.comp(cid).ok_or_else(|| bad("prop.get", "composition no longer exists"))?;
    let layer = comp.layer(lid).ok_or_else(|| bad("prop.get", "layer no longer exists"))?;
    let property = layer.props.find(uid).ok_or_else(|| bad("prop.get", "property no longer exists"))?;
    if layer.transform().is_some_and(|tr| tr.get("position").is_some_and(|pr| pr.uid == uid) && tr.get("positionX").is_some()) {
        return Err(bad("prop.get", "separated Position dimensions are not supported by vector value copy"));
    }
    if !matches!(property.value, KV::Vec2(_) | KV::Vec3(_)) {
        return Err(bad("prop.get", "select an XY or XYZ property of the same type"));
    }
    let lt = key_time(layer, comp.frame_rate, p, "time", KeyTimeBase::Comp, "prop.get", false)?.ok_or_else(|| bad("prop.get", "missing time"))?;
    let ct = Tick::from_seconds_f64(p["time"].as_f64().ok_or_else(|| bad("prop.get", "invalid time"))?);
    let key = target_key(layer, property, ct)?.map(|index| &property.keys[index]);
    let value = property.value_at(lt);
    if !value.components().iter().all(|value| value.is_finite()) {
        return Err(bad("prop.get", "vector values must be finite"));
    }
    let path = super::query::property_path(&layer.props, uid).ok_or_else(|| bad("prop.get", "property path no longer exists"))?;
    Ok(json!({"revision":s.revision,"comp":cid.0,"layer":lid.0,"uid":uid,"path":path,"name":property.name,
        "type":value.kind_name(),"time":ct.seconds(),"value":value.to_json(),"animated":!property.keys.is_empty(),
        "keyTime":key.map(|key| key.time.seconds()),"keyMuted":key.is_some_and(|key| key.muted),"hasExpression":property.expr.is_some()}))
}

pub(super) fn paste(s: &mut Session, p: &Value) -> Result<Value> {
    if p["expectedRevision"].as_u64() != Some(s.revision) {
        return Err(bad("prop.set", "Das Ziel ist veraltet. Bitte erneut einsetzen."));
    }
    if ["selected", "offset", "proportional", "dims", "follow", "merge"].iter().any(|key| p.get(key).is_some()) {
        return Err(bad("prop.set", "value-only copy requires one explicit target without edit modifiers"));
    }
    let before = read(s, p)?;
    let (cid, lid, uid) = address(s, p)?;
    let values = p["value"]
        .as_array()
        .filter(|values| values.len() == before["value"].as_array().map_or(0, Vec::len))
        .and_then(|values| values.iter().map(|value| value.as_f64().filter(|value| value.is_finite())).collect::<Option<Vec<_>>>())
        .ok_or_else(|| bad("prop.set", "XY/XYZ-Typ und Anzahl endlicher Komponenten müssen übereinstimmen."))?;
    let value = match values.as_slice() {
        [x, y] => KV::Vec2([*x, *y]),
        [x, y, z] => KV::Vec3([*x, *y, *z]),
        _ => return Err(bad("prop.set", "expected XY or XYZ")),
    };
    if before["animated"] == true && before["keyTime"].is_null() {
        return Err(bad("prop.set", "Zum Einsetzen einen vorhandenen Keyframe am Abspielkopf wählen."));
    }
    let ct = Tick::from_seconds_f64(p["time"].as_f64().ok_or_else(|| bad("prop.set", "invalid time"))?);
    s.edit("Paste Vector Values", None, |project, _| {
        let layer = layer_mut(project, cid, lid)?;
        if layer.switches.locked {
            return Err(bad("prop.set", "Die Zielebene ist gesperrt."));
        }
        let property = layer.props.find(uid).ok_or_else(|| bad("prop.set", "property no longer exists"))?;
        let key = target_key(layer, property, ct)?;
        let property = layer.props.find_mut(uid).ok_or_else(|| bad("prop.set", "property no longer exists"))?;
        if let Some(index) = key {
            // Only the value changes: even muted/roving/label/easing/tangent flags stay exact.
            property.keys[index].value = value.clone();
        } else {
            property.value = value.clone();
        }
        Ok(())
    })?;
    Ok(json!({"value":value.to_json(),"time":before["time"],"keyTime":before["keyTime"],"animated":before["animated"]}))
}

fn target_key(layer: &Layer, property: &Property, ct: Tick) -> Result<Option<usize>> {
    // One tick covers only the composition-time float round-trip, never a frame-sized snap.
    let mut keys = property.keys.iter().enumerate().filter(|(_, key)| layer.comp_time(key.time).0.abs_diff(ct.0) <= 1);
    let key = keys.next().map(|(index, _)| index);
    if keys.next().is_some() {
        return Err(bad("prop.get", "ambiguous target keys at composition time"));
    }
    Ok(key)
}

#[cfg(test)]
mod tests;
