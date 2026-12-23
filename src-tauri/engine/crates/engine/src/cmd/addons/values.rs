use l8engine_color::Rgba;
use l8engine_project::{ItemId, ItemKind, Project};
use serde_json::{Map, Value, json};

use super::catalog::{Addon, Field, FieldKind, fold};

type Checked<T> = std::result::Result<T, String>;

#[derive(Clone, Debug, PartialEq)]
pub struct Values {
    map: Map<String, Value>,
}

#[derive(Clone, Copy, Debug)]
pub struct Row<'a>(&'a Map<String, Value>);

fn text(field: &Field, value: &Value) -> Checked<Value> {
    let given = value
        .as_str()
        .map(String::from)
        .or_else(|| value.as_f64().map(|_| value.to_string()))
        .ok_or_else(|| format!("„{}“ braucht einen Text.", field.label))?;
    let multiline = field.kind == FieldKind::LongText;
    let clean: String = given
        .replace("\r\n", "\n")
        .chars()
        .filter_map(|c| match c {
            '\n' | '\r' if multiline => Some('\n'),
            '\n' | '\r' | '\t' => Some(' '),
            c if c.is_control() => None,
            c => Some(c),
        })
        .collect();
    let limit = field.max.unwrap_or(f64::INFINITY);
    if clean.chars().count() as f64 > limit {
        return Err(format!("„{}“ darf höchstens {limit} Zeichen haben.", field.label));
    }
    Ok(Value::String(clean))
}

fn number(field: &Field, value: &Value) -> Checked<Value> {
    let (low, high) = (field.min.unwrap_or(f64::MIN), field.max.unwrap_or(f64::MAX));
    let given = value.as_f64().or_else(|| value.as_str().and_then(|v| v.trim().replace(',', ".").parse().ok()));
    given
        .filter(|v| v.is_finite() && (low..=high).contains(v))
        .map(|v| json!(v))
        .ok_or_else(|| format!("„{}“ muss zwischen {} und {} liegen.", field.label, shown(low), shown(high)))
}

pub fn shown(value: f64) -> String {
    format!("{value}").replace('.', ",")
}

fn choice(field: &Field, value: &Value) -> Checked<Value> {
    let given = value.as_str().unwrap_or_default();
    let known = field.choices.iter().find(|(id, label)| id == given || fold(id) == fold(given) || fold(label) == fold(given));
    known.map(|(id, _)| Value::String(id.clone())).ok_or_else(|| {
        let options: Vec<String> = field.choices.iter().map(|(id, label)| format!("{id} ({label})")).collect();
        format!("„{}“: möglich sind {}.", field.label, options.join(", "))
    })
}

fn color(field: &Field, value: &Value) -> Checked<Value> {
    value
        .as_str()
        .and_then(Rgba::from_hex)
        .map(|c| {
            let [r, g, b] = [c.r, c.g, c.b].map(|v| (v.clamp(0.0, 1.0) * 255.0).round() as u8);
            Value::String(format!("#{r:02x}{g:02x}{b:02x}"))
        })
        .ok_or_else(|| format!("„{}“ braucht eine Farbe wie #ffd84a.", field.label))
}

fn media(field: &Field, value: &Value, project: &Project) -> Checked<Value> {
    let item = match value {
        Value::Null => return Ok(Value::Null),
        Value::Number(id) => id.as_u64().and_then(|id| project.item(ItemId(id))),
        Value::String(name) => project.find_by_name(name),
        _ => None,
    };
    let item = item.ok_or_else(|| format!("„{}“: Dieses Medium gibt es im Projekt nicht (mehr).", field.label))?;
    let picture = matches!(item.kind, ItemKind::Footage(_) | ItemKind::Comp(_)) && item.dimensions().is_some_and(|(w, h)| w > 0 && h > 0);
    if !picture {
        return Err(format!("„{}“: „{}“ hat kein Bild.", field.label, item.name));
    }
    Ok(json!(item.id.0))
}

fn point(field: &Field, value: &Value) -> Checked<Value> {
    let pair: Vec<f64> = value.as_array().into_iter().flatten().filter_map(Value::as_f64).filter(|v| v.is_finite()).collect();
    match pair.as_slice() {
        [x, y] => Ok(json!([x.clamp(0.0, 1.0), y.clamp(0.0, 1.0)])),
        _ => Err(format!("„{}“ braucht zwei Werte von 0 bis 1.", field.label)),
    }
}

fn list(field: &Field, value: &Value, project: &Project) -> Checked<Value> {
    let rows = value.as_array().ok_or_else(|| format!("„{}“ braucht eine Liste.", field.label))?;
    let limit = field.max_items.unwrap_or(usize::MAX);
    if rows.len() > limit {
        return Err(format!("„{}“ darf höchstens {limit} Einträge haben.", field.label));
    }
    let first = field.columns.first().map(|column| column.id.as_str()).unwrap_or_default();
    rows.iter()
        .map(|row| {
            let single = Map::from_iter([(first.to_string(), row.clone())]);
            let given = row.as_object().unwrap_or(&single);
            unknown(&field.columns, given).map_or(Ok(()), Err)?;
            let mut out = Map::new();
            for column in &field.columns {
                let value = given.get(&column.id).filter(|v| !v.is_null()).unwrap_or(&column.default);
                out.insert(column.id.clone(), check(column, value, project)?);
            }
            Ok(Value::Object(out))
        })
        .collect::<Checked<Vec<_>>>()
        .map(Value::Array)
}

