use super::super::clip_tests::sliding_square;
use super::super::footage::Clip;
use super::*;
use serde_json::json;

const ID: &str = "0123456789ab";

fn engine_with(width: u32, color: &str, moves: bool) -> Engine {
    let engine = Engine::start().unwrap();
    let run = |command: &str, params: Value| engine.call(command.into(), params).unwrap();
    run("comp.new", json!({"name": "Mein Stück", "width": width, "height": 180, "duration": 1, "frameRate": 30}));
    run("layer.newSolid", json!({"color": color}));
    run("layer.newSolid", json!({"color": "#e61a1a", "width": 80, "height": 45}));
    if moves {
        run("prop.addKey", json!({"path": "transform/position", "value": [64, 90], "time": 0.3}));
        run("prop.addKey", json!({"path": "transform/position", "value": [256, 90], "time": 0.6}));
    }
    engine
}

fn folder_with_reference() -> tempfile::TempDir {
    let video = sliding_square(320, 180, 1.0, "h264");
    let folder = tempfile::tempdir().unwrap();
    let cancel = Arc::new(AtomicBool::new(false));
    let measures = Measures::of(&analysis::run(&Clip::open(&video.path).unwrap(), Range { start: 0.0, end: 1.0 }, &Job::new(&cancel, &|_| {})).unwrap());
    let sheet = json!({"mediaType": "image/jpeg", "data": "", "width": 1, "height": 1, "times": [], "caption": ""});
    let reference = json!({"name": "a", "width": 320, "height": 180, "duration": 1.0, "start": 0.0, "end": 1.0, "still": false, "profile": "", "sheet": sheet, "detailedSheet": sheet});
    let entry = Entry { reference: serde_json::from_value(reference).unwrap(), measures, complete: false };
    cache::save(&folder.path().join("references").join(format!("{ID}cdef.json")), &entry).unwrap();
    folder
}

fn compared(engine: &Engine, folder: &Path, input: Value) -> Result<ToolOutput, String> {
    tauri::async_runtime::block_on(run(engine, folder, &input))
}

#[test]
fn the_same_motion_in_a_composition_passes_everything() {
    let (engine, folder) = (engine_with(320, "#ffffff", true), folder_with_reference());
    let output = compared(&engine, folder.path(), json!({"reference": ID})).unwrap();
    assert!(output.text.contains("„Mein Stück“: 9 von 9") && output.text.contains("Nichts nachzubessern"), "{}", output.text);
    let sheet = image::load_from_memory(&base64::decode(&output.image.unwrap()).unwrap()).unwrap();
    assert!(sheet.width() > CELL_SIDE, "{}", sheet.width());
}

#[test]
fn deviations_come_with_values_and_advice() {
    let (engine, folder) = (engine_with(180, "#000000", false), folder_with_reference());
    let text = compared(&engine, folder.path(), json!({"reference": ID, "comp": "Mein Stück"})).unwrap().text;
    for part in ["Format: 180×180", "gleiches Seitenverhältnis", "Phasen je Sekunde: 0,00 statt 1,00", "Helligkeit", "Passt: "] {
        assert!(text.contains(part), "{part} fehlt in\n{text}");
    }
}

#[test]
fn a_long_composition_says_how_much_was_measured() {
    let (engine, folder) = (Engine::start().unwrap(), folder_with_reference());
    engine.call("comp.new".into(), json!({"name": "Lang", "width": 320, "height": 180, "duration": 90, "frameRate": 1})).unwrap();
    let text = compared(&engine, folder.path(), json!({"reference": ID})).unwrap().text;
    assert!(text.contains("320×180, 90,0 s statt") && text.contains("nur die ersten 60,0 s von 90,0 s"), "{text}");
}

#[test]
fn a_cut_off_measurement_gives_no_advice() {
    let (engine, folder) = (engine_with(320, "#ffffff", true), folder_with_reference());
    let entry = cache::find(folder.path(), ID).unwrap();
    let composition = engine.with(|backend| Composition::capture(backend.session().unwrap(), None)).unwrap().recv().unwrap().unwrap();
    let cancel = Arc::new(AtomicBool::new(false));
    let hurried = Job { cancel: &cancel, progress: &|_| {}, budget: std::time::Duration::ZERO };
    assert_eq!(compare(&composition, &entry, &hurried).err().as_deref(), Some(INCOMPLETE));
}

#[test]
fn unknown_references_and_compositions_say_what_to_do() {
    let (engine, folder) = (engine_with(320, "#ffffff", true), folder_with_reference());
    for reference in [json!("ffffffffffff"), json!("0123"), json!(""), json!("../../../../x"), json!(7), Value::Null] {
        let error = compared(&engine, folder.path(), json!({"reference": reference})).unwrap_err();
        assert!(error.contains("render_preview"), "{error}");
    }
    assert!(compared(&engine, folder.path(), json!({"reference": ID, "comp": "Fehlt"})).unwrap_err().contains("get_project"));
}
