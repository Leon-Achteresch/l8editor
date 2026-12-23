//! Conservative setup of a cycle expression over one explicitly selected existing key range.
use super::{CommandSpec, bad};
use crate::{Result, Session, cmd, query};
use l8engine_keyframe::Value as KV;
use l8engine_project::{Expression, ItemId, LayerId, Property};
use l8engine_time::Tick;
use serde_json::{Value, json};
use std::sync::atomic::Ordering;

mod expression;
mod types;
use types::{Apply, Config, Key, Plan, Preview, Sample, Settings, Source, Target};

const MAX_KEYS: usize = 128;
fn invalid(message: impl Into<String>) -> crate::EngineError {
    bad("keys.setupLoop", message)
}
fn numeric(value: &KV) -> bool {
    matches!(value, KV::Scalar(_) | KV::Vec2(_) | KV::Vec3(_)) && value.components().iter().all(|n| n.is_finite())
}

fn source(s: &Session, target: Target) -> Result<Source> {
    if s.tracking_cancelled() {
        return Err(crate::EngineError::Cancelled);
    }
    if [target.comp, target.layer, target.prop].iter().any(|id| *id > 9_007_199_254_740_991) {
        return Err(invalid("IDs außerhalb des sicheren Expression-/IPC-Bereichs."));
    }
    if s.state.active_comp != Some(ItemId(target.comp))
        || s.state.selected_layers.as_slice() != [LayerId(target.layer)]
        || s.state.selected_props.as_slice() != [(LayerId(target.layer), target.prop)]
        || s.state.text_edit.is_some()
    {
        return Err(invalid("Eine aktive Ebene/Property und deren Keyframe-Bereich ausdrücklich auswählen; Textbearbeitung beenden."));
    }
    let comp = s.project.comp(ItemId(target.comp)).ok_or_else(|| invalid("Komposition fehlt."))?;
    let layer = comp.layer(LayerId(target.layer)).ok_or_else(|| invalid("Ebene fehlt."))?;
    if comp.layers.iter().filter(|layer| layer.id.0 == target.layer).count() != 1 {
        return Err(invalid("Mehrdeutige Ebenen-ID."));
    }
    if layer.switches.locked || !layer.stretch.is_finite() || !(0.01..=10000.0).contains(&layer.stretch) {
        return Err(invalid("Entsperrte Ebene mit positivem Stretch von0,01 bis10000% erforderlich. Rückwärts-Stretch bleibt offen."));
    }
    expression::tick(&layer.start_time.0.to_string())?;
    let property = layer.props.find(target.prop).ok_or_else(|| invalid("Property fehlt."))?;
    let path = super::query::property_path(&layer.props, target.prop).ok_or_else(|| invalid("Propertypfad fehlt."))?;
    let mut identities = 0;
    layer.props.walk("", &mut |_, p| {
        if p.uid == target.prop {
            identities += 1;
        }
    });
    if identities != 1 {
        return Err(invalid("Mehrdeutige Property-ID."));
    }
    let compatible = match path.as_str() {
        "transform/opacity" | "transform/rotation" => matches!(property.value, KV::Scalar(_)),
        _ => matches!(property.value, KV::Vec2(_) | KV::Vec3(_)),
    };
    if !["transform/opacity", "transform/rotation", "transform/position", "transform/scale"].contains(&path.as_str())
        || !compatible
        || property.static_only
        || property.hold_only
        || !numeric(&property.value)
        || (path == "transform/position" && layer.props.prop("transform/positionX").is_some())
    {
        return Err(invalid("Nur numerische Position/Skalierung/Drehung/Deckkraft ohne getrennte Positionsachsen. Time Remap und andere Typen bleiben offen."));
    }
    if property.keys.len() < 2 || property.keys.len() > MAX_KEYS {
        return Err(invalid("2–128 bestehende Keyframes auf der Property erforderlich."));
    }
    let mut previous = None;
    for key in &property.keys {
        if key.muted
            || !numeric(&key.value)
            || std::mem::discriminant(&key.value) != std::mem::discriminant(&property.value)
            || previous.is_some_and(|time| key.time <= time)
        {
            return Err(invalid("Nur strikt geordnete ungemutete numerische Keyframes gleichen Typs. Keine Reparatur oder Resampling."));
        }
        expression::tick(&key.time.0.to_string())?;
        expression::tick(&layer.comp_time(key.time).0.to_string())?;
        if layer.layer_time(Tick::from_seconds_f64(layer.comp_time(key.time).seconds())) != key.time {
            return Err(invalid("Keyframe-Zeit kann in dieser Stretch-/Sekundenbasis nicht exakt zurückgelesen werden."));
        }
        previous = Some(key.time);
    }
    let property_json = serde_json::to_string(property).map_err(|_| invalid("Originaldaten nicht serialisierbar."))?;
    if property_json.len() > 256_000 || serde_json::from_str::<Property>(&property_json).ok().as_ref() != Some(property) {
        return Err(invalid("Originaldaten zu groß oder enthalten ungültige numerische Metadaten."));
    }
    if s.state.selected_keys.len() < 2
        || s.state.selected_keys.len() > MAX_KEYS
        || s.state.selected_keys.iter().any(|key| key.layer.0 != target.layer || key.prop != target.prop)
    {
        return Err(invalid("Mindestens 2 Keyframes genau dieser Property auswählen; keine gemischte Auswahl."));
    }
    let mut chosen: Vec<_> = s.state.selected_keys.iter().map(|key| key.time).collect();
    chosen.sort();
    if chosen.windows(2).any(|pair| pair[0] == pair[1]) || chosen.iter().any(|time| !property.keys.iter().any(|key| key.time == *time)) {
        return Err(invalid("Doppelte oder stale Keyidentität."));
    }
    let first = *chosen.first().ok_or_else(|| invalid("Keyframe-Bereich fehlt."))?;
    let last = *chosen.last().ok_or_else(|| invalid("Keyframe-Bereich fehlt."))?;
    if property.keys.iter().filter(|key| key.time >= first && key.time <= last).count() != chosen.len() {
        return Err(invalid("Zusammenhängenden Keyframe-Bereich vollständig auswählen."));
    }
    let start = layer.comp_time(first);
    let end = layer.comp_time(last);
    if (end - start).seconds() < expression::MIN_PERIOD || (end - start).seconds() > expression::MAX_SECONDS {
        return Err(invalid("Keyframe-Bereich von 0,001 bis 86400 Kompositionssekunden wählen."));
    }
    let owned = expression::owned(&property.expr)?;
    if owned.as_ref().is_some_and(|c| {
        c.first_layer_tick != first.0.to_string()
            || c.last_layer_tick != last.0.to_string()
            || c.start_comp_tick != start.0.to_string()
            || c.end_comp_tick != end.0.to_string()
    }) {
        return Err(invalid("Bestehender Helper gehört zu anderen Keyframe-/Zeitgrenzen. Expression zuerst separat entfernen."));
    }
    let previous_settings = owned
        .as_ref()
        .map(|c| -> Result<Settings> {
            Ok(Settings { period_seconds: expression::tick(&c.period_tick)?.seconds(), offset_seconds: expression::tick(&c.offset_tick)?.seconds() })
        })
        .transpose()?;
    let keys = property
        .keys
        .iter()
        .map(|key| {
            Ok(Key {
                layer_tick: key.time.0.to_string(),
                comp_tick: layer.comp_time(key.time).0.to_string(),
                layer_seconds: key.time.seconds(),
                comp_seconds: layer.comp_time(key.time).seconds(),
                selected: chosen.contains(&key.time),
                value_json: serde_json::to_string(&key.value).map_err(|_| invalid("Keywert ungültig."))?,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    Ok(Source {
        revision: s.revision,
        path,
        comp_name: s.project.item(ItemId(target.comp)).ok_or_else(|| invalid("Komposition fehlt."))?.name.clone(),
        layer_name: layer.name.clone(),
        property_name: property.name.clone(),
        property_json,
        expression_before: property.expr.as_ref().map(|e| e.text.clone()),
        previous_settings,
        start_tick: layer.start_time.0.to_string(),
        stretch: layer.stretch,
        three_d: layer.switches.three_d,
        selection: chosen.iter().map(|time| time.0.to_string()).collect(),
        keys,
        range_start: start.seconds(),
        range_end: end.seconds(),
        range_duration: (end - start).seconds(),
        target,
    })
}

fn inspect(s: &mut Session, p: &Value) -> Result<Value> {
    let target: Target = serde_json::from_value(p.clone()).map_err(|_| invalid("Comp-/Layer-/Property-IDs ausdrücklich angeben."))?;
    serde_json::to_value(source(s, target)?).map_err(|_| invalid("Quellübersicht nicht serialisierbar."))
}

fn prepare(s: &Session, target: Target, period: f64, offset: f64) -> Result<Plan> {
    let source = source(s, target)?;
    let period = expression::seconds(period, true)?;
    let offset = expression::seconds(offset, false)?;
    let first = source.selection.first().ok_or_else(|| invalid("Keyauswahl fehlt."))?.clone();
    let last = source.selection.last().ok_or_else(|| invalid("Keyauswahl fehlt."))?.clone();
    let start_comp_tick = source.keys.iter().find(|k| k.layer_tick == first).ok_or_else(|| invalid("Erster Keyframe fehlt."))?.comp_tick.clone();
    let end_comp_tick = source.keys.iter().find(|k| k.layer_tick == last).ok_or_else(|| invalid("Letzter Keyframe fehlt."))?.comp_tick.clone();
    let config = Config {
        first_layer_tick: first,
        last_layer_tick: last,
        start_comp_tick,
        end_comp_tick,
        period_tick: period.0.to_string(),
        offset_tick: offset.0.to_string(),
    };
    let expression = expression::generate(&config)?;
    if let Some(check) = s.expr_check {
        check(&expression).map_err(|why| invalid(format!("Loop-Expression abgewiesen: {why}")))?;
    }
    let settings = Settings { period_seconds: period.seconds(), offset_seconds: offset.seconds() };
    let layer = s.project.comp(ItemId(source.target.comp)).and_then(|c| c.layer(LayerId(source.target.layer))).ok_or_else(|| invalid("Ebene fehlt."))?;
    let property = layer.props.find(source.target.prop).ok_or_else(|| invalid("Property fehlt."))?;
    let host = s.expr.as_deref().ok_or_else(|| invalid("Expressionruntime nicht verbunden; Loopvorschau und Apply sind gesperrt."))?;
    let comp = s.project.comp(ItemId(source.target.comp)).ok_or_else(|| invalid("Komposition fehlt."))?;
    let mut candidate = property.clone();
    candidate.expr = Some(Expression { text: expression.clone(), enabled: true });
    let anchor = source.range_start + settings.offset_seconds;
    let samples = [
        anchor - settings.period_seconds * 0.25,
        anchor,
        anchor + settings.period_seconds * 0.25,
        anchor + settings.period_seconds * 0.5,
        anchor + settings.period_seconds,
        anchor + settings.period_seconds * 1.25,
    ]
    .into_iter()
    .map(|time| {
        let time_tick = Tick::from_seconds_f64(time);
        let time = time_tick.seconds();
        let phase = ((time - source.range_start - settings.offset_seconds) % settings.period_seconds + settings.period_seconds) % settings.period_seconds;
        let sample = source.range_start + phase / settings.period_seconds * (source.range_end - source.range_start);
        let mut ctx = l8engine_render::EvalCtx::new(&s.project, ItemId(source.target.comp), comp, time_tick);
        ctx.expr = Some(host);
        let current = property.value_at(layer.layer_time(time_tick));
        let value = host.eval(&ctx, layer, &candidate, &current).map_err(|why| invalid(format!("Loopauswertung fehlgeschlagen: {why}")))?;
        if !numeric(&value) || std::mem::discriminant(&value) != std::mem::discriminant(&property.value) {
            return Err(invalid("Loopruntime liefert keinen passenden endlichen numerischen Wert."));
        }
        Ok(Sample {
            comp_seconds: time,
            source_comp_seconds: sample,
            value_json: serde_json::to_string(&value).map_err(|_| invalid("Vorschauwert ungültig."))?,
        })
    })
    .collect::<Result<Vec<_>>>()?;
    Ok(Plan { changed: source.expression_before.as_deref() != Some(expression.as_str()), source, settings, config, expression, samples })
}
fn preview(s: &mut Session, p: &Value) -> Result<Value> {
    let request: Preview = serde_json::from_value(p.clone()).map_err(|_| invalid("Quellübersicht, Periode und Versatz erforderlich."))?;
    let plan = prepare(s, request.target, request.period_seconds, request.offset_seconds)?;
    if plan.source != request.expected_source {
        return Err(invalid("Keyframe-Bereich/Originaldaten/Auswahl sind veraltet. Neu öffnen und prüfen."));
    }
    serde_json::to_value(plan).map_err(|_| invalid("Loopplan nicht serialisierbar."))
}
fn apply(s: &mut Session, p: &Value) -> Result<Value> {
    let request: Apply = serde_json::from_value(p.clone()).map_err(|_| invalid("Vollständiger bestätigter Loopplan erforderlich."))?;
    if !request.confirm_loop {
        return Err(invalid("Loop-Expression ausdrücklich bestätigen."));
    }
    let plan = prepare(s, request.target, request.period_seconds, request.offset_seconds)?;
    if plan != request.expected_plan {
        return Err(invalid("Loopplan/Keyauswahl veraltet. Neu öffnen und prüfen."));
    }
    let target = &plan.source.target;
    let flag = s.tracking_abort.clone();
    s.edit("Set Up Key Range Cycle", None, |project, _| {
        if flag.as_ref().is_some_and(|f| f.load(Ordering::Relaxed)) {
            return Err(crate::EngineError::Cancelled);
        }
        let p = super::layer_mut(project, ItemId(target.comp), LayerId(target.layer))?.props.find_mut(target.prop).ok_or_else(|| invalid("Property fehlt."))?;
        p.expr = Some(Expression { text: plan.expression.clone(), enabled: true });
        if flag.as_ref().is_some_and(|f| f.load(Ordering::Relaxed)) {
            return Err(crate::EngineError::Cancelled);
        }
        Ok(())
    })?;
    Ok(json!({"changed":plan.changed,"comp":target.comp,"layer":target.layer,"prop":target.prop}))
}
fn enabled(_: &Session) -> std::result::Result<(), String> {
    Ok(())
}
pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!(
            "keys.loopSource",
            "Read Selected Loop Range",
            "{comp,layer,prop} → complete selected numeric transform key range, original property JSON and revision",
            inspect
        ),
        query!(
            "keys.loopPlan",
            "Preview Key Range Cycle",
            "{target: {comp,layer,prop},periodSeconds,offsetSeconds,expectedSource} → full cycle expression and source-time/value samples; read-only",
            preview
        ),
        cmd!(
            "keys.setupLoop",
            "Set Up Key Range Cycle",
            [],
            None,
            "{target: {comp,layer,prop},periodSeconds,offsetSeconds,expectedPlan,confirmLoop}",
            enabled,
            apply
        ),
    ]
}

#[cfg(test)]
mod tests;
