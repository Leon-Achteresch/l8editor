use serde_json::{Value, json};

use crate::Session;

fn folder(name: &str) -> std::path::PathBuf {
    let d = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/test-out/variants").join(name);
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

fn template() -> (Session, u64) {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "Card", "width": 400, "height": 200, "frameRate": 25, "duration": 2})).unwrap();
    let comp = s.active_comp_id().unwrap().0;
    let title = s.execute("layer.newText", json!({"text": "Titel", "box": [20, 20, 360, 60], "size": 30})).unwrap()["layer"].as_u64().unwrap();
    let solid = s.execute("layer.newSolid", json!({"name": "BG", "color": "#ffffff"})).unwrap()["layer"].as_u64().unwrap();
    s.execute("essential.addProperty", json!({"layer": title, "path": "text/sourceText", "name": "Titel"})).unwrap();
    s.execute("essential.addProperty", json!({"layer": solid, "path": "transform/opacity", "name": "Deckkraft"})).unwrap();
    (s, comp)
}

fn request(comp: u64, dir: &std::path::Path, rows: Value) -> Value {
    json!({"comp": comp, "folder": dir.to_string_lossy(), "format": "h264", "columns": ["id", "Titel", "Deckkraft"], "rows": rows})
}

fn codes(row: &Value, key: &str) -> Vec<String> {
    row[key].as_array().unwrap().iter().map(|i| i["code"].as_str().unwrap().to_string()).collect()
}

#[test]
fn ten_rows_become_ten_jobs_with_their_own_values_in_one_undo_step() {
    let (mut s, comp) = template();
    let dir = folder("ten");
    let rows: Vec<Value> = (1..=10).map(|n| json!([format!("v{n}"), format!("Nummer {n}"), "50"])).collect();
    let jobs_before = s.project.render_queue.len();
    let undo_before = s.history.undo.len();
    let result = s.execute("variants.queue", request(comp, &dir, json!(rows))).unwrap();
    assert_eq!(result["queued"], 10);
    assert_eq!(s.project.render_queue.len(), jobs_before + 10);
    assert_eq!(s.history.undo.len(), undo_before + 1);
    let last = s.project.render_queue.last().unwrap();
    assert_eq!(last.output.output, dir.join("v10.mp4").to_string_lossy());
    let variant = s.project.find_by_name("Card · v3").unwrap().id;
    let layer = s.project.comp(variant).unwrap().layers[0].id.0;
    let instance = s.execute("essential.instance", json!({"comp": variant.0, "layer": layer})).unwrap();
    let title = instance["controls"].as_array().unwrap().iter().find(|c| c["name"] == "Titel").unwrap();
    assert!(title["value"].to_string().contains("Nummer 3"));
    assert!(s.undo());
    assert_eq!(s.project.render_queue.len(), jobs_before);
    assert!(s.project.find_by_name("Card · v3").is_none());
}

#[test]
fn plan_reports_ids_targets_values_and_overflow_per_row() {
    let (mut s, comp) = template();
    let dir = folder("plan");
    std::fs::write(dir.join("taken.mp4"), b"").unwrap();
    let long = "Ein sehr langer Titel, der in drei Zeilen nicht mehr in die Box passt, weil er immer weiter geht und weiter";
    let rows = json!([["ok", "Kurz", ""], ["ok", "Doppelt", ""], ["taken", "x", ""], ["../x", "x", ""], ["voll", long, ""], ["zahl", "x", "viel"], ["", "x", ""], ["$1", "$1.layer", "1"]]);
    let plan = s.execute("variants.plan", request(comp, &dir, rows)).unwrap();
    let rows = plan["rows"].as_array().unwrap();
    let all: Vec<Vec<String>> = rows.iter().map(|r| codes(r, "errors")).collect();
    assert_eq!(
        all,
        [vec![], vec!["id-duplicate".to_string()], vec!["output-exists".into()], vec!["id-invalid".into()], vec!["text-overflow".into()], vec!["value-invalid".into()], vec!["id-missing".into()], vec!["id-invalid".into()]]
    );
    assert!(plan["problems"].as_array().unwrap().is_empty());
}

#[test]
fn queue_refuses_problems_and_changes_nothing() {
    let (mut s, comp) = template();
    let dir = folder("refuse");
    let jobs = s.project.render_queue.len();
    assert!(s.execute("variants.queue", request(comp, &dir, json!([["a", "x", ""], ["a", "y", ""]]))).is_err());
    let unknown = json!({"comp": comp, "folder": dir.to_string_lossy(), "format": "h264", "columns": ["Titel"], "rows": [["x"]]});
    let plan = s.execute("variants.plan", unknown.clone()).unwrap();
    assert_eq!(plan["problems"][0]["code"], "id-column-missing");
    assert!(s.execute("variants.queue", unknown).is_err());
    let rows: Vec<Value> = (0..=crate::commands::variants::MAX_ROWS).map(|n| json!([format!("r{n}"), "x", ""])).collect();
    let too_many = request(comp, &dir, json!(rows));
    assert_eq!(s.execute("variants.plan", too_many.clone()).unwrap()["problems"][0]["code"], "rows-too-many");
    assert!(s.execute("variants.queue", too_many).is_err());
    assert!(s.execute("engine.batch", json!({"steps": [{"command": "variants.queue", "params": request(comp, &dir, json!([["b", "x", ""]]))}]})).is_err());
    assert_eq!(s.project.render_queue.len(), jobs);
    assert!(s.project.find_by_name("Varianten").is_none());
}

