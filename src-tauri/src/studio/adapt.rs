use crate::agent_tools::{COMMAND_TOOLS, command_of, unpacked};
use serde_json::{Value, json};
use std::collections::BTreeSet;

pub const COMMAND_BATCH: &str = "command_batch";
pub const LIST_FONTS: &str = "list_fonts";
pub const BATCH: &str = "batch";
pub const BATCH_NOTE: &str = "Führt mehrere Befehle in einem Aufruf aus. steps: [{\"command\": \"layer.newText\", \"params\": {…}}, …]. Spätere Schritte nutzen Ergebnisse früherer: \"$1.layer\" ist die Ebene aus Schritt 1 (gezählt ab 1), auch in Listen. Preise wie \"$20\" bleiben Text. Schlägt ein Schritt fehl, wird der ganze Aufruf zurückgenommen und der Fehler nennt den Schritt.";
const ENGINE_BATCH: &str = "engine.batch";
const TEXT_KEYS: &[&str] = &["text", "name", "comment", "title", "label", "chapter", "url"];
const TEXT_GROUPS: &[&str] = &["values", "cues"];
const TEXT_PROPERTY: &str = "sourceText";

struct Reference<'a> {
    step: usize,
    path: &'a str,
}

fn reference(text: &str) -> Option<Reference<'_>> {
    let rest = text.strip_prefix('$')?;
    let digits = rest.len() - rest.trim_start_matches(|letter: char| letter.is_ascii_digit()).len();
    let (number, path) = rest.split_at(digits);
    let step = number.parse().ok()?;
    (path.is_empty() || path.starts_with('.')).then_some(Reference { step, path })
}

fn is_price(text: &str, in_text: bool) -> bool {
    reference(text).is_some_and(|found| if found.path.is_empty() { in_text } else { found.path[1..].starts_with(|letter: char| letter.is_ascii_digit()) })
}

fn literals(value: &Value, key: &str, in_text: bool, found: &mut BTreeSet<String>) {
    match value {
        Value::String(text) if is_price(text, in_text) => {
            found.insert(key.to_string());
        }
        Value::Array(items) => items.iter().for_each(|item| literals(item, key, in_text, found)),
        Value::Object(fields) => {
            let sets_text = fields.get("path").or_else(|| fields.get("prop")).and_then(Value::as_str).is_some_and(|path| path.contains(TEXT_PROPERTY));
            for (key, value) in fields {
                let in_text = in_text || TEXT_KEYS.contains(&key.as_str()) || TEXT_GROUPS.contains(&key.as_str()) || (sets_text && key == "value");
                literals(value, key, in_text, found);
            }
        }
        _ => {}
    }
}

fn each_reference(value: &mut Value, literal: &[String], work: &mut impl FnMut(&mut String)) {
    match value {
        Value::String(text) if reference(text).is_some() => work(text),
        Value::Array(items) => items.iter_mut().for_each(|item| each_reference(item, literal, work)),
        Value::Object(fields) => fields.iter_mut().filter(|(key, _)| !literal.contains(key)).for_each(|(_, value)| each_reference(value, literal, work)),
        _ => {}
    }
}

struct Step {
    command: String,
    params: Value,
    all_literal: bool,
    literal: Vec<String>,
}

fn step(given: &Value) -> Step {
    let params = match unpacked(given.get("params")) {
        Value::Null => json!({}),
        params => params,
    };
    let mut literal: BTreeSet<String> = given["literalParams"].as_array().into_iter().flatten().filter_map(Value::as_str).map(str::to_string).collect();
    literals(&params, "", false, &mut literal);
    Step { command: command_of(given).unwrap_or_default().to_string(), params, all_literal: given["literalParams"] == true, literal: literal.into_iter().collect() }
}

pub fn steps_in(name: &str, input: &Value) -> Option<Value> {
    if name == COMMAND_BATCH { Some(input.clone()) } else { (COMMAND_TOOLS.contains(&name) && command_of(input) == Some(ENGINE_BATCH)).then(|| unpacked(input.get("params"))) }
}

pub fn batch(input: &Value) -> Value {
    let mut steps: Vec<Step> = unpacked(input.get("steps")).as_array().into_iter().flatten().map(step).collect();
    let mut from_zero = false;
    for step in steps.iter_mut().filter(|step| !step.all_literal) {
        each_reference(&mut step.params, &step.literal, &mut |text| from_zero |= reference(text).is_some_and(|found| found.step == 0));
    }
    for step in steps.iter_mut().filter(|step| from_zero && !step.all_literal) {
        each_reference(&mut step.params, &step.literal, &mut |text| {
            if let Some(found) = reference(text) {
                *text = format!("${}{}", found.step + 1, found.path);
            }
        });
    }
    let steps: Vec<Value> = steps
        .into_iter()
        .map(|step| {
            let mut made = json!({"command": step.command, "params": step.params});
            if step.all_literal {
                made["literalParams"] = json!(true);
            } else if !step.literal.is_empty() {
                made["literalParams"] = json!(step.literal);
            }
            made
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
    fn prices_stay_text_beside_references() {
        let steps = json!({"steps": [
            {"id": "layer.newText", "params": {"text": "$1"}},
            {"id": "layer.setText", "params": {"layer": "$0.layer", "text": "$0.99"}},
            {"id": "prop.set", "params": {"layer": "$0.layer", "path": "text/sourceText", "value": "$20"}},
            {"id": "addon.create", "params": {"id": "price", "comp": "$0.comp", "values": {"price": "$5"}}},
            {"id": "prop.set", "params": {"layer": "$0.layer", "path": "transform/opacity", "value": "$1"}},
            {"id": "layer.newText", "params": {"text": "$1.layer"}, "literalParams": true},
        ]});
        let made = batch(&steps)["steps"].clone();
        assert_eq!(made[0], json!({"command": "layer.newText", "params": {"text": "$1"}, "literalParams": ["text"]}));
        assert_eq!(made[1], json!({"command": "layer.setText", "params": {"layer": "$1.layer", "text": "$0.99"}, "literalParams": ["text"]}));
        assert_eq!((&made[2]["params"]["value"], &made[2]["params"]["layer"], &made[2]["literalParams"]), (&json!("$20"), &json!("$1.layer"), &json!(["value"])));
        assert_eq!((&made[3]["params"]["comp"], &made[3]["literalParams"]), (&json!("$1.comp"), &json!(["price"])));
        assert_eq!((&made[4]["params"]["value"], made[4].get("literalParams")), (&json!("$2"), None));
        assert_eq!((&made[5]["params"]["text"], &made[5]["literalParams"]), (&json!("$1.layer"), &json!(true)));
        let prices = batch(&json!({"steps": [{"id": "layer.newText", "params": {"text": "$0"}}, {"id": "layer.timing", "params": {"layers": ["$1.layer"]}}]}));
        assert_eq!(prices["steps"][1]["params"]["layers"][0], "$1.layer", "a price of zero does not count the steps from zero");
    }

    #[test]
    fn fonts_shrink_to_their_names() {
        let listed = json!({"count": 2, "families": [{"family": "Inter", "styles": ["Regular", "Bold"], "origin": "bundled"}, {"family": "Georgia", "styles": ["Regular"], "origin": "system"}]});
        let names = font_names(&listed.to_string()).unwrap();
        assert!(names.contains("Inter (Regular, Bold)") && names.contains("Auf diesem Rechner: Georgia."));
        assert_eq!(font_names("kein json"), None);
    }
}
