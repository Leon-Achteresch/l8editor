use std::collections::HashSet;
use std::path::Path;

use l8engine_keyframe::Value as KV;
use l8engine_project::essential::{self, ControlType, EgKind};
use l8engine_project::render_queue::OutputFormat;
use l8engine_project::{ItemId, ItemKind, Project};
use l8engine_time::Tick;
use serde::Deserialize;
use serde_json::{Value, json};

use super::{CommandSpec, bad};
use crate::{Result, Session, cmd, query};

pub const MAX_ROWS: usize = 50;
const ID_COLUMN: &str = "id";
const FOLDER_NAME: &str = "Varianten";
const MAX_ID_CHARS: usize = 80;
const LAYOUT_TOLERANCE: f64 = 0.5;
const RESERVED_NAMES: &[&str] = &["con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Request {
    comp: u64,
    folder: String,
    format: String,
    columns: Vec<String>,
    rows: Vec<Vec<String>>,
    #[serde(default)]
    accept_warnings: bool,
}

struct Control {
    id: u64,
    kind: ControlType,
}

enum Column {
    Id,
    Control(Control),
    Unknown,
    Unsupported,
    Ambiguous,
}

struct Row {
    id: String,
    name: String,
    output: String,
    values: Vec<(u64, Value)>,
    errors: Vec<Value>,
    warnings: Vec<Value>,
}

fn issue(code: &str, column: Option<&str>) -> Value {
    match column {
        Some(column) => json!({"code": code, "column": column}),
        None => json!({"code": code}),
    }
}

fn template_controls(project: &Project, comp: ItemId) -> Vec<(String, Option<ControlType>, u64)> {
    let Some(eg) = project.comp(comp).and_then(|c| c.essential.as_ref()) else { return vec![] };
    eg.flat()
        .into_iter()
        .filter(|c| matches!(c.kind, EgKind::Property { .. } | EgKind::Mirror { .. }))
        .map(|c| {
            let master = eg.resolve(c.id).unwrap_or(c);
            let kind = essential::source_prop(project, comp, c).and_then(|(_, pr)| essential::effective_type(master, pr));
            (c.name.trim().to_lowercase(), kind, c.id)
        })
        .collect()
}

fn classify(project: &Project, comp: ItemId, name: &str) -> Column {
    let key = name.trim().to_lowercase();
    if key == ID_COLUMN {
        return Column::Id;
    }
    let matches: Vec<_> = template_controls(project, comp).into_iter().filter(|(n, _, _)| *n == key).collect();
    match matches.as_slice() {
        [] => Column::Unknown,
        [(_, Some(kind @ (ControlType::Text | ControlType::Slider | ControlType::Angle | ControlType::Scale | ControlType::Checkbox | ControlType::Color)), id)] => {
            Column::Control(Control { id: *id, kind: *kind })
        }
        [_] => Column::Unsupported,
        _ => Column::Ambiguous,
    }
}

fn number(cell: &str) -> Option<f64> {
    cell.trim().replace(',', ".").parse::<f64>().ok().filter(|n| n.is_finite())
}

fn cell_value(kind: ControlType, cell: &str) -> Option<Value> {
    match kind {
        ControlType::Text => Some(json!(cell)),
        ControlType::Slider | ControlType::Angle | ControlType::Scale => number(cell).map(|n| json!(n)),
        ControlType::Checkbox => match cell.trim().to_lowercase().as_str() {
            "1" | "true" | "ja" | "an" | "yes" | "on" => Some(json!(true)),
            "0" | "false" | "nein" | "aus" | "no" | "off" => Some(json!(false)),
            _ => None,
        },
        ControlType::Color => l8engine_color::Rgba::from_hex(cell.trim()).map(|_| json!(cell.trim())),
        _ => None,
    }
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.chars().count() <= MAX_ID_CHARS
        && !id.starts_with('.')
        && !id.ends_with('.')
        && !id.ends_with(' ')
        && !RESERVED_NAMES.contains(&id.split('.').next().unwrap_or("").trim().to_lowercase().as_str())
        && id.chars().all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '.' | ' '))
}

enum Overflow {
    Box,
    Comp,
}

fn text_overflow(project: &Project, comp: ItemId, control: u64, text: &str) -> Option<Overflow> {
    let template = project.comp(comp)?;
    let c = template.essential.as_ref()?.flat().into_iter().find(|c| c.id == control)?;
    let (_, pr) = essential::source_prop(project, comp, c)?;
    let KV::Text(doc) = pr.value_at(Tick::ZERO) else { return None };
    let mut doc = (*doc).clone();
    doc.set_text(text);
    let layout = l8engine_text::layout_doc(&doc);
    let [x0, _, x1, _] = layout.bounds;
    match doc.box_size {
        Some([w, h]) if !doc.vertical => {
            let [left, top] = doc.box_pos;
            let outside = layout.line_boxes.iter().any(|[x, baseline, width, _]| *x < left - LAYOUT_TOLERANCE || x + width > left + w + LAYOUT_TOLERANCE || *baseline > top + h + LAYOUT_TOLERANCE);
            outside.then_some(Overflow::Box)
        }
        Some(_) => None,
        None => (x1 - x0 > f64::from(template.width) + LAYOUT_TOLERANCE).then_some(Overflow::Comp),
    }
}

