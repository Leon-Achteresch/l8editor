use super::*;
use crate::ai::agent::DECLINED;
use crate::studio::lab::Lab;
use serde_json::json;

fn solid(lab: &Lab) -> Value {
    lab.comp("Film", 320, 180, 1.0);
    json!({"id": "layer.newSolid", "params": {"color": "#ff0000"}})
}

fn save_frame(path: &Path) -> Value {
    json!({"id": "comp.saveFrameAs", "params": {"path": path}})
}

#[test]
fn edits_run_without_asking_in_both_modes_and_undo_as_one_step() {
    for approval in [Approval::Ask, Approval::Auto] {
        let mut lab = Lab::new();
        lab.turn.approval = approval;
        let solid = solid(&lab);
        lab.tool("command_run", solid.clone()).unwrap();
        lab.tool("command_run", solid).unwrap();
        lab.tool("add_graphic", json!({"svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 9 9\"><circle cx=\"4\" cy=\"4\" r=\"4\"/></svg>"})).unwrap();
        assert_eq!(lab.undo_steps(), 1);
        assert!(lab.asked.lock().unwrap().is_empty());
    }
}

#[test]
fn a_batch_builds_on_earlier_steps_or_leaves_nothing() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 2.0);
    let steps = |reference: &str| json!({"steps": [{"id": "layer.newText", "params": {"text": "Hallo"}}, {"id": "layer.timing", "params": {"layers": [reference], "in": 1, "out": 2}}]});
    lab.tool("command_batch", steps("$1.layer")).unwrap();
    lab.tool("command_batch", steps("$0.layer")).unwrap();
    let error = lab.tool("command_batch", steps("$7.layer")).unwrap_err();
    assert!(error.contains("step 2"), "{error}");
    let layers = lab.call("comp.info", json!({}))["layers"].as_array().unwrap().clone();
    assert_eq!(layers.len(), 2);
    assert!(layers.iter().all(|layer| layer["in"] == 1.0));
    assert_eq!(lab.undo_steps(), 1);
    assert!(lab.tool("list_fonts", json!({})).unwrap().text.starts_with("Immer vorhanden: Inter"));
}

#[test]
fn working_alone_writes_new_files_only_into_the_project_folder() {
    let mut lab = Lab::new();
    solid(&lab);
    lab.approve = Some(false);
    let inside = lab.videos.path().join("Bild.png");
    lab.tool("command_run", save_frame(&inside)).unwrap();
    assert!(inside.is_file() && lab.asked.lock().unwrap().is_empty());
    assert_eq!(lab.tool("command_run", save_frame(&inside)).unwrap_err(), DECLINED, "replacing a file asks");
    lab.tool("save_project", json!({})).unwrap();
    assert_eq!(lab.asked.lock().unwrap().len(), 1);
    let outside = tempfile::tempdir().unwrap();
    for path in [outside.path().join("a.png"), lab.videos.path().join("../a.png"), PathBuf::from("C:/Windows/a.png"), PathBuf::from("\\\\server\\share\\a.png")] {
        assert!(lab.tool("command_run", save_frame(&path)).is_err(), "{path:?}");
        assert!(!path.exists());
    }
}

#[test]
fn working_alone_still_asks_for_downloads_scripts_and_lasting_settings() {
    let mut lab = Lab::new();
    solid(&lab);
    lab.approve = Some(false);
    let commands = [
        json!({"id": "roto.model.download", "params": {}}),
        json!({"id": "speech.model.download", "params": {"id": "whisper-small"}}),
        json!({"id": "comp.savePreset", "params": {"name": "Meins"}}),
        json!({"id": "prefs.set", "params": {"key": "general.undoLevels", "value": 3}}),
        json!({"id": "edit.purge", "params": {}}),
    ];
    for command in commands {
        let before = lab.asked.lock().unwrap().len();
        assert_eq!(lab.tool("command_run", command.clone()).unwrap_err(), DECLINED, "{command}");
        assert_eq!(lab.asked.lock().unwrap().len(), before + 1, "{command}");
        let batch = json!({"steps": [{"command": "layer.newSolid", "params": {}}, {"command": command["id"], "params": command["params"]}]});
        assert!(lab.tool("command_batch", batch).is_err(), "{command}");
    }
    assert!(lab.tool("run_script", json!({"code": "app.project"})).is_err());
    let style = json!({"name": "Look", "description": "Blau", "instructions": "Palette: blau"});
    assert_eq!(lab.tool("save_style", style.clone()).unwrap_err(), DECLINED);
    lab.approve = Some(true);
    let saved: Value = serde_json::from_str(&lab.tool("save_style", style).unwrap().text).unwrap();
    assert_eq!(saved["name"], "Look");
    assert!(crate::studio::styles::list(&lab.root()).iter().any(|style| style.id == saved["id"] && style.image.is_some()));
}

