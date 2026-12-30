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
    for id in ["prefs.set", "prefs.reset", "shortcuts.set", "shortcuts.import", "shortcuts.export", "playback.settings.set", "view.assign3dShortcut", "comp.deletePreset", "templates.delete", "templates.saveAs", "roto.model.remove", "face.model.download", "speech.model.download", "speech.model.select", "speech.model.remove", "view.customRgb", "roto.model.download", "edit.purge", "edit.purgeUndo", "jobs.cancel", "renderQueue.stop", "effect.plugins.load"] {
        assert_eq!(tier("command_run", &json!({"id": id})), Ok(Tier::Confirm), "{id}");
    }
}

#[test]
fn looking_beyond_the_project_needs_a_confirmation() {
    let commands = [
        "prefs.get", "shortcuts.list", "playback.settings.get", "mediaBrowser.list", "help.systemInfo", "help.systemReport", "script.settings.get", "cache.diskStats",
        "storage.info", "templates.list", "templates.saveAs", "templates.delete", "anim.effectPresets", "comp.presets", "roto.models", "face.models",
        "contentFill.generate", "layer.newContentAwareFill", "essential.importTemplate", "app.gpuInfo", "render.backend", "view.displayColor", "effect.plugins.list", "newGroup.read",
    ];
    for id in commands {
        assert_eq!(tier("command_run", &json!({"id": id})), Ok(Tier::Confirm), "{id}");
    }
    for id in ["project.summary", "layer.newText", "transition.apply", "footage.missing", "comp.settings", "scene3d.template", "scene3d.make3d", "material.preset", "clip.rippleDelete", "clip.removeSilences", "audio.normalize", "audio.peaks", "speech.transcribe", "speech.models", "color.adjust", "color.compare", "comp.reframe", "text.captionStyle", "motion.apply", "motion.presets", "motion.state", "addon.list", "addon.read", "addon.create", "addon.update"] {
        assert_eq!(tier("command_run", &json!({"id": id})), Ok(Tier::Edit), "{id}");
    }
    let create = |op: &str| tier("command_run", &json!({"id": "layer.create", "params": json!({"op": op}).to_string()}));
    assert_eq!(create("shapesFromVector"), Ok(Tier::Confirm));
    assert_eq!(create("shapesFromText"), Ok(Tier::Edit));
}

#[test]
fn naming_a_file_needs_a_confirmation_in_every_tool() {
    for path in ["C:/Medien/liste.csv", "c:\\Medien\\liste.csv", "/medien/liste.csv", "~/liste.csv", "file:///liste.csv", "luts/../../liste.csv"] {
        let import = json!({"id": "layer.newModel", "params": {"path": path}});
        let calls = [
            ("command_run", import.clone()),
            ("command_run", json!({"id": "layer.newModel", "params": json!({"path": path}).to_string()})),
            ("command_run", json!({"id": "engine.batch", "params": json!({"steps": [import]}).to_string()})),
            ("command_batch", json!({"steps": json!([import]).to_string()})),
            ("command_run", json!({"id": "footage.relink", "params": {"item": 1, "path": path}})),
            ("command_run", json!({"id": "scene3d.model", "params": {"path": path}})),
            ("command_run", json!({"id": "color.adjust", "params": {"layers": [1], "lut": path}})),
            ("command_run", json!({"id": "renderQueue.previewProjectFolders", "params": {"items": [1], "root": path}})),
            ("command_run", json!({"id": "renderQueue.export", "params": {"jobs": [{"outputs": [{"format": "h264", "output": path}]}]}})),
            ("set_property", json!({"layer": 1, "path": "effects/#1/configFile", "value": path})),
            ("add_keyframe", json!({"layer": 1, "path": "effects/#1/configFile", "keys": [{"time": 0, "value": path}]})),
            ("add_effect", json!({"layer": 1, "effect": "ec.color.ociocolorspace", "values": {"configFile": path}})),
        ];
        for (tool, args) in calls {
            assert_eq!(tier(tool, &args), Ok(Tier::Confirm), "{tool} {args}");
        }
    }
    for (tool, args) in [
        ("command_run", json!({"id": "layer.newModel", "params": {"item": 3}})),
        ("command_run", json!({"id": "color.adjust", "params": {"values": {"exposure": 1}, "lut": null}})),
        ("command_run", json!({"id": "layer.setText", "params": {"layer": 1, "text": "Teil 1/2 ... und mehr"}})),
        ("set_property", json!({"layer": 1, "path": "transform/opacity", "expression": "wiggle(2, 5) / 2"})),
    ] {
        assert_eq!(tier(tool, &args), Ok(Tier::Edit), "{tool} {args}");
    }
}

