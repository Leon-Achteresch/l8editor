use super::*;
use l8engine_engine::project::ItemId;

fn run(backend: &mut Backend, command: &str, params: Value, previous: Value) -> Value {
    update_frame(
        backend,
        json!({"command":command,"params":params,"render":true,"bindings":false,"previous":previous}),
        |backend, comp, time| {
            let (metadata, packet) = super::super::editor_pixels::render_comp(backend, comp, time)?;
            Ok(("raster", json!({
                "comp":comp,"time":time,"width":metadata["width"],"height":metadata["height"],
                "pixel": &packet[12..16]
            })))
        },
    ).unwrap()
}

fn previous(update: &Value) -> Value {
    let snapshot = &update["snapshot"];
    json!({"comp":snapshot["comp"]["id"],"time":snapshot["project"]["time"],"viewerPin":snapshot["viewerPin"]})
}

fn scene() -> (Backend, u64, u64, u64, u64) {
    let mut backend = Backend::headless(l8engine_host::session());
    let parent = backend
        .exec(
            "comp.new",
            json!({"name":"Master","width":64,"height":48,"duration":8,"frameRate":24}),
        )
        .unwrap()["comp"]
        .as_u64()
        .unwrap();
    let child = backend
        .exec(
            "comp.new",
            json!({"name":"Untertitel","width":32,"height":24,"duration":3,"frameRate":30}),
        )
        .unwrap()["comp"]
        .as_u64()
        .unwrap();
    let solid = backend
        .exec(
            "layer.newSolid",
            json!({"name":"Farbe","width":32,"height":24,"color":[1,0,0]}),
        )
        .unwrap()["layer"]
        .as_u64()
        .unwrap();
    backend.exec("comp.open", json!({"comp":parent})).unwrap();
    let layer = backend
        .exec(
            "layer.addItem",
            json!({"item":child,"time":1.0,"position":[16,12]}),
        )
        .unwrap()["layer"]
        .as_u64()
        .unwrap();
    backend.exec("time.set", json!({"time":2.0})).unwrap();
    (backend, parent, child, layer, solid)
}

#[test]
fn pin_keeps_parent_at_native_mapped_time_and_renders_committed_child_edits() {
    let (mut backend, parent, child, layer, solid) = scene();
    let undo = backend.session().unwrap().history.undo.len();
    let pin = run(
        &mut backend,
        "view.splitLockedViewer",
        json!({"comp":parent,"view":"activeCamera"}),
        json!(null),
    );
    assert_eq!(
        pin["snapshot"]["viewerPin"],
        json!({"comp":parent,"name":"Master","time":2.0})
    );
    assert_eq!(backend.session().unwrap().history.undo.len(), undo);
    let unchanged = update_frame(
        &mut backend,
        json!({"command":"project.summary","params":{},"render":false,"bindings":false,
            "previous":{"comp":parent,"time":2,"viewerPin":{"comp":parent,"name":"Master","time":2}}}),
        |_, _, _| panic!("unchanged pinned source should reuse its frame"),
    ).unwrap();
    assert!(unchanged.get("raster").is_none());
    let opened = run(
        &mut backend,
        "layer.openSource",
        json!({"layer":layer}),
        previous(&pin),
    );
    assert_eq!(opened["snapshot"]["comp"]["id"], child);
    assert_eq!(opened["snapshot"]["project"]["time"], 1.0);
    assert_eq!(opened["raster"]["comp"], parent);
    assert_eq!(opened["raster"]["pixel"], json!([255, 0, 0, 255]));
    let seek = run(
        &mut backend,
        "time.set",
        json!({"time":0.5}),
        previous(&opened),
    );
    assert_eq!(seek["raster"]["time"], 1.5);

    let session = backend.session().unwrap();
    session.prefs.general.sync_time_related_items = false;
    let later = run(
        &mut backend,
        "time.set",
        json!({"time":0.8}),
        previous(&seek),
    );
    assert_eq!(later["snapshot"]["project"]["time"], 0.8);
    assert_eq!(
        later["raster"]["time"], 1.5,
        "preserves the parent CTI when native synchronization is off"
    );

    let changed = run(
        &mut backend,
        "layer.settings",
        json!({"layer":solid,"color":[0,1,0]}),
        previous(&later),
    );
    assert_eq!(changed["commandSucceeded"], true);
    assert_eq!(changed["snapshot"]["comp"]["id"], child);
    assert_eq!(changed["raster"]["pixel"], json!([0, 255, 0, 255]));
    let png =
        super::super::dispatch(&mut backend, "l8.frame", json!({"viewerPin":parent})).unwrap();
    assert_eq!(png["width"], 64);
    assert_eq!(png["time"], 1.5);
    assert!(super::super::dispatch(&mut backend, "l8.frame", json!({"viewerPin":child})).is_err());

    let unpin = run(
        &mut backend,
        "view.closeLockedViewer",
        json!({}),
        previous(&changed),
    );
    assert!(unpin["snapshot"]["viewerPin"].is_null());
    assert_eq!(unpin["raster"]["comp"], child);
    assert_eq!(unpin["raster"]["width"], 32);
    assert_eq!(unpin["raster"]["time"], 0.8);
}

#[test]
fn missing_pin_falls_back_and_undo_does_not_restore_the_pin() {
    let (mut backend, parent, child, layer, _) = scene();
    run(
        &mut backend,
        "view.splitLockedViewer",
        json!({"comp":parent}),
        json!(null),
    );
    let opened = run(
        &mut backend,
        "layer.openSource",
        json!({"layer":layer}),
        json!(null),
    );
    let deleted = run(
        &mut backend,
        "project.delete",
        json!({"items":[parent]}),
        previous(&opened),
    );
    assert!(deleted["snapshot"]["viewerPin"].is_null());
    assert_eq!(deleted["raster"]["comp"], child);
    let undone = run(&mut backend, "edit.undo", json!({}), previous(&deleted));
    assert!(undone["snapshot"]["viewerPin"].is_null());
    assert!(
        backend
            .session()
            .unwrap()
            .project
            .comp(ItemId(parent))
            .is_some()
    );
}

#[test]
fn replacement_reuses_ids_without_reviving_pin_and_empty_editor_keeps_valid_pin() {
    let (mut backend, parent, _, _, _) = scene();
    run(
        &mut backend,
        "view.splitLockedViewer",
        json!({"comp":parent}),
        json!(null),
    );
    let session = backend.session().unwrap();
    session.activate_comp_none();
    let pinned = run(&mut backend, "project.summary", json!({}), json!(null));
    assert!(pinned["snapshot"]["comp"].is_null());
    assert_eq!(pinned["raster"]["comp"], parent);
    let saved = backend.session().unwrap().project.as_ref().clone();
    backend.session().unwrap().replace_project(saved, None);
    let replaced = run(
        &mut backend,
        "project.summary",
        json!({}),
        previous(&pinned),
    );
    assert!(replaced["snapshot"]["viewerPin"].is_null());
    assert!(
        backend
            .session()
            .unwrap()
            .project
            .comp(ItemId(parent))
            .is_some()
    );
}