#[test]
fn a_second_run_reuses_the_folder_and_blocks_existing_variants() {
    let (mut s, comp) = template();
    let dir = folder("again");
    s.execute("variants.queue", request(comp, &dir, json!([["a", "Eins", ""]]))).unwrap();
    let plan = s.execute("variants.plan", request(comp, &dir, json!([["a", "Eins", ""], ["b", "Zwei", ""]]))).unwrap();
    assert_eq!(codes(&plan["rows"][0], "errors"), ["comp-exists"]);
    s.execute("variants.queue", request(comp, &dir, json!([["b", "Zwei", ""]]))).map_err(|e| e.to_string()).unwrap();
    let folders = s.project.items.values().filter(|i| i.is_folder() && i.name == "Varianten").count();
    assert_eq!(folders, 1);
}

#[test]
fn wide_point_text_needs_confirmation() {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "Tag", "width": 200, "height": 100, "frameRate": 25, "duration": 1})).unwrap();
    let comp = s.active_comp_id().unwrap().0;
    let text = s.execute("layer.newText", json!({"text": "Tag", "size": 30})).unwrap()["layer"].as_u64().unwrap();
    s.execute("essential.addProperty", json!({"layer": text, "path": "text/sourceText", "name": "Text"})).unwrap();
    let dir = folder("wide");
    let wide = json!({"comp": comp, "folder": dir.to_string_lossy(), "format": "h264", "columns": ["id", "Text"], "rows": [["a", "Ein Text, der breiter als die Komposition ist"]]});
    let plan = s.execute("variants.plan", wide.clone()).unwrap();
    assert_eq!(codes(&plan["rows"][0], "warnings"), ["text-wide"]);
    assert!(codes(&plan["rows"][0], "errors").is_empty());
    assert!(s.execute("variants.queue", wide.clone()).is_err());
    let mut accepted = wide;
    accepted["acceptWarnings"] = json!(true);
    assert_eq!(s.execute("variants.queue", accepted).unwrap()["queued"], 1);
}

#[test]
fn colours_numbers_and_the_work_area_reach_each_variant() {
    let (mut s, comp) = template();
    let solid = s.project.comp(l8engine_project::ItemId(comp)).unwrap().layers.iter().find(|l| l.name == "BG").unwrap().id.0;
    s.execute("effect.apply", json!({"layer": solid, "effect": "Fill"})).unwrap();
    s.execute("essential.addProperty", json!({"layer": solid, "path": "effects/#1/color", "name": "Farbe"})).unwrap();
    s.execute("comp.workArea", json!({"start": 0.5, "end": 1.5})).unwrap();
    let dir = folder("typed");
    let rows = json!({"comp": comp, "folder": dir.to_string_lossy(), "format": "h264", "columns": ["ID", "Farbe", "Deckkraft"], "rows": [["rot", "#ff0000", "25,5"], ["con", "#00ff00", "10"], ["blau", "blau", "10"]]});
    let plan = s.execute("variants.plan", rows).unwrap();
    let errors: Vec<Vec<String>> = plan["rows"].as_array().unwrap().iter().map(|r| codes(r, "errors")).collect();
    assert_eq!(errors, [vec![], vec!["id-invalid".to_string()], vec!["value-invalid".into()]]);
    let one = json!({"comp": comp, "folder": dir.to_string_lossy(), "format": "h264", "columns": ["id", "Farbe", "Deckkraft"], "rows": [["rot", "#ff0000", "25,5"]]});
    s.execute("variants.queue", one).unwrap();
    let variant = s.project.find_by_name("Card · rot").unwrap().id;
    let layer = s.project.comp(variant).unwrap().layers[0].id.0;
    let instance = s.execute("essential.instance", json!({"comp": variant.0, "layer": layer})).unwrap();
    let value = |name: &str| instance["controls"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap()["value"].clone();
    assert_eq!(value("Deckkraft"), json!(25.5));
    assert_eq!(value("Farbe")[0], json!(1.0));
    let job = s.project.render_queue.last().unwrap();
    assert!(format!("{:?}", job.settings.time_span).contains("Custom"));
}

#[test]
fn a_template_without_controls_is_a_problem_not_an_error() {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "Leer", "width": 100, "height": 100})).unwrap();
    let comp = s.active_comp_id().unwrap().0;
    let plan = s.execute("variants.plan", request(comp, &folder("empty"), json!([["a", "x", ""]]))).unwrap();
    assert_eq!(plan["problems"][0]["code"], "template-empty");
}