#[test]
fn neither_expressions_nor_step_references_reach_a_file_outside_the_project() {
    let (project, outside) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let present = outside.path().join("geheim.txt");
    std::fs::write(&present, "geheim").unwrap();
    let engine = saved_engine(project.path());
    engine.call("comp.new".into(), json!({"width": 64, "height": 36})).unwrap();
    let free = |tool: &str, args: Value| {
        assert_ne!(tier(tool, &args), Ok(Tier::Confirm), "{tool} {args}");
        call(&engine, tool, &args, false, || {})
    };
    let layer = json_of(free("command_run", json!({"id": "layer.newSolid", "params": {}})).unwrap())["layer"].clone();
    free("add_effect", json!({"layer": layer, "effect": "ec.color.ociocolorspace", "values": {"config": 1}})).unwrap();
    let mut warnings = [present, outside.path().join("fehlt.txt")].map(|path| {
        let expression = format!("'{}' + '{}'", &path.to_string_lossy()[..1], path.to_string_lossy()[1..].replace('\\', "/"));
        let _ = free("set_property", json!({"layer": layer, "path": "effects/#1/configFile", "expression": expression}));
        json_of(free("command_run", json!({"id": "effect.warning", "params": {"layer": layer, "effect": 1}})).unwrap()).to_string()
    });
    assert_eq!(warnings[0], warnings[1]);
    warnings.iter_mut().for_each(|warning| warning.make_ascii_lowercase());
    assert!(!warnings[0].contains("geheim") && !warnings[1].contains("fehlt"), "{warnings:?}");

    for params in [json!({"layer": layer, "path": "effects/#1/configFile", "value": "$1.path"}), json!("$1")] {
        let steps = json!([{"command": "project.summary"}, {"command": "prop.set", "params": params}]);
        let reply = free("batch", json!({"steps": steps})).map(json_of);
        assert!(reply.as_ref().is_err_and(|error| error.contains("`$N` references") || error.contains("names a file")), "{params} {reply:?}");
    }
    let summary = json_of(free("get_project", json!({})).unwrap());
    assert!(summary["renderer"].get("adapter").is_none(), "{summary}");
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
fn a_refusal_is_explained_in_plain_words_but_a_mistake_stays_correctable() {
    let folder = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    let run = |id: &str, params: Value| call(&engine, "command_run", &json!({"id": id, "params": params}), true, || {}).err().unwrap_or_default();
    let import = |path: &Path| run("file.import", json!({"paths": [path.to_string_lossy()]}));
    let existing = outside.path().join("private.mp4");
    std::fs::write(&existing, "x").unwrap();

    assert_eq!(run("file.saveCopy", json!({"path": outside.path().join("copy.ecproj").to_string_lossy()})), NO_WRITING_HERE);
    assert_eq!(import(&existing), NO_READING_HERE);
    assert_eq!(import(&outside.path().join("missing.mp4")), NO_READING_HERE);
    assert_eq!(run("script.run", json!({"code": "1"})), BY_HAND_ONLY);
    assert!(import(Path::new("clip.mp4")).contains("absolute path"));
    assert!(import(&folder.path().join("..").join("clip.mp4")).contains("`..` is not allowed"));
}

#[test]
fn what_would_be_refused_anyway_is_refused_without_asking() {
    let folder = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    let ask = |engine: &Engine, tool: &str, args: Value| tauri::async_runtime::block_on(may_ask(engine, tool, &args)).map(drop);
    let copy = |place: &Path| json!({"id": "file.saveCopy", "params": {"path": place.join("copy.ecproj").to_string_lossy()}});
    let import = |path: &str| json!({"id": "file.import", "params": {"paths": [path]}});

    assert_eq!(ask(&engine, "command_run", copy(folder.path())), Ok(()));
    assert_eq!(ask(&engine, "command_run", copy(outside.path())), Err(NO_WRITING_HERE.into()));
    assert_eq!(ask(&engine, "command_run", import(&outside.path().join("a.mp4").to_string_lossy())), Err(NO_READING_HERE.into()));
    assert!(ask(&engine, "command_run", import("a.mp4")).unwrap_err().contains("absolute path"));
    let steps = json!([{"id": "comp.new"}, copy(outside.path())]);
    assert_eq!(ask(&engine, "command_batch", json!({"steps": steps})), Err(NO_WRITING_HERE.into()));
    assert_eq!(ask(&engine, "command_batch", json!({"steps": steps.to_string()})), Err(NO_WRITING_HERE.into()));
    assert_eq!(ask(&engine, "run_script", json!({"code": "1"})), Err(BY_HAND_ONLY.into()));
    assert_eq!(ask(&engine, "render_frame", json!({"comp": "/Titel", "path": folder.path().join("a.png").to_string_lossy()})), Ok(()));
    for (tool, args) in [("command_run", json!({"id": "prefs.get"})), ("command_run", json!({"id": "file.save"})), ("save_project", json!({})), ("open_project", json!({"new": true}))] {
        assert_eq!(ask(&engine, tool, args.clone()), Ok(()), "{tool} {args}");
    }

    let unsaved = Engine::start().unwrap();
    for (tool, args) in [("command_run", json!({"id": "file.save"})), ("save_project", json!({})), ("command_run", json!({"id": "renderQueue.add"}))] {
        assert_eq!(ask(&unsaved, tool, args.clone()), Err(SAVE_FIRST.into()), "{tool} {args}");
    }
}

#[test]
fn an_unknown_command_is_refused_with_a_hint_instead_of_asking() {
    let engine = Engine::start().unwrap();
    let ask = |tool: &str, args: Value| tauri::async_runtime::block_on(may_ask(&engine, tool, &args)).unwrap_err();
    let wrong = json!({"command": "property.set", "params": {"path": "transform/opacity"}});
    let right = json!({"command": "layer.newSolid", "params": {}});
    let calls = [
        ("command_run", json!({"id": "property.set", "params": {}})),
        ("execute_command", wrong.clone()),
        ("command_batch", json!({"steps": [right, wrong]})),
        ("batch", json!({"steps": json!([right, wrong]).to_string()})),
        ("command_run", json!({"id": "engine.batch", "params": {"steps": [right, wrong]}})),
    ];
    for (tool, args) in calls {
        let error = ask(tool, args.clone());
        assert!(error.contains("`property.set` gibt es nicht") && error.contains("set_property") && error.contains("prop.set"), "{args}: {error}");
    }
    assert!(ask("command_run", json!({"id": "set_property"})).contains("eigenes Werkzeug"));
    assert!(ask("command_run", json!({"id": "renderqueue.start"})).contains("renderQueue."));
    assert!(!ask("command_run", json!({"id": "xyzzy.quux"})).contains("Ähnliche"));
}

#[test]
fn a_composition_from_project_media_is_free_but_queueing_it_still_asks() {
    let id = "file.newCompFromSelection";
    for params in [json!({}), json!({"single": true, "sequence": true}), json!({"addToRenderQueue": false}), json!({"addToRenderQueue": null})] {
        assert_eq!(tier("command_run", &json!({"id": id, "params": params})), Ok(Tier::Edit), "{params}");
    }
    for params in [json!({"addToRenderQueue": true}), json!({"addToRenderQueue": "$1"}), json!({"path": "C:/a.mp4"})] {
        assert_eq!(tier("command_run", &json!({"id": id, "params": params})), Ok(Tier::Confirm), "{params}");
        assert_eq!(tier("command_run", &json!({"id": id, "params": params.to_string()})), Ok(Tier::Confirm), "{params}");
    }
    let engine = Engine::start().unwrap();
    run(&engine, "comp.new", json!({"width": 64, "height": 36})).unwrap();
    let solid = run(&engine, "layer.newSolid", json!({"color": "#ff0000"})).unwrap();
    assert!(solid["layer"].is_number());
    let items = engine.call("project.summary".into(), json!({})).unwrap()["items"].as_array().unwrap().clone();
    let media = items.iter().find(|item| item["type"] == "Solid").unwrap()["id"].clone();
    run(&engine, "project.select", json!({"items": [media]})).unwrap();
    let before = engine.call("project.summary".into(), json!({})).unwrap();
    run(&engine, id, json!({})).unwrap();
    engine.call("edit.undo".into(), json!({})).unwrap();
    let after = engine.call("project.summary".into(), json!({})).unwrap();
    assert_eq!((&after["items"], &after["undo"]), (&before["items"], &before["undo"]));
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

fn free(engine: &Engine, tool: &str, args: Value) -> Result<Value, String> {
    assert_ne!(tier(tool, &args), Ok(Tier::Confirm), "{tool} {args}");
    call(engine, tool, &args, false, || {}).map(json_of)
}

fn run(engine: &Engine, id: &str, params: Value) -> Result<Value, String> {
    free(engine, "command_run", json!({"id": id, "params": params}))
}

fn pixel(engine: &Engine) -> [u8; 4] {
    match call(engine, "render_preview", &json!({}), false, || {}).unwrap() {
        Reply::Image { png, .. } => image::load_from_memory(&png).unwrap().to_rgba8().get_pixel(8, 8).0,
        Reply::Json(value) => panic!("{value}"),
    }
}

fn picture(path: &Path, color: [u8; 4]) {
    image::RgbaImage::from_pixel(16, 16, image::Rgba(color)).save(path).unwrap();
}

#[test]
fn every_free_command_was_sorted_by_hand() {
    use std::collections::BTreeSet;
    let engine = Engine::start().unwrap();
    let list = free(&engine, "list_commands", json!({"compact": true})).unwrap();
    let ids = list.as_array().unwrap().iter().filter_map(|command| command["id"].as_str());
    let free: BTreeSet<&str> = ids.filter(|id| tier("command_run", &json!({"id": id})) != Ok(Tier::Confirm)).collect();
    let sorted: BTreeSet<&str> = include_str!("agent_free_commands.txt").lines().collect();
    let (new, gone): (Vec<_>, Vec<_>) = (free.difference(&sorted).collect(), sorted.difference(&free).collect());
    assert!(new.is_empty() && gone.is_empty(), "read the implementation, then list it or let it ask. New: {new:?}, gone: {gone:?}");
    let without_one: BTreeSet<&str> = sorted.iter().copied().filter(|id| *id != "color.adjust").collect();
    assert_eq!(free.difference(&without_one).collect::<Vec<_>>(), [&"color.adjust"]);
}

#[test]
fn a_typed_color_config_reaches_no_file_outside_the_project() {
    let (project, outside) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    std::fs::write(outside.path().join("eins.spimtx"), "0.5 0 0 0 0 0.5 0 0 0 0 0.5 0").unwrap();
    std::fs::write(outside.path().join("zwei.spimtx"), "0.1 0 0 0 0 0.1 0 0 0 0 0.1 0").unwrap();
    let engine = saved_engine(project.path());
    run(&engine, "comp.new", json!({"width": 16, "height": 16})).unwrap();
    let layer = run(&engine, "layer.newSolid", json!({"color": "#ffffff"})).unwrap()["layer"].clone();
    let mut seen = vec![];
    for name in ["eins.spimtx", "zwei.spimtx", "fehlt.spimtx"] {
        let file = outside.path().join(name).to_string_lossy().replace('\\', "/");
        let config = format!(
            "ocio_profile_version: 1\nroles:\n  default: raw\ncolorspaces:\n  - !<ColorSpace>\n    name: raw\n  - !<ColorSpace>\n    name: ziel\n    from_reference: !<FileTransform> {{src: \"{file}\"}}\n"
        );
        let values = json!({"config": 1, "configFile": config, "sourceName": "raw", "destinationName": "ziel"});
        free(&engine, "add_effect", json!({"layer": layer, "effect": "ec.color.ociocolorspace", "values": values})).unwrap();
        let warning = run(&engine, "effect.warning", json!({"layer": layer, "effect": 1})).unwrap()["warning"].clone();
        seen.push((pixel(&engine), warning));
        run(&engine, "effect.removeAll", json!({"layers": [layer]})).unwrap();
    }
    assert_eq!(seen[0].0, seen[2].0, "content of a file outside changed the picture");
    assert_eq!(seen[0].1.is_null(), seen[2].1.is_null(), "existence of a file outside is told");
}

#[test]
fn an_imported_template_follows_only_paths_a_project_may_follow() {
    let (project, outside) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let shot = outside.path().join("ein-langer-dateiname-fuer-den-tausch.png");
    picture(&shot, [255, 0, 0, 255]);
    let engine = saved_engine(project.path());
    engine.call("comp.new".into(), json!({"width": 16, "height": 16})).unwrap();
    engine.call("file.import".into(), json!({"paths": [shot.to_string_lossy()]})).unwrap();
    let summary = engine.call("project.summary".into(), json!({})).unwrap();
    let item = summary["items"].as_array().unwrap().iter().find(|item| item["name"].as_str().is_some_and(|name| name.starts_with("ein-langer"))).unwrap()["id"].clone();
    let layer = engine.call("layer.addItem".into(), json!({"item": item})).unwrap()["layer"].clone();
    engine.call("essential.addProperty".into(), json!({"layer": layer, "path": "transform/opacity"})).unwrap();
    std::fs::remove_file(&shot).unwrap();
    let template = project.path().join("fremd.ectemplate");
    engine.call("essential.exportTemplate".into(), json!({"path": template.to_string_lossy()})).unwrap();
    let stored = json!(shot.to_string_lossy()).to_string();
    let stored = &stored[1..stored.len() - 1];
    let start = "//127.0.0.1/";
    let share = format!("{start}{}/x.png", "a".repeat(stored.len() - start.len() - 6));
    let bytes = std::fs::read(&template).unwrap();
    let at = bytes.windows(stored.len()).position(|part| part == stored.as_bytes()).expect("path in template");
    let mut patched = bytes.clone();
    patched[at..at + stored.len()].copy_from_slice(share.as_bytes());
    std::fs::write(&template, patched).unwrap();
    let args = json!({"id": "essential.importTemplate", "params": {"path": template.to_string_lossy(), "addToComp": false}});
    assert_eq!(tier("command_run", &args), Ok(Tier::Confirm));
    call(&engine, "command_run", &args, true, || {}).unwrap();
    let wanted = share.clone();
    let followed = engine.with(move |backend| backend.session().unwrap().stored_path(&wanted).map_err(|why| why.to_string())).unwrap().recv().unwrap();
    assert!(followed.is_err(), "a template points the app at a network share");
}

#[test]
fn a_confirmed_project_import_widens_reading_but_every_named_file_still_asks() {
    let (project, outside) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let (shot, secret) = (outside.path().join("bild.png"), outside.path().join("geheim.csv"));
    picture(&shot, [0, 255, 0, 255]);
    std::fs::write(&secret, "a,b\n1,2\n").unwrap();
    let other = Engine::start().unwrap();
    other.call("file.import".into(), json!({"paths": [shot.to_string_lossy()]})).unwrap();
    let foreign = project.path().join("fremd.ecproj");
    other.call("file.saveAs".into(), json!({"path": foreign.to_string_lossy()})).unwrap();
    let engine = saved_engine(project.path());
    let readable = |engine: &Engine| {
        let path = secret.to_string_lossy().into_owned();
        engine.with(move |backend| confinement(backend.session().unwrap()).unwrap().check(&path, l8engine_automation::confine::Access::Read).is_ok()).unwrap().recv().unwrap()
    };
    let before = readable(&engine);
    call(&engine, "command_run", &json!({"id": "file.importProject", "params": {"path": foreign.to_string_lossy()}}), true, || {}).unwrap();
    let after = readable(&engine);
    assert!(!before && after);
    for id in ["file.import", "essential.templateInfo", "view.importGuides", "keys.rpfCameraImport", "footage.relink", "layer.newModel", "anim.applyPreset"] {
        assert_eq!(tier("command_run", &json!({"id": id, "params": {"path": secret.to_string_lossy()}})), Ok(Tier::Confirm), "{id}");
        if tier("command_run", &json!({"id": id})) != Ok(Tier::Confirm) {
            let relative = run(&engine, id, json!({"path": "geheim.csv"}));
            assert!(relative.as_ref().is_err_and(|error| error.contains("absolute path")), "{id} {relative:?}");
        }
    }
}

#[test]
fn allowing_a_network_folder_is_out_of_reach_for_tools() {
    let engine = Engine::start().unwrap();
    let args = json!({"id": "l8.allowMediaFolder", "params": {"folder": "x"}});
    assert_eq!(tier("command_run", &args), Ok(Tier::Confirm));
    assert!(call(&engine, "command_run", &args, true, || {}).map(json_of).unwrap_err().contains("unknown command"));
}

#[test]
fn unusual_spellings_of_a_full_path_are_recognised() {
    for path in ["\u{a0}C:/a.cube", "\tC:/a.cube", "c:a.cube", "\\\\?\\C:\\a.cube", "//server/a/b", "FILE:///C:/a", "a/..", "..\\a", "~"] {
        assert!(names_files(&json!({"value": path})), "{path:?}");
    }
}

#[test]
fn a_refused_media_path_of_an_opened_project_is_left_alone() {
    let (project, outside) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let (shot, secret) = (outside.path().join("bild.png"), outside.path().join("geheim.txt"));
    picture(&shot, [0, 0, 255, 255]);
    std::fs::write(&secret, "geheim").unwrap();
    let refused = format!(r"\\.\{}", shot.to_string_lossy());
    let other = Engine::start().unwrap();
    other.call("file.import".into(), json!({"paths": [shot.to_string_lossy()]})).unwrap();
    let foreign = project.path().join("fremd.ecproj");
    other.call("file.saveAs".into(), json!({"path": foreign.to_string_lossy()})).unwrap();
    let text = std::fs::read_to_string(&foreign).unwrap();
    let mut document: Value = serde_json::from_str(&text).unwrap();
    fn patch(value: &mut Value, to: &str, count: &mut usize) {
        match value {
            Value::String(text) if text.ends_with("bild.png") && text.len() > 8 => {
                *text = to.into();
                *count += 1;
            }
            Value::Array(list) => list.iter_mut().for_each(|value| patch(value, to, count)),
            Value::Object(map) => map.values_mut().for_each(|value| patch(value, to, count)),
            _ => {}
        }
    }
    let mut count = 0;
    patch(&mut document, &refused, &mut count);
    std::fs::write(&foreign, document.to_string()).unwrap();
    let engine = Engine::start().unwrap();
    engine.call("file.open".into(), json!({"path": foreign.to_string_lossy()})).unwrap();
    let (wanted, file) = (refused.clone(), secret.to_string_lossy().into_owned());
    let (followed, readable) = engine
        .with(move |backend| {
            let session = backend.session().unwrap();
            (session.stored_path(&wanted).map_err(|why| why.to_string()), confinement(session).unwrap().check(&file, l8engine_automation::confine::Access::Read).is_ok())
        })
        .unwrap()
        .recv()
        .unwrap();
    assert!(count > 0 && followed.is_err(), "the path must be refused for this test");
    assert!(!readable, "the folder of a refused path was looked up and opened for reading");
}
