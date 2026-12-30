use super::*;
use crate::studio::versions;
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
fn an_answer_in_the_background_is_saved_only_at_its_end() {
    let mut lab = Lab::new();
    let solid = solid(&lab);
    lab.turn.place = Place::Background;
    let save = json!({"id": "file.save", "params": {}});
    let batch = json!({"steps": [solid.clone(), save]});
    for (tool, input) in [("save_project", json!({})), ("command_run", save.clone()), ("command_batch", batch)] {
        assert_eq!(lab.tool(tool, input).unwrap_err(), SAVES_ITSELF, "{tool}");
    }
    lab.tool("command_run", solid).unwrap();
    lab.turn.place = Place::App;
    lab.tool("command_run", save).unwrap();
}

#[test]
fn working_alone_still_asks_for_downloads_scripts_and_lasting_settings() {
    let mut lab = Lab::new();
    solid(&lab);
    lab.approve = Some(false);
    let commands = [
        json!({"id": "roto.model.download", "params": {}}),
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
    let hidden = json!({"command": "engine.batch", "params": {"steps": [solid.clone()]}});
    for name in ["get_project", "get_comp", "get_layer", "command_list", "list_commands", "describe_command", "doc_inspect", "look", "check_video", "tasks"] {
        let _ = lab.tool(name, hidden.clone());
        assert_eq!(lab.undo_steps(), 0, "{name}");
    }
    let refused = [
        ("command_run", hidden),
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
        ("command_run", json!({"id": "templates.create", "params": {"id": "blank"}})),
        ("command_batch", json!({"steps": [{"command": "templates.create", "params": {}}]})),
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
    let (confirmations, studio, memory) = (crate::confirm::Confirmations::default(), Studio::default(), Memory::default());
    let tools = EngineTools { engine: &lab.engine, confirmations: &confirmations, announce: &announce, changed: &|| {}, undo: None };
    let opened = tauri::async_runtime::block_on(StudioHost::open(&tools, lab.config.path(), (&studio, &memory), &lab.turn, &|_| {}));
    assert_eq!(opened.err(), Some(NOT_OPEN.to_string()));
}

#[test]
fn a_missing_speech_model_ends_the_work_of_this_answer() {
    for (name, input) in [("transcript", true), ("captions", true), ("command_run", false), ("command_batch", false)] {
        let lab = Lab::new();
        let item = lab.video("Stumm", 320, 180, 1.0);
        let sound = lab.videos.path().join("Ton.wav");
        std::fs::write(&sound, crate::studio::lab::beats(0.5)).unwrap();
        let sound = lab.call("file.import", json!({"paths": [sound]}))["items"][0].clone();
        lab.comp("Film", 320, 180, 1.0);
        lab.call("layer.addItem", json!({"item": sound, "time": 0}));
        let download = json!({"id": "speech.model.download", "params": {"id": "whisper-small"}});
        let input = match (name, input) {
            (_, true) => json!({}),
            ("command_run", _) => download,
            _ => json!({"steps": [download]}),
        };
        assert_eq!(lab.tool(name, input).unwrap_err(), SPEECH_MODEL_MISSING, "{name}");
        assert_eq!(lab.tool("rough_cut", json!({"clips": [{"item": item}]})).unwrap_err(), SPEECH_MODEL_MISSING);
        lab.tool("tasks", json!({"tasks": [{"title": "Schneiden", "state": "open"}]})).unwrap();
        assert!(lab.asked.lock().unwrap().is_empty());
    }
}

fn selected(lab: &Lab) -> Vec<u64> {
    lab.engine.with(|backend| backend.session().unwrap().state.selected_layers.iter().map(|id| id.0).collect()).unwrap().recv().unwrap()
}

#[test]
fn the_selection_of_the_ai_goes_and_the_one_of_the_user_stays() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    let release = || tauri::async_runtime::block_on(lab.memory.settle(&lab.engine));
    let text = json!({"id": "layer.newText", "params": {"text": "Hallo"}});
    lab.tool("command_run", text.clone()).unwrap();
    assert_eq!(selected(&lab).len(), 1);
    assert!(release() && selected(&lab).is_empty());
    let own = lab.call("layer.newSolid", json!({}))["layer"].as_u64().unwrap();
    lab.tool("look", json!({"count": 1})).unwrap();
    assert!(!release() && selected(&lab) == [own]);
    lab.tool("command_run", text.clone()).unwrap();
    lab.tool("command_run", text.clone()).unwrap();
    assert!(release() && selected(&lab) == [own], "the layers the user had selected come back");
    lab.tool("command_run", text).unwrap();
    let chosen = lab.call("layer.newSolid", json!({}))["layer"].as_u64().unwrap();
    assert!(!release() && selected(&lab) == [chosen], "a choice made during the answer stays");
}

#[test]
fn an_old_task_list_is_mentioned() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    lab.tool("tasks", json!({"tasks": [{"title": "Bauen", "state": "active"}]})).unwrap();
    let texts: Vec<String> = (0..9).map(|_| lab.tool("command_run", json!({"id": "layer.newNull"})).unwrap().text).collect();
    assert_eq!(texts.iter().position(|text| text.contains("mit tasks abhaken")), Some(7));
}

