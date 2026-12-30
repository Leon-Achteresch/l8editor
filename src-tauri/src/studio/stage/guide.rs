use crate::studio::tools::input::text;
use serde_json::Value;

const GUIDE: &str = include_str!("guide.md");
const EXAMPLES: [(&str, &str); 5] = [
    ("titel", include_str!("examples/titel.js")),
    ("app", include_str!("examples/app.js")),
    ("produkt", include_str!("examples/produkt.js")),
    ("daten", include_str!("examples/daten.js")),
    ("logo", include_str!("examples/logo.js")),
];

pub fn names() -> [&'static str; 5] {
    EXAMPLES.map(|(name, _)| name)
}

pub fn read(input: &Value) -> Result<String, String> {
    let Some(wanted) = text(input, "example") else { return Ok(GUIDE.trim().to_string()) };
    let found = EXAMPLES.iter().find(|(name, _)| *name == wanted);
    found.map(|(name, code)| format!("Beispiel „{name}“:\n{}", code.trim())).ok_or_else(|| format!("Das Beispiel „{wanted}“ gibt es nicht. Möglich: {}.", names().join(", ")))
}
