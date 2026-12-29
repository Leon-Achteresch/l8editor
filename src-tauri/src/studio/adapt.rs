use crate::agent_tools::{command_of, unpacked};
use serde_json::{Value, json};

pub const COMMAND_BATCH: &str = "command_batch";
pub const LIST_FONTS: &str = "list_fonts";
pub const BATCH: &str = "batch";
pub const BATCH_NOTE: &str = "Führt mehrere Befehle in einem Aufruf aus. steps: [{\"command\": \"layer.newText\", \"params\": {…}}, …]. Spätere Schritte nutzen Ergebnisse früherer: \"$1.layer\" ist die Ebene aus Schritt 1 (gezählt ab 1), auch in Listen. Schlägt ein Schritt fehl, wird der ganze Aufruf zurückgenommen und der Fehler nennt den Schritt.";
const FIRST: &str = "$0";

fn starts_at_zero(value: &Value) -> bool {
    match value {
        Value::String(text) => text == FIRST || text.starts_with("$0."),
        Value::Array(items) => items.iter().any(starts_at_zero),
        Value::Object(fields) => fields.values().any(starts_at_zero),
        _ => false,
    }
}

fn shifted(value: &Value) -> Value {
    match value {
        Value::String(text) => json!(one_later(text).unwrap_or_else(|| text.clone())),
        Value::Array(items) => items.iter().map(shifted).collect(),
        Value::Object(fields) => Value::Object(fields.iter().map(|(key, value)| (key.clone(), shifted(value))).collect()),
        other => other.clone(),
    }
}

fn one_later(text: &str) -> Option<String> {
    let rest = text.strip_prefix('$')?;
    let digits = rest.len() - rest.trim_start_matches(|letter: char| letter.is_ascii_digit()).len();
    let (number, path) = rest.split_at(digits);
    (path.is_empty() || path.starts_with('.')).then(|| number.parse::<usize>().ok().map(|number| format!("${}{path}", number + 1)))?
}

pub fn batch(input: &Value) -> Value {
    let given = unpacked(input.get("steps"));
    let from_zero = starts_at_zero(&given);
    let steps: Vec<Value> = given
        .as_array()
        .into_iter()
        .flatten()
        .map(|step| {
            let params = match unpacked(step.get("params")) {
                Value::Null => json!({}),
                params if from_zero => shifted(&params),
                params => params,
            };
            json!({"command": command_of(step).unwrap_or_default(), "params": params})
        })
        .collect();
    json!({"steps": steps, "label": "KI"})
}

pub fn font_names(text: &str) -> Option<String> {
    let found: Value = serde_json::from_str(text).ok()?;
    let families = found.get("families")?.as_array()?;
    let name = |family: &Value| family["family"].as_str().map(str::to_string);
    let bundled = families.iter().filter(|family| family["origin"] == "bundled").filter_map(|family| {
        let styles: Vec<&str> = family["styles"].as_array()?.iter().filter_map(Value::as_str).collect();
        Some(format!("{} ({})", name(family)?, styles.join(", ")))
    });
    let bundled: Vec<String> = bundled.collect();
    let others: Vec<String> = families.iter().filter(|family| family["origin"] != "bundled").filter_map(name).collect();
    Some(format!("Immer vorhanden: {}.\nAuf diesem Rechner: {}.\nSchnitte einer Familie zeigt list_fonts mit query.", bundled.join(", "), others.join(", ")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn steps_may_count_from_zero_or_one() {
        let steps = |reference: &str| json!({"steps": [{"id": "layer.newText", "params": {"text": "Preis $0,99"}}, {"command": "layer.timing", "params": {"layers": [reference]}}]});
        let one = batch(&steps("$1.layer"));
        assert_eq!(one["steps"][1]["params"]["layers"][0], "$1.layer");
        assert_eq!(one["steps"][0]["command"], "layer.newText");
        let zero = batch(&steps("$0.layer"));
        assert_eq!(zero["steps"][1]["params"]["layers"][0], "$1.layer");
        assert_eq!(zero["steps"][0]["params"]["text"], "Preis $0,99");
        assert_eq!(batch(&json!({"steps": "[{\"id\": \"comp.new\"}]"}))["steps"], json!([{"command": "comp.new", "params": {}}]));
    }

    #[test]
    fn fonts_shrink_to_their_names() {
        let listed = json!({"count": 2, "families": [{"family": "Inter", "styles": ["Regular", "Bold"], "origin": "bundled"}, {"family": "Georgia", "styles": ["Regular"], "origin": "system"}]});
        let names = font_names(&listed.to_string()).unwrap();
        assert!(names.contains("Inter (Regular, Bold)") && names.contains("Auf diesem Rechner: Georgia."));
        assert_eq!(font_names("kein json"), None);
    }
}
