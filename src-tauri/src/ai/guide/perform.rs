use super::check::preset_properties;
use super::{Amount, Direction, Goal, LayerKind, Preset, Property};
use crate::ai::answer_undo::reply;
use crate::l8engine::Engine;
use l8engine_automation::Backend;
use serde_json::{Value, json};

const STEP_LABEL: &str = "Geführter Schritt";
const PRESET_SECONDS: f64 = 0.6;
const PRESET_DISTANCE: f64 = 48.0;
const PRESET_SCALE: f64 = 0.8;
const NO_LAYER: &str = "Dafür fehlt die Ebene.";
const OTHER_COMP: &str = "Inzwischen ist eine andere Komposition offen.";
const ANIMATED: &str = "Diese Ebene hat hier schon eine Animation, die erhalten bleibt.";
const ONLY_USER: &str = "Diesen Schritt kannst nur du ausführen.";

pub fn perform(backend: &mut Backend, goal: &Goal, layer: Option<u64>) -> Result<(), String> {
    if layer.is_some() && (edits_layer(goal) || *goal == Goal::Select) && !has_layer(backend, layer) {
        return Err(NO_LAYER.into());
    }
    let mut steps = steps(backend, goal, layer)?;
    if steps.is_empty() {
        return Ok(());
    }
    if let Some(layer) = layer.filter(|_| edits_layer(goal)) {
        if is_locked(backend, layer) {
            steps.insert(0, json!({"command": "layer.setSwitch", "params": {"layers": [layer], "switch": "lock", "value": false}}));
        }
        steps.insert(0, json!({"command": "layer.select", "params": {"layers": [layer]}}));
    }
    backend.exec("engine.batch", json!({"label": STEP_LABEL, "steps": steps})).map(|_| ()).map_err(|error| error.to_string())
}

fn steps(backend: &mut Backend, goal: &Goal, layer: Option<u64>) -> Result<Vec<Value>, String> {
    let step = |command: &str, params: Value| json!({"command": command, "params": params});
    let target = layer.ok_or(NO_LAYER);
    Ok(match goal {
        Goal::Comp { width, height, duration } => vec![comp_step(backend, *width, *height, *duration)?],
        Goal::AddLayer { layer } => vec![match layer {
            LayerKind::Text => step("layer.newText", json!({"text": "Text"})),
            LayerKind::Solid => step("layer.newSolid", json!({"color": "#7065ee"})),
            LayerKind::Shape => step("layer.newShape", json!({})),
            LayerKind::Media => return Err(ONLY_USER.into()),
        }],
        Goal::Select => vec![step("layer.select", json!({"layers": [target?]}))],
        Goal::Time { at } => vec![step("time.set", json!({"time": at}))],
        Goal::Value { property, value } => {
            let (layer, now) = (target?, now(backend)?);
            let value = merged(backend, layer, *property, value)?;
            vec![step("prop.set", json!({"layer": layer, "path": property.path(), "value": raw(&value), "time": now, "timeBase": "comp"}))]
        }
        Goal::Keyframe { property, at, value } => {
            let layer = target?;
            let value = merged(backend, layer, *property, value)?;
            vec![key(layer, *property, *at, &value)]
        }
        Goal::Preset { preset, direction } => preset_steps(backend, target?, *preset, *direction)?,
        Goal::Text { text } => vec![step("layer.setText", json!({"layer": target?, "text": text.as_deref().unwrap_or("Mein Titel")}))],
        Goal::Effect { effect } => vec![step("effect.apply", json!({"layers": [target?], "effect": effect}))],
        Goal::Timing { start, end } => {
            let mut params = json!({"layers": [target?]});
            for (name, at) in [("in", start), ("out", end)] {
                if let Some(at) = at {
                    params[name] = json!(at);
                }
            }
            vec![step("layer.timing", params)]
        }
        Goal::Play | Goal::Open { .. } => Vec::new(),
        Goal::Export => return Err(ONLY_USER.into()),
    })
}

fn comp_step(backend: &mut Backend, width: Option<f64>, height: Option<f64>, duration: Option<f64>) -> Result<Value, String> {
    let open = backend.session().is_some_and(|session| session.active_comp_id().is_some());
    let mut params = if open { json!({}) } else { json!({"name": "Hauptkomposition", "width": 1920, "height": 1080, "frameRate": 30, "duration": 5}) };
    for (name, value) in [("width", width), ("height", height)] {
        if let Some(value) = value {
            params[name] = json!(value.round() as u64);
        }
    }
    if let Some(duration) = duration {
        params["duration"] = json!(duration);
    }
    Ok(json!({"command": if open { "comp.settings" } else { "comp.new" }, "params": params}))
}