#[test]
fn a_symlink_does_not_lead_out_of_the_project() {
    let lab = Lab::new();
    solid(&lab);
    let outside = tempfile::tempdir().unwrap();
    let link = lab.videos.path().join("Link");
    #[cfg(windows)]
    let made = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(&link).arg(outside.path()).status().is_ok_and(|status| status.success());
    #[cfg(unix)]
    let made = std::os::unix::fs::symlink(outside.path(), &link).is_ok();
    assert!(made);
    assert!(lab.tool("command_run", save_frame(&link.join("a.png"))).is_err());
    assert!(!outside.path().join("a.png").exists());
}

#[test]
fn unanswered_and_declined_questions_are_told_apart() {
    let mut lab = Lab::new();
    lab.turn.approval = Approval::Ask;
    solid(&lab);
    let path = lab.videos.path().join("Bild.png");
    assert_eq!(lab.tool("command_run", save_frame(&path)).unwrap_err(), DECLINED);
    lab.approve = Some(true);
    lab.tool("command_run", save_frame(&path)).unwrap();
    let asked = lab.asked.lock().unwrap();
    assert!(path.is_file() && asked.iter().all(|request| request.expires_in_ms == 540_000));
}

#[test]
fn a_plan_changes_nothing() {
    let mut lab = Lab::new();
    let solid = solid(&lab);
    lab.turn.plan = true;
    lab.approve = Some(true);
    let refused = [
        ("command_run", solid.clone()),
        ("command_batch", json!({"steps": [solid]})),
        ("set_property", json!({"layer": 1, "path": "transform/opacity", "value": 1})),
        ("render_preview", json!({"path": lab.videos.path().join("a.png")})),
        ("rough_cut", json!({"clips": [{"item": 1}]})),
        ("captions", json!({})),
        ("add_graphic", json!({"svg": "<svg/>"})),
        ("export_video", json!({})),
        ("save_style", json!({"name": "a", "description": "b", "instructions": "c"})),
        ("undo", json!({})),
    ];
    for (name, input) in refused {
        assert_eq!(lab.tool(name, input).unwrap_err(), PLAN_ONLY, "{name}");
    }
    for (name, input) in [("look", json!({"count": 1})), ("get_project", json!({})), ("check_video", json!({})), ("tasks", json!({"tasks": [{"title": "A", "state": "open"}]}))] {
        lab.tool(name, input).unwrap_or_else(|error| panic!("{name}: {error}"));
    }
    assert!(lab.asked.lock().unwrap().is_empty() && lab.undo_steps() == 0);
}

#[test]
fn a_chat_stays_in_its_project() {
    let mut lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    lab.approve = Some(true);
    let other = lab.videos.path().join("Anderes.ecproj");
    let path = json!({"path": other});
    let switches = [
        ("open_project", path.clone()),
        ("save_project", path.clone()),
        ("command_run", json!({"id": "file.newProject"})),
        ("command_run", json!({"id": "file.saveAs", "params": path.to_string()})),
        ("command_batch", json!({"steps": [{"command": "file.open", "params": path}]})),
        ("command_run", json!({"id": "engine.batch", "params": {"steps": [{"command": "file.revert"}]}})),
    ];
    for (name, input) in switches {
        assert_eq!(lab.tool(name, input.clone()).unwrap_err(), ONE_PROJECT, "{input}");
    }
    assert!(!other.exists() && lab.asked.lock().unwrap().is_empty());
}

#[test]
fn a_project_switched_in_between_is_left_alone() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    lab.host(async |host| {
        host.run("get_project", &json!({})).await.unwrap();
        lab.call("file.newProject", json!({}));
        lab.comp("Fremd", 320, 180, 1.0);
        for name in ["command_run", "look", "add_graphic"] {
            assert_eq!(host.run(name, &json!({"id": "layer.newSolid", "svg": ""})).await.unwrap_err(), OTHER_PROJECT, "{name}");
        }
    });
    assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 0);
    let announce = |_: &crate::confirm::ConfirmRequest| Ok(());
    let (confirmations, studio) = (crate::confirm::Confirmations::default(), Studio::default());
    let tools = EngineTools { engine: &lab.engine, confirmations: &confirmations, announce: &announce, changed: &|| {}, undo: None };
    let opened = tauri::async_runtime::block_on(StudioHost::open(&tools, lab.config.path(), &studio, &lab.turn, &|_| {}));
    assert_eq!(opened.err(), Some(NOT_OPEN.to_string()));
}

#[test]
fn missing_speech_support_is_a_clear_answer() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    for name in ["transcript", "captions"] {
        let error = lab.tool(name, json!({})).unwrap_err();
        assert!(error.contains("Sprach") || error.contains("Sprache"), "{name}: {error}");
    }
    let own = json!({"cues": [{"start": 0, "end": 0.9, "text": "Guten Morgen Welt"}], "words": 2, "font": "Inter"});
    let made = lab.tool("captions", own.clone()).unwrap();
    assert!(made.text.contains("2 Gruppen"), "{}", made.text);
    lab.tool("captions", own).unwrap();
    assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 1, "a new call replaces the old captions");
}
