use super::*;
use serde_json::json;
use std::cell::Cell;

fn json_of(reply: Reply) -> Value {
    match reply {
        Reply::Json(value) => value,
        Reply::Image { info, .. } => info,
    }
}

fn saved_engine(folder: &Path) -> Engine {
    let engine = Engine::start().unwrap();
    let path = folder.join("project.ecproj");
    engine
        .call("file.saveAs".into(), json!({"path": path.to_string_lossy()}))
        .unwrap();
    engine
}

#[test]
fn tiers_follow_what_a_tool_can_undo() {
    assert_eq!(tier("get_project", &json!({})), Ok(Tier::Read));
    assert_eq!(tier("render_preview", &json!({})), Ok(Tier::Read));
    assert_eq!(tier("set_property", &json!({})), Ok(Tier::Edit));
    assert_eq!(tier("command_run", &json!({"id": "comp.new"})), Ok(Tier::Edit));
    assert_eq!(tier("save_project", &json!({})), Ok(Tier::Confirm));
    assert_eq!(tier("open_project", &json!({"new": true})), Ok(Tier::Confirm));
    assert_eq!(tier("run_script", &json!({"code": "1"})), Ok(Tier::Confirm));
    assert_eq!(tier("render_frame", &json!({})), Ok(Tier::Edit));
    assert_eq!(tier("render_frame", &json!({"path": "/tmp/a.png"})), Ok(Tier::Confirm));
    assert_eq!(tier("command_run", &json!({"id": "file.import"})), Ok(Tier::Confirm));
    for command in ["comp.saveFrameAs", "anim.saveEffectValues", "variants.queue", "renderQueue.export", "contentFill.generate", "essential.importTemplate"] {
        assert_eq!(tier("execute_command", &json!({"command": command})), Ok(Tier::Confirm), "{command}");
    }
    assert_eq!(
        tier("command_batch", &json!({"steps": [{"id": "comp.new"}, {"id": "renderQueue.render"}]})),
        Ok(Tier::Confirm)
    );
    assert_eq!(
        tier(
            "command_run",
            &json!({"id": "engine.batch", "params": {"steps": [{"command": "file.save"}]}})
        ),
        Ok(Tier::Confirm)
    );
}

#[test]
fn a_reading_tool_that_changes_something_through_a_parameter_is_no_longer_reading() {
    assert_eq!(tier("history", &json!({})), Ok(Tier::Read));
    assert_eq!(tier("history", &json!({"goto": null})), Ok(Tier::Read));
    for goto in [json!(0), json!("0"), json!("state-id")] {
        assert_eq!(tier("history", &json!({"goto": goto})), Ok(Tier::Edit), "{goto}");
    }
    let folder = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    engine.call("comp.new".into(), json!({"width": 64, "height": 36})).unwrap();
    let frame = folder.path().join("frame.png");
    assert!(call(&engine, "render_preview", &json!({"path": frame.to_string_lossy()}), false, || {}).is_err());
    assert!(!frame.exists());
}

#[test]
fn reading_tools_take_only_parameters_known_to_change_nothing() {
    const HARMLESS: &[&str] = &[
        "command", "comp", "compact", "depth", "enabled_only", "filter", "flat", "id", "layer", "max_side", "path", "query", "rescan", "schemas", "time",
        "transparent", "variable",
    ];
    for name in READ_TOOLS {
        let schema = tools::find(name).unwrap().input_schema();
        for key in schema["properties"].as_object().unwrap().keys().filter(|key| !HARMLESS.contains(&key.as_str())) {
            assert_ne!(tier(name, &json!({key.as_str(): 1})), Ok(Tier::Read), "`{name}` with `{key}`");
        }
    }
}

#[test]
fn lasting_settings_need_a_confirmation() {
    for id in ["prefs.set", "prefs.reset", "shortcuts.set", "shortcuts.import", "shortcuts.export", "playback.settings.set", "view.assign3dShortcut", "comp.deletePreset", "templates.delete", "templates.saveAs", "roto.model.remove", "face.model.download", "view.customRgb", "roto.model.download"] {
        assert_eq!(tier("command_run", &json!({"id": id})), Ok(Tier::Confirm), "{id}");
    }
}

#[test]
fn looking_beyond_the_project_needs_a_confirmation() {
    let commands = [
        "prefs.get", "shortcuts.list", "playback.settings.get", "mediaBrowser.list", "help.systemInfo", "help.systemReport", "script.settings.get", "cache.diskStats",
        "storage.info", "templates.list", "templates.saveAs", "templates.delete", "anim.effectPresets", "comp.presets", "roto.models", "face.models",
        "contentFill.generate", "layer.newContentAwareFill", "essential.importTemplate", "app.gpuInfo", "newGroup.read",
    ];
    for id in commands {
        assert_eq!(tier("command_run", &json!({"id": id})), Ok(Tier::Confirm), "{id}");
    }
    for id in ["project.summary", "layer.newText", "transition.apply", "footage.missing", "comp.settings"] {
        assert_eq!(tier("command_run", &json!({"id": id})), Ok(Tier::Edit), "{id}");
    }
    let create = |op: &str| tier("command_run", &json!({"id": "layer.create", "params": json!({"op": op}).to_string()}));
    assert_eq!(create("shapesFromVector"), Ok(Tier::Confirm));
    assert_eq!(create("shapesFromText"), Ok(Tier::Edit));
}