#[test]
fn own_captions_need_no_speech_model() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    let own = json!({"cues": [{"start": 0, "end": 0.9, "text": "Guten Morgen Welt"}], "words": 2, "font": "Inter"});
    let made = lab.tool("captions", own.clone()).unwrap();
    assert!(made.text.contains("2 Gruppen"), "{}", made.text);
    lab.tool("captions", own).unwrap();
    assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 1, "a new call replaces the old captions");
}

fn export(outputs: &[(&str, PathBuf)]) -> Value {
    let outputs: Vec<Value> = outputs.iter().map(|(format, path)| json!({"format": format, "output": path})).collect();
    json!({"id": "renderQueue.export", "params": {"outputs": outputs, "wait": true}})
}

#[test]
fn an_export_that_would_replace_a_file_always_asks() {
    let mut lab = Lab::new();
    solid(&lab);
    lab.approve = Some(false);
    let place = |name: &str| lab.videos.path().join(name);
    std::fs::write(place("Film.mp4"), "alt").unwrap();
    std::fs::write(place("Bild_00003.png"), "alt").unwrap();
    let risky = [
        export(&[("h264", place("Film"))]),
        export(&[("h264", place("Film.mov"))]),
        export(&[("h264", place("Film.mp4.ecproj"))]),
        export(&[("gif", place("Neu.gif")), ("h264", place("Film.mp4"))]),
        export(&[("png", place("Bild_[#####].png"))]),
        json!({"id": "renderQueue.export", "params": {"jobs": [export(&[("h264", place("Neu.mp4"))])["params"], export(&[("h264", place("Film"))])["params"]]}}),
    ];
    for command in risky {
        let before = lab.asked.lock().unwrap().len();
        assert_eq!(lab.tool("command_run", command.clone()).unwrap_err(), DECLINED, "{command}");
        assert_eq!(lab.asked.lock().unwrap().len(), before + 1, "{command}");
        let batch = json!({"steps": [{"command": "layer.newNull", "params": {}}, command]});
        assert_eq!(lab.tool("command_batch", batch).unwrap_err(), DECLINED);
    }
    assert_eq!((std::fs::read(place("Film.mp4")).unwrap(), std::fs::read(place("Bild_00003.png")).unwrap()), (b"alt".to_vec(), b"alt".to_vec()));
    let asked = lab.asked.lock().unwrap().len();
    lab.tool("command_run", export(&[("h264", place("Neu"))])).unwrap();
    assert!(place("Neu.mp4").is_file() && lab.asked.lock().unwrap().len() == asked, "a new file needs no question");
}

#[cfg(windows)]
const LOOKED_UP: Duration = Duration::from_secs(15);