fn check(field: &Field, value: &Value, project: &Project) -> Checked<Value> {
    match field.kind {
        FieldKind::Text | FieldKind::LongText | FieldKind::Font => text(field, value),
        FieldKind::Number => number(field, value),
        FieldKind::Choice => choice(field, value),
        FieldKind::Color => color(field, value),
        FieldKind::Toggle => value.as_bool().map(Value::Bool).ok_or_else(|| format!("„{}“ ist entweder true oder false.", field.label)),
        FieldKind::Media => media(field, value, project),
        FieldKind::Point => point(field, value),
        FieldKind::List => list(field, value, project),
        FieldKind::MediaList => {
            let items = value.as_array().ok_or_else(|| format!("„{}“ braucht eine Liste.", field.label))?;
            let limit = field.max_items.unwrap_or(usize::MAX);
            if items.len() > limit {
                return Err(format!("„{}“ darf höchstens {limit} Einträge haben.", field.label));
            }
            items.iter().map(|item| media(field, item, project)).collect::<Checked<Vec<_>>>().map(Value::Array)
        }
    }
}

fn kept(field: &Field, value: &Value, project: &Project) -> Option<Value> {
    if let (FieldKind::MediaList, Value::Array(items)) = (field.kind, value) {
        return Some(items.iter().filter_map(|item| media(field, item, project).ok()).collect());
    }
    check(field, value, project).ok()
}

fn unknown(fields: &[Field], given: &Map<String, Value>) -> Option<String> {
    let stray: Vec<String> = given.keys().filter(|key| !fields.iter().any(|field| field.id == **key)).map(|key| format!("`{key}`")).collect();
    let known: Vec<&str> = fields.iter().map(|field| field.id.as_str()).collect();
    (!stray.is_empty()).then(|| format!("Unbekannt: {}. Möglich sind: {}.", stray.join(", "), known.join(", ")))
}

impl Values {
    pub fn read(addon: &Addon, given: &Map<String, Value>, base: Option<&Map<String, Value>>, project: &Project) -> Checked<Values> {
        if let Some(message) = unknown(&addon.fields, given) {
            return Err(message);
        }
        let mut map = Map::new();
        for field in &addon.fields {
            let value = match given.get(&field.id) {
                Some(value) if !(value.is_null() && field.kind != FieldKind::Media) => check(field, value, project)?,
                _ => base.and_then(|base| kept(field, base.get(&field.id)?, project)).unwrap_or_else(|| field.default.clone()),
            };
            map.insert(field.id.clone(), value);
        }
        Ok(Values { map })
    }

    pub fn missing(&self, addon: &Addon) -> Vec<String> {
        addon.fields.iter().filter(|field| field.required && !self.filled(field)).map(|field| field.label.clone()).collect()
    }

    fn filled(&self, field: &Field) -> bool {
        match field.kind {
            FieldKind::List => self.rows(&field.id, &field.columns).len() >= field.min_items.unwrap_or(1),
            FieldKind::MediaList => self.pictures(&field.id).len() >= field.min_items.unwrap_or(1),
            FieldKind::Media => self.picture(&field.id).is_some(),
            FieldKind::Text | FieldKind::LongText => !self.text(&field.id).trim().is_empty(),
            _ => true,
        }
    }

    pub fn map(&self) -> &Map<String, Value> {
        &self.map
    }

    pub fn has(&self, id: &str) -> bool {
        self.map.contains_key(id)
    }

    pub fn text(&self, id: &str) -> &str {
        self.map.get(id).and_then(Value::as_str).unwrap_or_default()
    }

    pub fn number(&self, id: &str) -> f64 {
        self.map.get(id).and_then(Value::as_f64).unwrap_or_default()
    }

    pub fn on(&self, id: &str) -> bool {
        self.map.get(id).and_then(Value::as_bool).unwrap_or_default()
    }

    pub fn color(&self, id: &str) -> [f64; 4] {
        paint(self.text(id))
    }

    pub fn point(&self, id: &str) -> [f64; 2] {
        let pair = self.map.get(id).and_then(Value::as_array);
        [0, 1].map(|index| pair.and_then(|pair| pair.get(index)).and_then(Value::as_f64).unwrap_or(0.5))
    }

    pub fn picture(&self, id: &str) -> Option<ItemId> {
        self.map.get(id).and_then(Value::as_u64).map(ItemId)
    }

    pub fn pictures(&self, id: &str) -> Vec<ItemId> {
        self.map.get(id).and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_u64).map(ItemId).collect()
    }

    pub fn list(&self, id: &str) -> Vec<Row<'_>> {
        self.map.get(id).and_then(Value::as_array).into_iter().flatten().filter_map(Value::as_object).map(Row).collect()
    }

    fn rows(&self, id: &str, columns: &[Field]) -> Vec<Row<'_>> {
        self.list(id).into_iter().filter(|row| columns.iter().all(|column| !column.required || !row.text(&column.id).trim().is_empty())).collect()
    }
}

impl<'a> Row<'a> {
    pub fn text(self, id: &str) -> &'a str {
        self.0.get(id).and_then(Value::as_str).unwrap_or_default()
    }

    pub fn number(self, id: &str) -> f64 {
        self.0.get(id).and_then(Value::as_f64).unwrap_or_default()
    }
}

pub fn paint(hex: &str) -> [f64; 4] {
    Rgba::from_hex(hex).map_or([1.0; 4], |c| [f64::from(c.r), f64::from(c.g), f64::from(c.b), 1.0])
}
