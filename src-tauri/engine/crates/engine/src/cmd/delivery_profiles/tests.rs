use super::*;
use l8engine_project::{Project, render_queue::OutputFormat};
use std::sync::Arc;

fn setup() -> (Session, tempfile::TempDir, u64) {
    let mut s = Session::default();
    let dir = tempfile::tempdir().unwrap();
    s.execute("comp.new", json!({"name":"Delivery","width":32,"height":32,"duration":1})).unwrap();
    let comp = s.state.active_comp.unwrap();
    s.execute("renderQueue.add", json!({"comp":comp.0,"output":dir.path().canonicalize().unwrap().join("target.mp4")})).unwrap();
    let id = s.project.render_queue[0].id;
    (s, dir, id)
}
fn inspect(s: &mut Session, id: u64) -> Value {
    s.execute(COMMAND, json!({"item":id})).unwrap()
}
fn apply(s: &mut Session, snapshot: &Value) -> Result<Value> {
    s.execute("renderQueue.applyDeliveryProfile",json!({"item":snapshot["item"],"expectedRevision":snapshot["revision"],"expectedPrefsRevision":snapshot["prefsRevision"],"profile":snapshot["profile"],"confirmAppend":true}))
}

#[test]
fn captures_format_options_without_paths_guards_names_or_project_mutation() {
    let (mut s, dir, id) = setup();
    s.execute("render.addOutputModule", json!({"item":id,"format":"png","quality":83,"resize":{"enabled":true,"width":640,"height":360}})).unwrap();
    Arc::make_mut(&mut s.project).render_queue[0].output.destination_root = Some(dir.path().canonicalize().unwrap().display().to_string());
    let before = s.project.to_json();
    let history = s.history.undo.len();
    let revision = s.revision;
    let result = inspect(&mut s, id);
    assert_eq!(result["profile"]["modules"].as_array().unwrap().len(), 2);
    for module in result["profile"]["modules"].as_array().unwrap() {
        for key in ["output", "destination_root", "name"] {
            assert!(module.get(key).is_none());
        }
    }
    assert_eq!(result["profile"]["modules"][1]["quality"], 83);
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.revision, revision);
    assert_eq!(s.history.undo.len(), history);
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
}

#[test]
fn rejects_old_unknown_corrupt_or_project_bound_profile_values() {
    let (mut s, _, id) = setup();
    let valid = inspect(&mut s, id)["profile"].clone();
    for (key, value) in [
        ("quality", json!(0)),
        ("format", json!("imaginary")),
        ("output", json!("/old/source.mp4")),
        ("destination_root", json!(null)),
        ("name", json!("old template")),
        ("audio_channels", json!(3)),
        ("bitrate_kbps", json!(1)),
        ("codec", json!({"profile":"Main"})),
        ("resize", json!({"enabled":true})),
        ("crop", json!({"enabled":false,"use_roi":true})),
    ] {
        let mut profile = valid.clone();
        profile["modules"][0][key] = value;
        assert!(s.execute(COMMAND, json!({"item":id,"profile":profile})).is_err(), "{key}");
    }
    for profile in [
        json!({"version":0,"modules":valid["modules"]}),
        json!({"version":1,"modules":[]}),
        json!({"version":1,"modules":[{}]}),
        json!({"version":1,"modules":valid["modules"],"path":"no"}),
    ] {
        assert!(s.execute(COMMAND, json!({"item":id,"profile":profile})).is_err());
    }
    let mut missing = valid.clone();
    missing["modules"][0].as_object_mut().unwrap().remove("audio");
    assert!(s.execute(COMMAND, json!({"item":id,"profile":missing})).is_err());
    let mut alpha = valid.clone();
    alpha["modules"][0]["channels"] = json!("Rgba");
    assert!(s.execute(COMMAND, json!({"item":id,"profile":alpha})).is_err());
}