#[cfg(windows)]
#[test]
fn a_foreign_path_is_refused_before_anything_contacts_it() {
    use tokio::net::windows::named_pipe::ServerOptions;
    for approval in [Approval::Ask, Approval::Auto] {
        let mut lab = Lab::new();
        solid(&lab);
        lab.turn.approval = approval;
        lab.approve = Some(true);
        lab.host(async |host| {
            let pipe = format!(r"\\.\pipe\l8-studio-{}-{approval:?}", std::process::id());
            let server = ServerOptions::new().create(&pipe).unwrap();
            for path in [pipe.clone(), pipe.replace(r"\\.\", r"\\localhost\"), pipe.replace('\\', "/"), r"\\192.0.2.1\share\a.png".to_string()] {
                let begun = std::time::Instant::now();
                let calls = [
                    ("command_run", save_frame(Path::new(&path))),
                    ("command_run", json!({"id": "file.save", "params": {"path": path}})),
                    ("command_run", json!({"id": "file.import", "params": {"paths": [path]}})),
                    ("command_run", export(&[("h264", PathBuf::from(&path))])),
                    ("command_run", json!({"id": "mediaBrowser.fileInfo", "params": {"path": path}})),
                    ("command_batch", json!({"steps": [save_frame(Path::new(&path))]})),
                    ("save_project", json!({"path": path})),
                    ("render_preview", json!({"path": path})),
                ];
                for (name, input) in calls {
                    assert!(host.run(name, &input).await.is_err(), "{name} {input}");
                }
                assert!(begun.elapsed() < LOOKED_UP, "{path} was looked up");
            }
            assert!(tokio::time::timeout(Duration::from_millis(300), server.connect()).await.is_err(), "the pipe was opened");
        });
        assert!(lab.asked.lock().unwrap().is_empty());
    }
}

fn kept(lab: &Lab) -> Vec<crate::studio::types::Version> {
    versions::list(&threads::folder(&lab.root(), "chat").unwrap()).unwrap()
}

#[test]
fn the_untouched_project_is_kept_before_the_first_change() {
    let mut lab = Lab::new();
    lab.memory = Memory::after(1);
    lab.comp("Original", 320, 180, 1.0);
    lab.tool("look", json!({"count": 1})).unwrap();
    assert!(kept(&lab).is_empty(), "looking keeps nothing");
    let text = json!({"id": "layer.newText", "params": {"text": "Neu"}});
    lab.tool("command_run", text.clone()).unwrap();
    lab.tool("command_run", text).unwrap();
    let first = kept(&lab);
    assert_eq!(first.iter().map(|version| (version.number, version.end)).collect::<Vec<_>>(), [(0, 1)]);
    let made = versions::create(&lab.engine, &lab.root(), "chat", 2).unwrap().unwrap();
    assert_eq!(made.number, 1);
    versions::restore(&lab.engine, &lab.root(), "chat", &first[0].id).unwrap();
    assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 0);
}

#[test]
fn hand_edits_between_two_answers_are_kept_before_the_next_change() {
    let mut lab = Lab::new();
    let answer = |lab: &mut Lab, asked: u64| {
        lab.memory = Memory::after(asked);
        lab.tool("command_run", json!({"id": "layer.newText", "params": {"text": "KI"}})).unwrap();
        versions::create(&lab.engine, &lab.root(), "chat", asked + 1).unwrap()
    };
    lab.comp("Film", 320, 180, 1.0);
    answer(&mut lab, 1);
    answer(&mut lab, 3);
    lab.call("file.newProject", json!({}));
    lab.call("file.open", json!({"path": lab.project()}));
    answer(&mut lab, 5);
    let numbers = |lab: &Lab| kept(lab).iter().map(|version| (version.number, version.end)).collect::<Vec<_>>();
    assert_eq!(numbers(&lab), [(0, 1), (1, 2), (2, 4), (3, 6)], "nothing was edited by hand");
    lab.call("layer.newText", json!({"text": "Von Hand"}));
    answer(&mut lab, 7);
    assert_eq!(numbers(&lab)[4..], [(4, 6), (5, 8)]);
    versions::restore(&lab.engine, &lab.root(), "chat", &kept(&lab)[4].id).unwrap();
    assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 4, "three answers and the edit by hand");
}

#[test]
fn a_refused_answer_leaves_the_view_of_another_project_alone() {
    let lab = Lab::new();
    lab.call("file.newProject", json!({}));
    let scene = lab.comp("Fremde Szene", 320, 180, 1.0);
    lab.comp("Fremder Film", 320, 180, 1.0);
    lab.call("layer.addItem", json!({"item": scene, "time": 0}));
    lab.call("comp.open", json!({"comp": scene}));
    let (confirmations, studio) = (crate::confirm::Confirmations::default(), Studio::default());
    let tools = EngineTools { engine: &lab.engine, confirmations: &confirmations, announce: &|_| Ok(()), changed: &|| {}, undo: None };
    let opened = tauri::async_runtime::block_on(StudioHost::open(&tools, lab.config.path(), (&studio, &lab.memory), &lab.turn, &|_| {}));
    assert_eq!(opened.err(), Some(NOT_OPEN.to_string()));
    assert!(!tauri::async_runtime::block_on(lab.memory.settle(&lab.engine)));
    assert_eq!(lab.call("comp.info", json!({}))["name"], "Fremde Szene");
}

