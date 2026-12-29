//! One guarded Start–Peak–End pulse, using the ordinary key commands and frame grid.
use super::{CommandSpec, bad};
use crate::{Result, Session, cmd, query};
use l8engine_keyframe::{Keyframe, Value as KV};
use l8engine_project::{ItemId, LayerId, Property};
use l8engine_time::Tick;
use serde_json::{Value, json};
mod types;
use types::{Apply, Plan, Request, Row, Settings, Target};
const MAX_SECONDS: f64 = 86400.0;
const MAX_VALUE: f64 = 1_000_000.0;
const MAX_KEYS: usize = 128;
const MAX_SAFE_IPC_ID: u64 = 9_007_199_254_740_991;
const MAX_ORIGINAL_BYTES: usize = 256_000;
fn invalid(message: &str) -> crate::EngineError {
    bad("anim.applyPeakPattern", message)
}
fn numeric(v: &KV) -> bool {
    matches!(v, KV::Scalar(_) | KV::Vec2(_) | KV::Vec3(_)) && v.components().iter().all(|n| n.is_finite() && n.abs() <= MAX_VALUE)
}
fn requested_times(settings: &Settings) -> [f64; 3] {
    let start = settings.start_seconds;
    let duration = settings.duration_seconds;
    [start, start + duration * settings.peak_fraction, start + duration]
}
fn prepare(s: &Session, target: Target, settings: Settings) -> Result<Plan> {
    if s.tracking_cancelled() {
        return Err(crate::EngineError::Cancelled);
    }
    if [target.comp, target.layer, target.prop, s.revision].iter().any(|id| *id > MAX_SAFE_IPC_ID) {
        return Err(invalid("IDs/Revision außerhalb des sicheren IPC-Bereichs."));
    }
    if s.state.active_comp != Some(ItemId(target.comp)) || s.state.selected_layers.as_slice() != [LayerId(target.layer)] || s.state.text_edit.is_some() {
        return Err(invalid("Genau die aktive Zielebene ausdrücklich wählen; Textbearbeitung beenden."));
    }
    let comp = s.project.comp(ItemId(target.comp)).ok_or_else(|| invalid("Komposition fehlt."))?;
    let layer = comp.layer(LayerId(target.layer)).ok_or_else(|| invalid("Ebene fehlt."))?;
    let property = layer.props.find(target.prop).ok_or_else(|| invalid("Property fehlt."))?;
    let path = super::query::property_path(&layer.props, target.prop).ok_or_else(|| invalid("Propertypfad fehlt."))?;
    let mut count = 0;
    layer.props.walk("", &mut |_, p| {
        if p.uid == target.prop {
            count += 1;
        }
    });
    if count != 1 || comp.layers.iter().filter(|l| l.id == layer.id).count() != 1 {
        return Err(invalid("Mehrdeutige Zielidentität."));
    }
    let (unit, compatible) = match path.as_str() {
        "transform/position" => ("px", matches!(property.value, KV::Vec2(_) | KV::Vec3(_)) && layer.props.prop("transform/positionX").is_none()),
        "transform/scale" => ("Prozentpunkte", matches!(property.value, KV::Vec2(_) | KV::Vec3(_))),
        "transform/rotation" => ("Grad", matches!(property.value, KV::Scalar(_))),
        "transform/opacity" => ("Prozentpunkte", matches!(property.value, KV::Scalar(_))),
        _ => ("", false),
    };
    if !compatible || property.expr.is_some() || property.static_only || property.hold_only || !numeric(&property.value) || layer.switches.locked {
        return Err(invalid("Diese Eigenschaft unterstützt keinen Puls. Wähle einen entsperrten Transformwert mit verbundenen Achsen und ohne Expression."));
    }
    if !layer.stretch.is_finite()
        || !(0.01..=10000.0).contains(&layer.stretch)
        || layer.start_time.seconds().abs() > MAX_SECONDS
        || property.keys.len() > MAX_KEYS
    {
        return Err(invalid("Positiver Stretch 0,01–10000%, Tageszeitbereich und höchstens 128 bestehende Keyframes erforderlich."));
    }
    let original = serde_json::to_string(property).map_err(|_| invalid("Originaldaten ungültig."))?;
    if original.len() > MAX_ORIGINAL_BYTES || serde_json::from_str::<Property>(&original).ok().as_ref() != Some(property) {
        return Err(invalid("Originaldaten nicht verlustfrei serialisierbar oder zu groß."));
    }
    for (i, k) in property.keys.iter().enumerate() {
        if k.muted
            || !numeric(&k.value)
            || std::mem::discriminant(&k.value) != std::mem::discriminant(&property.value)
            || k.time.seconds().abs() > MAX_SECONDS
            || (i > 0 && property.keys[i - 1].time >= k.time)
        {
            return Err(invalid("Bestehende Keyframes müssen endliche, geordnete, ungemutete Werte gleichen Typs sein."));
        }
    }
    let p = &settings;
    if !p.start_seconds.is_finite()
        || !(0.0..=MAX_SECONDS).contains(&p.start_seconds)
        || !p.duration_seconds.is_finite()
        || !(0.0..=MAX_SECONDS).contains(&p.duration_seconds)
        || p.duration_seconds == 0.0
        || !p.peak_fraction.is_finite()
        || p.peak_fraction <= 0.0
        || p.peak_fraction >= 1.0
        || p.start_seconds + p.duration_seconds > MAX_SECONDS
    {
        return Err(invalid("Start ≥0, positive Dauer bis 86400 s und Peak strikt zwischen 0 und 100 % erforderlich."));
    }
    let mut ticks = Vec::new();
    for time in requested_times(p) {
        let t = super::prop::key_time(layer, comp.frame_rate, &json!({"time":time}), "time", super::prop::KeyTimeBase::Comp, "anim.peakPlan", true)?
            .ok_or_else(|| invalid("Zeit fehlt."))?;
        let snapped = comp.frame_rate.snap_nearest(Tick::from_seconds_f64(time));
        let in_range = |ct: Tick| ct >= Tick::ZERO && ct < comp.duration && ct >= layer.in_point && ct < layer.out_point && ct.seconds() <= MAX_SECONDS;
        if !in_range(snapped) || !in_range(layer.comp_time(t)) || t.seconds().abs() > MAX_SECONDS {
            return Err(invalid("Alle gerundeten Keyframes müssen innerhalb von Komposition und Ebenen-In/Out liegen (Ende exklusiv)."));
        }
        ticks.push(t);
    }
    if ticks.windows(2).any(|w| w[0] >= w[1]) {
        return Err(invalid("Nach Frame-Rundung sind drei verschiedene Keyframe-Zeiten erforderlich."));
    }
    let base = property.value_at(ticks[0]);
    if !numeric(&base) || p.delta.len() != base.components().len() || p.delta.iter().any(|n| !n.is_finite() || n.abs() > MAX_VALUE) {
        return Err(invalid("Ausschlag muss je gespeicherter Komponente endlich sein (maximal ±1000000)."));
    }
    let visible = if layer.switches.three_d { base.components().len() } else { property.shown_dims.max(1) as usize };
    if p.delta.iter().skip(visible).any(|n| *n != 0.0) {
        return Err(invalid("Verdeckte Komponenten müssen Ausschlag 0 behalten."));
    }
    let peak = base.with_components(&base.components().iter().zip(&p.delta).map(|(b, d)| b + d).collect::<Vec<_>>());
    if !numeric(&peak) || (path == "transform/opacity" && [base.as_f64(), peak.as_f64()].iter().any(|v| !(0.0..=100.0).contains(v))) {
        return Err(invalid("Ergebnis außerhalb des Wertebereichs; Deckkraft nur 0–100 %."));
    }
    let mut keys = Vec::new();
    let mut rows = Vec::new();
    for (index, t) in ticks.iter().enumerate() {
        let value = if index == 1 { peak.clone() } else { base.clone() };
        let mut key = Keyframe::new(*t, value.clone());
        if property.spatial && s.prefs.general.default_spatial_linear {
            key.spatial_auto = false;
        }
        rows.push(Row { comp_seconds: layer.comp_time(*t).seconds(), layer_seconds: t.seconds(), layer_tick: t.0.to_string(), value: value.components() });
        keys.push(key);
    }
    let inside: Vec<_> = property.keys.iter().filter(|k| k.time >= ticks[0] && k.time <= ticks[2]).collect();
    let same = inside.iter().copied().eq(&keys);
    let flat = peak == base;
    if !flat && !inside.is_empty() && !same {
        return Err(invalid("Im Pulsbereich liegen bereits Keyframes. Wähle einen freien Bereich."));
    }

    // Keep IDs, ticks and the original property lossless across the JavaScript round trip.
    let source_json = serde_json::to_string(&json!({
        "propertyJson": original,
        "projectEpoch": s.script_ui.project_epoch,
        "selection": (&s.state.selected_layers, &s.state.selected_props, &s.state.selected_keys),
        "cursorTick": s.time().0,
        "startTick": layer.start_time.0,
        "inTick": layer.in_point.0,
        "outTick": layer.out_point.0,
        "stretch": layer.stretch,
        "threeD": layer.switches.three_d,
        "frameRate": comp.frame_rate,
        "durationTick": comp.duration.0,
        "spatialLinear": s.prefs.general.default_spatial_linear,
    }))
    .map_err(|_| invalid("Quelldaten ungültig."))?;
    let comp_name = s.project.item(ItemId(target.comp)).map_or("", |i| i.name.as_str());
    Ok(Plan {
        target,
        settings,
        revision: s.revision,
        source_json,
        path,
        name: format!("{comp_name} / {} / {}", layer.name, property.name),
        unit: unit.into(),
        base: base.components(),
        rows,
        keys_json: serde_json::to_string(&keys).map_err(|_| invalid("Keyframes ungültig."))?,
        changed: !flat && !same,
    })
}
fn preview(s: &mut Session, p: &Value) -> Result<Value> {
    let r: Request = serde_json::from_value(p.clone()).map_err(|_| invalid("Explizites Ziel und vollständige Einstellungen erforderlich."))?;
    serde_json::to_value(prepare(s, r.target, r.settings)?).map_err(|_| invalid("Plan ungültig."))
}
fn apply(s: &mut Session, p: &Value) -> Result<Value> {
    let r: Apply = serde_json::from_value(p.clone()).map_err(|_| invalid("Vollständigen bestätigten Plan angeben."))?;
    let plan = prepare(s, r.target, r.settings)?;
    if !r.confirm_pattern || plan != r.expected_plan {
        return Err(invalid("Plan veraltet oder nicht bestätigt. Erneut prüfen."));
    }
    if !plan.changed {
        return Ok(json!({"changed":false}));
    }
    let t = &plan.target;
    let steps: Vec<_> = plan
        .rows
        .iter()
        .zip(requested_times(&plan.settings))
        .map(|(row, time)| {
            let value = match row.value.as_slice() {
                [scalar] => json!(scalar),
                vector => json!(vector),
            };
            json!({
                "command": "prop.addKey",
                "params": {
                    "comp": t.comp, "layer": t.layer, "prop": t.prop,
                    "timeBase": "comp", "time": time, "value": value,
                }
            })
        })
        .collect();
    s.execute_checked("engine.batch", json!({"label":"Start Peak End Pattern","atomic":true,"steps":steps}))?;
    Ok(json!({"changed":true}))
}
pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!(
            "anim.peakPlan",
            "Preview Start Peak End",
            "{target:{comp,layer,prop},settings:{startSeconds,durationSeconds,peakFraction,delta}} → full read-only pulse plan",
            preview
        ),
        cmd!("anim.applyPeakPattern", "Apply Start Peak End", [], None, "{target,settings,expectedPlan,confirmPattern}", super::always, apply),
    ]
}
#[cfg(test)]
mod tests;