#[test]
#[cfg_attr(not(unix), ignore = "project folder outputs need Unix")]
fn appends_portable_sets_atomically_preserving_target_modules_n10_guard_and_history() {
    let (mut s, dir, id) = setup();
    s.execute("render.addOutputModule", json!({"item":id,"format":"png"})).unwrap();
    let saved = inspect(&mut s, id)["profile"].clone();
    let root = dir.path().canonicalize().unwrap().display().to_string();
    Arc::make_mut(&mut s.project).render_queue[0].output.destination_root = Some(root.clone());
    let target = inspect(&mut s, id);
    let before = s.project.to_json();
    let history = s.history.undo.len();
    let result = apply(&mut s, &target).unwrap();
    assert_eq!(result["added"], 2);
    let item = &s.project.render_queue[0];
    assert_eq!(item.extra_outputs.len(), 3);
    assert_eq!(item.extra_outputs[1].destination_root, Some(root.clone()));
    assert_eq!(item.extra_outputs[2].destination_root, Some(root));
    assert!(item.extra_outputs[1].output.ends_with("target_3.mp4"));
    assert!(item.extra_outputs[2].output.ends_with("target_4_[#####].png"));
    assert_eq!(item.extra_outputs[2].format, OutputFormat::PngSequence);
    let after = s.project.to_json();
    assert_eq!(s.history.undo.len(), history + 1);
    assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
    s.execute("edit.undo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), before);
    s.execute("edit.redo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), after);
    assert_eq!(saved, target["profile"]);
}

#[test]
fn requires_explicit_item_confirmation_current_project_and_prefs_revision() {
    for change in ["item", "confirm", "revision", "prefs", "project"] {
        let (mut s, _, id) = setup();
        let snap = inspect(&mut s, id);
        let mut p =
            json!({"item":id,"expectedRevision":snap["revision"],"expectedPrefsRevision":snap["prefsRevision"],"profile":snap["profile"],"confirmAppend":true});
        match change {
            "item" => p["item"] = Value::Null,
            "confirm" => p["confirmAppend"] = json!(false),
            "revision" => p["expectedRevision"] = json!(u64::MAX),
            "prefs" => s.prefs_revision += 1,
            _ => {
                s.execute("file.newProject", json!({})).unwrap();
            }
        }
        let before = s.project.to_json();
        let history = s.history.undo.len();
        assert!(s.execute("renderQueue.applyDeliveryProfile", p).is_err());
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.history.undo.len(), history);
    }
}

#[test]
fn rejects_colliding_or_existing_guarded_destinations_without_partial_append() {
    for (guarded, skip) in [(false, false), (true, false), (false, true)] {
        let (mut s, dir, id) = setup();
        if skip {
            s.execute("renderQueue.setRenderSettings", json!({"item":id,"skipExisting":true})).unwrap();
        }
        if guarded {
            Arc::make_mut(&mut s.project).render_queue[0].output.destination_root = Some(dir.path().canonicalize().unwrap().display().to_string());
            std::fs::write(dir.path().join("target_2.mp4"), b"keep").unwrap();
        } else {
            s.execute("renderQueue.add", json!({"comp":s.state.active_comp.unwrap().0,"output":dir.path().join("target_2.mp4")})).unwrap();
        }
        let snap = inspect(&mut s, id);
        let before = s.project.to_json();
        assert!(apply(&mut s, &snap).is_err());
        assert_eq!(s.project.to_json(), before);
        if guarded {
            assert_eq!(std::fs::read(dir.path().join("target_2.mp4")).unwrap(), b"keep");
        }
    }
}

#[test]
fn portable_frontend_fixture_and_source_options_work_in_a_different_project() {
    let fixture: Value =
        serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../../src/editor/timeline/test/delivery-profile.json"))).unwrap();
    assert_eq!(modules(&fixture).unwrap().len(), 2);
    let (mut source, _, id) = setup();
    {
        let crop = &mut Arc::make_mut(&mut source.project).render_queue[0].output.crop;
        crop.roi = Some([1., 2., 8., 9.]);
        crop.use_roi = false;
    }
    let original = source.project.to_json();
    let captured = inspect(&mut source, id)["profile"].clone();
    assert!(captured["modules"][0]["crop"]["roi"].is_null());
    assert_eq!(source.project.to_json(), original);
    let (mut target, _, target_id) = setup();
    let inspected = target.execute(COMMAND, json!({"item":target_id,"profile":fixture})).unwrap();
    apply(&mut target, &inspected).unwrap();
    assert_eq!(target.project.render_queue[0].extra_outputs.len(), 2);
    assert!(target.project.render_queue[0].extra_outputs.iter().all(|module| module.destination_root.is_none()));
    Arc::make_mut(&mut source.project).render_queue[0].output.crop.use_roi = true;
    assert!(source.execute(COMMAND, json!({"item":id})).is_err());
}

#[test]
fn does_not_requeue_a_guarded_target_with_already_written_primary_files() {
    let (mut s, dir, id) = setup();
    Arc::make_mut(&mut s.project).render_queue[0].output.destination_root = Some(dir.path().canonicalize().unwrap().display().to_string());
    std::fs::write(dir.path().join("target.mp4"), b"original").unwrap();
    let data = inspect(&mut s, id);
    let before = s.project.to_json();
    assert!(apply(&mut s, &data).is_err());
    assert_eq!(s.project.to_json(), before);
    assert_eq!(std::fs::read(dir.path().join("target.mp4")).unwrap(), b"original");
}