fn has_layer(backend: &mut Backend, layer: Option<u64>) -> bool {
    backend
        .session()
        .and_then(|session| session.active_comp())
        .is_some_and(|comp| comp.layers.iter().any(|known| Some(known.id.0) == layer))
}

fn edits_layer(goal: &Goal) -> bool {
    matches!(goal, Goal::Value { .. } | Goal::Keyframe { .. } | Goal::Preset { .. } | Goal::Text { .. } | Goal::Effect { .. } | Goal::Timing { .. })
}

fn is_locked(backend: &mut Backend, layer: u64) -> bool {
    backend
        .session()
        .and_then(|session| session.active_comp())
        .is_some_and(|comp| comp.layers.iter().any(|candidate| candidate.id.0 == layer && candidate.switches.locked))
}

fn now(backend: &mut Backend) -> Result<f64, String> {
    Ok(backend.session().ok_or("Keine lokale Engine-Sitzung")?.time().seconds())
}

fn current(backend: &mut Backend, layer: u64, property: Property) -> Result<Vec<f64>, String> {
    let found = backend.exec("prop.get", json!({"layer": layer, "path": property.path()})).map_err(|error| error.to_string())?;
    let value = found.get("value").cloned().unwrap_or(found);
    match value {
        Value::Array(parts) => Ok(parts.iter().filter_map(Value::as_f64).collect()),
        value => Ok(value.as_f64().into_iter().collect()),
    }
}

fn merged(backend: &mut Backend, layer: u64, property: Property, value: &Amount) -> Result<Vec<f64>, String> {
    let mut parts = current(backend, layer, property)?;
    for (part, wanted) in parts.iter_mut().zip(value.parts()) {
        *part = *wanted;
    }
    Ok(parts)
}

fn raw(value: &[f64]) -> Value {
    if let [single] = value { json!(single) } else { json!(value) }
}

fn key(layer: u64, property: Property, at: f64, value: &[f64]) -> Value {
    json!({"command": "prop.addKey", "params": {"layer": layer, "path": property.path(), "time": at, "timeBase": "comp", "value": raw(value)}})
}

fn preset_steps(backend: &mut Backend, layer: u64, preset: Preset, direction: Direction) -> Result<Vec<Value>, String> {
    for property in preset_properties(preset) {
        let found = backend.exec("prop.get", json!({"layer": layer, "path": property.path()})).map_err(|error| error.to_string())?;
        if found["animated"] == true || found.get("expression").is_some_and(|expression| !expression.is_null()) {
            return Err(ANIMATED.into());
        }
    }
    let start = now(backend)?;
    let last = {
        let comp = backend.session().and_then(|session| session.active_comp()).ok_or(NO_LAYER)?;
        (comp.duration - comp.frame_duration()).seconds()
    };
    let end = (start + PRESET_SECONDS).min(last);
    if end <= start {
        return Err("Setze den Abspielkopf mindestens einen Frame vor das Ende.".into());
    }
    let opacity = current(backend, layer, Property::Opacity)?;
    let mut moves = vec![(Property::Opacity, vec![0.0], opacity)];
    if matches!(preset, Preset::Rise | Preset::Slide) {
        let shown = current(backend, layer, Property::Position)?;
        let mut hidden = shown.clone();
        let (axis, offset) = if preset == Preset::Rise { (1, PRESET_DISTANCE) } else { (0, -PRESET_DISTANCE) };
        if let Some(part) = hidden.get_mut(axis) {
            *part += offset;
        }
        moves.push((Property::Position, hidden, shown));
    }
    if preset == Preset::Pop {
        let shown = current(backend, layer, Property::Scale)?;
        moves.push((Property::Scale, shown.iter().map(|part| part * PRESET_SCALE).collect(), shown));
    }
    Ok(moves
        .into_iter()
        .flat_map(|(property, hidden, shown)| {
            let (first, second) = if direction == Direction::In { (hidden, shown) } else { (shown, hidden) };
            [key(layer, property, start, &first), key(layer, property, end, &second)]
        })
        .collect())
}

pub fn perform_in(backend: &mut Backend, goal: &Goal, comp: Option<u64>, layer: Option<u64>) -> Result<(), String> {
    let open = backend.session().and_then(|session| session.active_comp_id()).map(|id| id.0);
    if comp.is_some() && comp != open {
        return Err(OTHER_COMP.into());
    }
    perform(backend, goal, layer)
}

#[tauri::command]
pub async fn guide_perform(app: tauri::AppHandle, engine: tauri::State<'_, Engine>, goal: Goal, comp: Option<u64>, layer: Option<u64>) -> Result<(), String> {
    let result = reply(engine.with(move |backend| perform_in(backend, &goal, comp, layer))?).await?;
    let _ = crate::agent_tools::notify_changed(&app);
    result
}
