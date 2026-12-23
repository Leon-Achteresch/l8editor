use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::sync::OnceLock;

pub const ADDONS_JSON: &str = include_str!("../../../presets/addons.json");

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum FieldKind {
    Text,
    LongText,
    Choice,
    Color,
    Number,
    Toggle,
    Font,
    Media,
    MediaList,
    Point,
    List,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Span {
    #[default]
    Own,
    Whole,
    Cues,
    End,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Field {
    #[serde(default)]
    pub id: String,
    pub kind: FieldKind,
    pub label: String,
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub default: Value,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub required: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub more: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub new_only: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub choices: Vec<(String, String)>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_items: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_items: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub item_label: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub of: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<BTreeMap<String, Vec<Value>>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub columns: Vec<Field>,
}

impl Field {
    pub fn allows(&self, value: &str) -> bool {
        self.choices.iter().any(|(id, _)| id == value)
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Addon {
    pub id: String,
    pub name: String,
    pub category: String,
    pub description: String,
    pub keywords: Vec<String>,
    pub span: Span,
    pub fields: Vec<Field>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Source {
    format: String,
    shared: BTreeMap<String, Field>,
    addons: Vec<SourceAddon>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SourceAddon {
    id: String,
    name: String,
    category: String,
    description: String,
    keywords: Vec<String>,
    #[serde(default)]
    span: Span,
    fields: Vec<Map<String, Value>>,
}

fn resolve(field: &Map<String, Value>, shared: &BTreeMap<String, Field>) -> Result<Field, String> {
    let Some(name) = field.get("use").and_then(Value::as_str) else {
        return serde_json::from_value(Value::Object(field.clone())).map_err(|error| error.to_string());
    };
    let mut found = shared.get(name).cloned().ok_or_else(|| format!("shared field `{name}` is missing"))?;
    found.id = name.to_string();
    if let Some(default) = field.get("default") {
        found.default = default.clone();
    }
    Ok(found)
}

pub fn load(text: &str) -> Result<Vec<Addon>, String> {
    let source: Source = serde_json::from_str(text).map_err(|error| error.to_string())?;
    if source.format != "l8editor.addons/1" {
        return Err(format!("unknown format {}", source.format));
    }
    source
        .addons
        .into_iter()
        .map(|addon| {
            let fields =
                addon.fields.iter().map(|field| resolve(field, &source.shared)).collect::<Result<Vec<_>, _>>().map_err(|e| format!("{}: {e}", addon.id))?;
            Ok(Addon {
                id: addon.id,
                name: addon.name,
                category: addon.category,
                description: addon.description,
                keywords: addon.keywords,
                span: addon.span,
                fields,
            })
        })
        .collect()
}

pub fn all() -> &'static [Addon] {
    static ADDONS: OnceLock<Vec<Addon>> = OnceLock::new();
    ADDONS.get_or_init(|| {
        load(ADDONS_JSON).unwrap_or_else(|error| {
            log::error!("add-ons: {error}");
            vec![]
        })
    })
}

pub fn fold(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .flat_map(|c| match c {
            'ä' => vec!['a', 'e'],
            'ö' => vec!['o', 'e'],
            'ü' => vec!['u', 'e'],
            'ß' => vec!['s', 's'],
            c if c.is_alphanumeric() => vec![c],
            _ => vec![' '],
        })
        .collect()
}

pub fn find(name: &str) -> Option<&'static Addon> {
    let wanted = fold(name);
    all().iter().find(|addon| addon.id == name).or_else(|| all().iter().find(|addon| fold(&addon.id) == wanted || fold(&addon.name) == wanted))
}

pub fn search(query: &str) -> Vec<&'static Addon> {
    let words: Vec<String> = fold(query).split_whitespace().map(String::from).collect();
    let mut found: Vec<(usize, &Addon)> = all()
        .iter()
        .filter_map(|addon| {
            let name = fold(&addon.name);
            let rest = fold(&format!("{} {} {} {}", addon.id, addon.category, addon.keywords.join(" "), addon.description));
            let score = words
                .iter()
                .map(|word| if name.contains(word.as_str()) { Some(0) } else { rest.contains(word.as_str()).then_some(1) })
                .sum::<Option<usize>>()?;
            Some((score, addon))
        })
        .collect();
    found.sort_by_key(|(score, _)| *score);
    found.into_iter().map(|(_, addon)| addon).collect()
}
