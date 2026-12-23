use crate::agent_tools::run_confined;
use l8engine_automation::Backend;
use l8engine_automation::tools::Reply;
use l8engine_engine::time::TICKS_PER_SECOND;
use serde_json::{Value, json};
use std::collections::BTreeMap;

pub const MAX_ENTRIES: usize = 20;
pub const HEADING: &str = "Aktueller Stand";
pub const NO_COMP: &str = "Keine Komposition offen.";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Snapshot {
    pub state: Value,
    pub comp: Option<Value>,
    pub trees: BTreeMap<u64, Value>,
}

pub fn read(backend: &mut Backend) -> Result<Snapshot, String> {
    let state = reply_json(run_confined(backend, "get_state", &json!({}))?)?
        .get("state")
        .cloned()
        .unwrap_or(Value::Null);
    let Some(comp_id) = state.get("active_comp").and_then(Value::as_u64) else {
        return Ok(Snapshot { state, comp: None, trees: BTreeMap::new() });
    };
    let comp = reply_json(run_confined(backend, "get_comp", &json!({"comp": comp_id}))?)?;
    let mut trees = BTreeMap::new();
    for layer in property_layers(&state) {
        let tree = backend
            .exec("layer.tree", json!({"comp": comp_id, "layer": layer}))
            .map_err(|error| error.to_string())?;
        trees.insert(layer, tree);
    }
    Ok(Snapshot { state, comp: Some(comp), trees })
}

fn reply_json(reply: Reply) -> Result<Value, String> {
    match reply {
        Reply::Json(value) => Ok(value),
        Reply::Image { .. } => Err("Unerwartetes Bild".into()),
    }
}

fn property_layers(state: &Value) -> Vec<u64> {
    let props = selected_props(state).into_iter().map(|(layer, _)| layer);
    let keys = selected_keys(state).into_iter().map(|(layer, _, _)| layer);
    let mut layers: Vec<u64> = props.take(MAX_ENTRIES).chain(keys.take(MAX_ENTRIES)).collect();
    layers.sort_unstable();
    layers.dedup();
    layers
}

fn selected_props(state: &Value) -> Vec<(u64, u64)> {
    list(state, "selected_props")
        .filter_map(|pair| Some((pair.get(0)?.as_u64()?, pair.get(1)?.as_u64()?)))
        .collect()
}

fn selected_keys(state: &Value) -> Vec<(u64, u64, i64)> {
    list(state, "selected_keys")
        .filter_map(|key| Some((key.get("layer")?.as_u64()?, key.get("prop")?.as_u64()?, key.get("time")?.as_i64()?)))
        .collect()
}

fn list<'a>(value: &'a Value, key: &str) -> impl Iterator<Item = &'a Value> {
    value.get(key).and_then(Value::as_array).into_iter().flatten()
}

pub fn section(snapshot: &Snapshot) -> String {
    let Some(comp) = &snapshot.comp else {
        return format!("{HEADING}:\n- {NO_COMP}");
    };
    let comp_id = comp.get("id").and_then(Value::as_u64).unwrap_or_default();
    let names: BTreeMap<u64, &str> = list(comp, "layers")
        .filter_map(|layer| Some((layer.get("id")?.as_u64()?, layer.get("name")?.as_str()?)))
        .collect();
    let layer_name = |id: u64| names.get(&id).map_or_else(|| format!("Ebene {id}"), |name| format!("\"{name}\""));
    let property = |layer: u64, uid: u64| {
        let path = snapshot.trees.get(&layer).and_then(|tree| path_of(tree, uid)).unwrap_or_else(|| format!("Eigenschaft {uid}"));
        format!("{} {path}", layer_name(layer))
    };
    let layers: Vec<String> = list(&snapshot.state, "selected_layers")
        .filter_map(Value::as_u64)
        .map(|id| format!("{} (Id {id})", layer_name(id)))
        .collect();
    let props: Vec<String> = selected_props(&snapshot.state).into_iter().map(|(layer, uid)| property(layer, uid)).collect();
    let keys: Vec<String> = selected_keys(&snapshot.state)
        .into_iter()
        .map(|(layer, uid, time)| format!("{} bei {} s", property(layer, uid), seconds(time)))
        .collect();
    let time = snapshot.state.get("times").and_then(|times| times.get(comp_id.to_string())).and_then(Value::as_i64).unwrap_or_default();
    [
        format!("{HEADING}:"),
        format!(
            "- Komposition: \"{}\" (Id {comp_id}), {}×{} px, {} s",
            comp.get("name").and_then(Value::as_str).unwrap_or_default(),
            number(comp, "width"),
            number(comp, "height"),
            number(comp, "duration"),
        ),
        format!("- Abspielkopf: {} s", seconds(time)),
        format!("- Ausgewählte Ebenen: {}", entries(&layers)),
        format!("- Ausgewählte Eigenschaften: {}", entries(&props)),
        format!("- Ausgewählte Keyframes: {}", entries(&keys)),
    ]
    .join("\n")
}

fn path_of(node: &Value, uid: u64) -> Option<String> {
    if node.get("uid").and_then(Value::as_u64) == Some(uid) {
        return node.get("path").and_then(Value::as_str).map(str::to_string);
    }
    node.get("properties").into_iter().chain(list(node, "children")).find_map(|child| path_of(child, uid))
}

fn entries(items: &[String]) -> String {
    if items.is_empty() {
        return "keine".into();
    }
    let shown = items.iter().take(MAX_ENTRIES).cloned().collect::<Vec<_>>().join(", ");
    match items.len().saturating_sub(MAX_ENTRIES) {
        0 => shown,
        hidden => format!("{shown} und {hidden} weitere ({} insgesamt)", items.len()),
    }
}

fn number(value: &Value, key: &str) -> String {
    value.get(key).and_then(Value::as_f64).map(trimmed).unwrap_or_else(|| "?".into())
}

fn seconds(ticks: i64) -> String {
    trimmed(ticks as f64 / TICKS_PER_SECOND as f64)
}

fn trimmed(value: f64) -> String {
    let text = format!("{value:.3}");
    text.trim_end_matches('0').trim_end_matches('.').to_string()
}

#[cfg(test)]
#[path = "context_tests.rs"]
mod tests;
