use l8engine_engine::Session;
use l8engine_engine::project::{Comp, Footage, Item, ItemId, ItemKind};
use serde_json::Value;

pub const NO_COMP: &str = "Es ist keine Komposition offen. Gib comp an (Name oder Nummer aus get_project).";

pub fn number(input: &Value, key: &str) -> Option<f64> {
    let value = input.get(key)?;
    value.as_f64().or_else(|| value.as_str()?.trim().replace(',', ".").parse().ok()).filter(|number| number.is_finite())
}

pub fn text<'a>(input: &'a Value, key: &str) -> Option<&'a str> {
    input.get(key).and_then(Value::as_str).map(str::trim).filter(|text| !text.is_empty())
}

pub fn flag(input: &Value, key: &str) -> Option<bool> {
    let value = input.get(key)?;
    value.as_bool().or_else(|| value.as_str()?.parse().ok())
}

pub fn list<'a>(input: &'a Value, key: &str) -> &'a [Value] {
    input.get(key).and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default()
}

pub fn given(input: &Value, key: &str) -> bool {
    input.get(key).is_some_and(|value| !value.is_null())
}

pub fn one_of<'a>(input: &'a Value, key: &str, choices: &[&'a str]) -> Result<&'a str, String> {
    let chosen = text(input, key).unwrap_or(choices[0]);
    if choices.contains(&chosen) { Ok(chosen) } else { Err(format!("{key}: {} geht nicht. Möglich: {}.", chosen, choices.join(", "))) }
}

pub fn seconds(value: f64) -> String {
    let text = format!("{value:.2}");
    text.trim_end_matches('0').trim_end_matches('.').to_string()
}

pub fn comp<'a>(session: &'a Session, input: &Value) -> Result<(ItemId, &'a Comp), String> {
    let wanted = input.get("comp").filter(|comp| !comp.is_null());
    let id = match wanted {
        Some(_) => session.resolve_comp(wanted).map_err(|_| format!("Die Komposition {} gibt es nicht. get_project nennt alle.", wanted.unwrap_or(&Value::Null)))?,
        None => session.active_comp_id().ok_or(NO_COMP)?,
    };
    Ok((id, session.project.comp(id).ok_or(NO_COMP)?))
}

pub fn item<'a>(session: &'a Session, wanted: &Value) -> Result<&'a Item, String> {
    let missing = || format!("Das Element {wanted} gibt es nicht. Nummern stehen im Studio-Kontext und in get_project.");
    let by_name = |name: &str| session.project.find_by_name(name).or_else(|| session.project.item(ItemId(name.parse().ok()?)));
    match wanted {
        Value::Number(number) => number.as_u64().and_then(|id| session.project.item(ItemId(id))),
        Value::String(name) => by_name(name.trim()),
        _ => None,
    }
    .ok_or_else(missing)
}

pub fn footage(item: &Item) -> Option<&Footage> {
    match &item.kind {
        ItemKind::Footage(footage) => Some(footage),
        _ => None,
    }
}

pub fn safe_area(width: f64, height: f64) -> [f64; 4] {
    let shape = height / width.max(1.0);
    let [left, top, right, bottom] = if shape >= 1.6 {
        [0.05, 0.09, 0.92, 0.81]
    } else if shape >= 1.1 {
        [0.05, 0.06, 0.95, 0.92]
    } else {
        [0.05, 0.05, 0.95, 0.94]
    };
    [left * width, top * height, right * width, bottom * height]
}