fn comp_names(project: &Project) -> HashSet<String> {
    project.items.values().filter(|i| matches!(i.kind, ItemKind::Comp(_))).map(|i| i.name.to_lowercase()).collect()
}

fn plan_rows(s: &Session, r: &Request, columns: &[Column], extension: &str) -> Vec<Row> {
    let template = ItemId(r.comp);
    let template_name = s.project.item(template).map(|i| i.name.clone()).unwrap_or_default();
    let id_column = columns.iter().position(|c| matches!(c, Column::Id));
    let existing = comp_names(&s.project);
    let mut seen = HashSet::new();
    r.rows
        .iter()
        .map(|cells| {
            let id = id_column.and_then(|i| cells.get(i)).map(|v| v.trim().to_string()).unwrap_or_default();
            let name = format!("{template_name} · {id}");
            let output = Path::new(&r.folder).join(format!("{id}.{extension}")).to_string_lossy().into_owned();
            let mut row = Row { id: id.clone(), name, output, values: vec![], errors: vec![], warnings: vec![] };
            if id.is_empty() {
                row.errors.push(issue("id-missing", None));
            } else if !valid_id(&id) {
                row.errors.push(issue("id-invalid", None));
            } else if !seen.insert(id.to_lowercase()) {
                row.errors.push(issue("id-duplicate", None));
            } else if Path::new(&row.output).exists() {
                row.errors.push(issue("output-exists", None));
            } else if existing.contains(&row.name.to_lowercase()) {
                row.errors.push(issue("comp-exists", None));
            }
            for (index, column) in columns.iter().enumerate() {
                let Column::Control(control) = column else { continue };
                let header = r.columns[index].as_str();
                let cell = cells.get(index).map(String::as_str).unwrap_or("");
                if cell.trim().is_empty() {
                    continue;
                }
                let Some(value) = cell_value(control.kind, cell) else {
                    row.errors.push(issue("value-invalid", Some(header)));
                    continue;
                };
                if control.kind == ControlType::Text {
                    match text_overflow(&s.project, template, control.id, cell) {
                        Some(Overflow::Box) => row.errors.push(issue("text-overflow", Some(header))),
                        Some(Overflow::Comp) => row.warnings.push(issue("text-wide", Some(header))),
                        None => {}
                    }
                }
                row.values.push((control.id, value));
            }
            row
        })
        .collect()
}

struct Plan {
    rows: Vec<Row>,
    problems: Vec<Value>,
    columns: Vec<Value>,
}

fn plan(s: &Session, r: &Request) -> Result<Plan> {
    const C: &str = "variants.plan";
    let template = ItemId(r.comp);
    let format = OutputFormat::from_name(&r.format).filter(|f| !f.is_sequence() && !f.is_audio_only()).ok_or_else(|| bad(C, "choose a movie format"))?;
    let has_controls = s.project.comp(template).and_then(|c| c.essential.as_ref()).is_some_and(|e| !e.controls.is_empty());
    if !has_controls {
        return Ok(Plan { rows: vec![], problems: vec![issue("template-empty", None)], columns: vec![] });
    }
    if r.rows.len() > MAX_ROWS {
        return Ok(Plan { rows: vec![], problems: vec![issue("rows-too-many", None)], columns: vec![] });
    }
    let columns: Vec<Column> = r.columns.iter().map(|name| classify(&s.project, template, name)).collect();
    let mut problems = vec![];
    if !columns.iter().any(|c| matches!(c, Column::Id)) {
        problems.push(issue("id-column-missing", None));
    }
    if !Path::new(&r.folder).is_absolute() || !Path::new(&r.folder).is_dir() {
        problems.push(issue("folder-invalid", None));
    }
    if r.rows.is_empty() {
        problems.push(issue("rows-empty", None));
    }
    let column_json = columns
        .iter()
        .zip(&r.columns)
        .map(|(column, name)| {
            let status = match column {
                Column::Id => "id",
                Column::Control(_) => "control",
                Column::Unknown => "unknown",
                Column::Unsupported => "unsupported",
                Column::Ambiguous => "ambiguous",
            };
            if matches!(column, Column::Unsupported | Column::Ambiguous) {
                problems.push(issue(&format!("column-{status}"), Some(name)));
            }
            json!({"name": name, "status": status})
        })
        .collect();
    let rows = plan_rows(s, r, &columns, format.extension());
    Ok(Plan { rows, problems, columns: column_json })
}