#[test]
fn every_project_group_exists_in_the_engine() {
    let engine = Engine::start().unwrap();
    let list = json_of(call(&engine, "list_commands", &json!({"compact": true}), false, || {}).unwrap());
    let ids: std::collections::BTreeSet<String> = list.as_array().unwrap().iter().filter_map(|command| Some(command["id"].as_str()?.split('.').next()?.to_string())).collect();
    let unknown: Vec<&&str> = PROJECT_GROUPS.iter().filter(|group| !ids.contains(**group)).collect();
    assert!(unknown.is_empty(), "{unknown:?}");
}

#[test]
fn a_confirmation_cannot_be_avoided_by_how_the_call_is_written() {
    let steps = json!([{"command": "roto.model.download", "params": {"id": "mobilesam"}}]);
    let batch = json!({"steps": steps});
    let calls = [
        ("command_run", json!({"id": "engine.batch", "params": batch.to_string()})),
        ("execute_command", json!({"command": null, "id": "file.save"})),
        ("command_batch", json!({"steps": [{"command": null, "id": "file.save"}]})),
        ("command_batch", json!({"steps": [{"id": "engine.batch", "params": batch.to_string()}]})),
        ("batch", json!({"steps": steps.to_string()})),
    ];
    for (tool, args) in calls {
        assert_eq!(tier(tool, &args), Ok(Tier::Confirm), "{tool} {args}");
    }
    assert_eq!(tier("command_run", &json!({"id": "comp.new", "params": "{\"name\":\"file.save\"}"})), Ok(Tier::Edit));
    assert_eq!(tier("batch", &json!({"steps": "kein JSON"})), Ok(Tier::Edit));
}

#[test]
fn tools_that_drive_the_window_or_control_channel_are_blocked() {
    for name in ["control", "script_ui", "ui_click", "ui_inspect", "screenshot"] {
        assert!(tier(name, &json!({})).is_err(), "{name}");
    }
    assert!(tier("no_such_tool", &json!({})).is_err());
    let engine = Engine::start().unwrap();
    let changed = Cell::new(false);
    assert!(call(&engine, "control", &json!({}), true, || changed.set(true)).is_err());
    assert!(!changed.get());
}

#[test]
fn reading_runs_without_announcing_a_change() {
    let engine = Engine::start().unwrap();
    let changed = Cell::new(false);
    let project = json_of(call(&engine, "get_project", &json!({}), false, || changed.set(true)).unwrap());
    assert!(project.get("items").is_some());
    assert!(!changed.get());
}

#[test]
fn an_edit_changes_the_live_session_and_announces_it() {
    let engine = Engine::start().unwrap();
    let changed = Cell::new(false);
    call(
        &engine,
        "command_run",
        &json!({"id": "comp.new", "params": {"name": "Agent", "width": 64, "height": 36}}),
        false,
        || changed.set(true),
    )
    .unwrap();
    assert!(changed.get());
    let summary = engine.call("project.summary".into(), json!({})).unwrap();
    assert!(summary.to_string().contains("Agent"));
}

#[test]
fn a_confirm_tool_runs_only_once_confirmed() {
    let folder = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    engine
        .call("comp.new".into(), json!({"width": 64, "height": 36}))
        .unwrap();
    let changed = Cell::new(false);
    assert!(call(&engine, "save_project", &json!({}), false, || changed.set(true)).is_err());
    assert!(!changed.get());
    let saved = json_of(call(&engine, "save_project", &json!({}), true, || changed.set(true)).unwrap());
    assert_eq!(saved["dirty"], json!(false));
    assert!(changed.get());
}

#[test]
fn a_path_outside_the_project_folder_is_refused_and_the_editor_stays_unconfined() {
    let folder = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    engine
        .call("comp.new".into(), json!({"width": 64, "height": 36}))
        .unwrap();
    let target = outside.path().join("frame.png");
    let refused = call(
        &engine,
        "render_frame",
        &json!({"path": target.to_string_lossy()}),
        true,
        || {},
    );
    assert!(refused.is_err());
    assert!(!target.exists());
    let inside = folder.path().join("frame.png");
    call(&engine, "render_frame", &json!({"path": inside.to_string_lossy()}), true, || {}).unwrap();
    assert!(inside.exists());
    let copy = outside.path().join("copy.ecproj");
    engine
        .call("file.saveCopy".into(), json!({"path": copy.to_string_lossy()}))
        .unwrap();
    assert!(copy.exists());
}

#[test]
fn an_unsaved_project_may_write_nowhere() {
    let session = l8engine_host::session();
    let confinement = confinement(&session).unwrap();
    let temp = std::env::temp_dir().join("l8editor-agent.png");
    assert!(confinement
        .check(&temp.to_string_lossy(), l8engine_automation::confine::Access::Write)
        .is_err());
}