#[test]
fn without_a_kept_original_nothing_is_changed() {
    let lab = Lab::new();
    lab.comp("Original", 320, 180, 1.0);
    std::fs::write(threads::folder(&lab.root(), "chat").unwrap().join("versions"), "im Weg").unwrap();
    assert!(lab.tool("command_run", json!({"id": "layer.newNull"})).is_err());
    assert!(lab.tool("add_graphic", json!({"svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 9 9\"><circle cx=\"4\" cy=\"4\" r=\"4\"/></svg>"})).is_err());
    assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 0);
}

#[test]
fn a_change_saved_by_hand_during_the_answer_is_still_a_version() {
    let mut lab = Lab::new();
    lab.tool("command_run", json!({"id": "comp.new", "params": {"name": "Film", "duration": 1}})).unwrap();
    lab.call("file.save", json!({}));
    assert_eq!(versions::create(&lab.engine, &lab.root(), "chat", 2).unwrap().unwrap().number, 1);
    assert_eq!(versions::create(&lab.engine, &lab.root(), "chat", 4).unwrap(), None);
    lab.memory = Memory::default();
    lab.tool("save_project", json!({})).unwrap();
    assert_eq!(versions::create(&lab.engine, &lab.root(), "chat", 6).unwrap(), None);
}

#[test]
fn an_approval_counts_only_for_the_project_it_was_asked_in() {
    let mut lab = Lab::new();
    lab.turn.approval = Approval::Ask;
    solid(&lab);
    lab.approve = Some(true);
    lab.meanwhile = Some(|lab| {
        lab.call("file.newProject", json!({}));
        lab.comp("Fremd", 320, 180, 1.0);
        lab.call("layer.newText", json!({"text": "Fremd"}));
    });
    let path = lab.videos.path().join("Bild.png");
    let calls = [("command_run", save_frame(&path)), ("export_video", json!({"name": "Film"}))];
    for (name, input) in calls {
        assert_eq!(lab.tool(name, input).unwrap_err(), OTHER_PROJECT, "{name}");
        lab.call("file.open", json!({"path": lab.project()}));
        lab.call("comp.new", json!({"name": "Film", "duration": 1}));
        lab.call("layer.newNull", json!({}));
    }
    let chat = lab.host(async |host| host.tools.run("command_run", &save_frame(&path)).await);
    assert_eq!(chat.unwrap_err(), REPLACED);
    assert!(!path.exists() && !lab.videos.path().join("Export").join("Film.mp4").exists());
}

#[test]
fn an_unknown_command_never_reaches_the_user() {
    let mut lab = Lab::new();
    solid(&lab);
    lab.approve = Some(true);
    let wrong = json!({"id": "property.set", "params": {"path": "transform/opacity", "value": 1}});
    for (name, input) in [("command_run", wrong.clone()), ("command_batch", json!({"steps": [{"id": "layer.newNull"}, wrong]}))] {
        let error = lab.tool(name, input).unwrap_err();
        assert!(error.contains("set_property"), "{error}");
    }
    assert!(lab.asked.lock().unwrap().is_empty());
    assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 0);
}

#[test]
fn prices_reach_texts_and_captions_unchanged() {
    let lab = Lab::new();
    lab.comp("Film", 640, 360, 4.0);
    let steps = json!({"steps": [{"id": "layer.newText", "params": {"text": "$20"}}, {"id": "layer.setText", "params": {"layer": "$1.layer", "text": "$3.99"}}]});
    lab.tool("command_batch", steps.clone()).unwrap();
    lab.tool("command_run", json!({"id": "engine.batch", "params": steps.to_string()})).unwrap();
    assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 2);
    let cues = json!([{"start": 0, "end": 1, "text": "$1"}, {"start": 1.5, "end": 2, "text": "$20"}, {"start": 2.5, "end": 3, "text": "$3.99"}]);
    lab.tool("captions", json!({"cues": cues})).unwrap();
    let project = lab.engine.with(|backend| backend.session().unwrap().project.to_file_json_with_view(&Default::default(), false).unwrap()).unwrap().recv().unwrap();
    for price in ["$1", "$20", "$3.99"] {
        assert!(project.contains(&format!("\"{price}\"")), "{price}");
    }
}