fn plan_json(p: &Plan) -> Value {
    let rows: Vec<Value> = p
        .rows
        .iter()
        .map(|r| json!({"id": r.id, "name": r.name, "output": r.output, "errors": r.errors, "warnings": r.warnings}))
        .collect();
    json!({"columns": p.columns, "problems": p.problems, "rows": rows, "maxRows": MAX_ROWS})
}

fn request(p: &Value, cmd: &str) -> Result<Request> {
    serde_json::from_value(p.clone()).map_err(|e| bad(cmd, format!("expected {{comp, folder, format, columns, rows, acceptWarnings?}}: {e}")))
}

fn plan_query(s: &mut Session, p: &Value) -> Result<Value> {
    Ok(plan_json(&plan(s, &request(p, "variants.plan")?)?))
}

fn variant_folder(s: &mut Session) -> Result<ItemId> {
    if let Some(id) = s.project.items.values().find(|i| i.parent.is_none() && i.is_folder() && i.name == FOLDER_NAME).map(|i| i.id) {
        return Ok(id);
    }
    item_id(&s.execute("project.newFolder", json!({"name": FOLDER_NAME}))?, "item")
}

fn item_id(result: &Value, key: &str) -> Result<ItemId> {
    result.get(key).and_then(Value::as_u64).map(ItemId).ok_or_else(|| bad("variants.queue", format!("no `{key}` in {result}")))
}

fn queue_row(s: &mut Session, r: &Request, row: &Row, folder: ItemId, settings: &Value, span: &Value) -> Result<Value> {
    let mut params = settings.clone();
    params["name"] = json!(row.name);
    let comp = item_id(&s.execute("comp.new", params)?, "comp")?;
    s.execute("project.move", json!({"items": [comp.0], "folder": folder.0}))?;
    let layer = s.execute("layer.addItem", json!({"comp": comp.0, "item": r.comp}))?;
    let layer = layer.get("layer").cloned().unwrap_or(Value::Null);
    for (control, value) in &row.values {
        s.execute("essential.set", json!({"comp": comp.0, "layer": layer, "control": control, "value": value}))?;
    }
    let item = s.execute("renderQueue.add", json!({"comp": comp.0, "format": r.format, "output": row.output, "start": span[0], "end": span[1]}))?;
    Ok(item.get("item").cloned().unwrap_or(Value::Null))
}

fn queue(s: &mut Session, p: &Value) -> Result<Value> {
    const C: &str = "variants.queue";
    let r = request(p, C)?;
    let plan = plan(s, &r)?;
    if !plan.problems.is_empty() || plan.rows.iter().any(|row| !row.errors.is_empty()) {
        return Err(bad(C, "the table has problems; check it with variants.plan"));
    }
    if !r.accept_warnings && plan.rows.iter().any(|row| !row.warnings.is_empty()) {
        return Err(bad(C, "confirm the warnings with acceptWarnings"));
    }
    let template = s.project.comp(ItemId(r.comp)).ok_or(crate::EngineError::NoComp)?;
    let settings = json!({
        "width": template.width, "height": template.height, "frameRate": template.frame_rate.as_f64(), "duration": template.duration.seconds(),
        "pixelAspect": template.pixel_aspect, "background": template.background, "open": false,
    });
    let span = json!([template.work_area.0.seconds(), template.work_area.1.seconds()]);
    let (project, history, state, event_mark) = (s.project.clone(), s.history.clone(), s.state.clone(), s.events.len());
    let run = |s: &mut Session| -> Result<Vec<Value>> {
        let folder = variant_folder(s)?;
        plan.rows.iter().map(|row| queue_row(s, &r, row, folder, &settings, &span)).collect()
    };
    match run(s) {
        Ok(items) => {
            super::batch::fold(s, &project, &history, "Queue Variants");
            Ok(json!({"queued": items.len(), "items": items}))
        }
        Err(e) => {
            super::batch::roll_back(s, project, history, state, event_mark);
            Err(e)
        }
    }
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!(
            "variants.plan",
            "Check CSV variants",
            "{comp, folder, format, columns: [string], rows: [[string]]} → {columns, problems, rows: [{id, name, output, errors, warnings}], maxRows}",
            plan_query
        ),
        cmd!(
            "variants.queue",
            "Queue CSV Variants",
            [],
            None,
            "{comp, folder, format, columns, rows, acceptWarnings?} → {queued, items}: one composition and render job per row, one undo step",
            super::always,
            queue
        ),
    ]
}

#[cfg(test)]
#[path = "variants_tests.rs"]
mod tests;
