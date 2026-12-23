use super::*;
use l8engine_project::{Project, Proxy};

fn setup() -> (Session, ItemId) {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name":"Color context","width":64,"height":48,"duration":5})).unwrap();
    s.execute("file.importPlaceholder", json!({"name":"Recorded source","width":64,"height":48})).unwrap();
    let id = s.project.items.values().find(|item| matches!(item.kind, ItemKind::Footage(_))).unwrap().id;
    (s, id)
}
fn read(s: &mut Session, id: ItemId) -> Value {
    s.execute("project.colorContext", json!({"item":id.0})).unwrap()
}

#[test]
fn missing_source_profile_and_unmanaged_defaults_are_explicit_without_mutation() {
    let (mut s, id) = setup();
    let project = s.project.to_json();
    let state = serde_json::to_value(&s.state).unwrap();
    let prefs = s.prefs.to_json();
    let history = s.history.undo.len();
    let revision = s.revision;
    let result = read(&mut s, id);
    assert_eq!(result["item"]["id"], id.0);
    assert_eq!(result["source"]["scope"], "original");
    assert!(result["source"]["profile"].is_null());
    assert!(result["source"]["inputProfile"].is_null());
    assert!(result["project"]["workingSpace"].is_null());
    assert_eq!(result["project"]["outputSpace"]["id"], "srgb");
    assert_eq!(s.project.to_json(), project);
    assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
    assert_eq!(s.prefs.to_json(), prefs);
    assert_eq!(s.history.undo.len(), history);
    assert_eq!(s.revision, revision);
}

#[test]
fn actual_interpretation_and_project_commands_match_the_renderer_pipe_and_preserve_rgb() {
    let (mut s, id) = setup();
    s.execute("file.projectSettings", json!({"workingSpace":"rec2020","outputSpace":"p3","linearize":true,"bitDepth":32})).unwrap();
    let managed = read(&mut s, id);
    assert_eq!(managed["source"]["inputProfile"]["id"], "srgb");
    assert!(managed["source"]["profile"].is_null());
    s.execute("file.interpretFootage", json!({"item":id.0,"colorProfile":"p3","linearLight":true,"preserveRgb":false})).unwrap();
    let interpreted = read(&mut s, id);
    assert_eq!(interpreted["source"]["profile"]["id"], "p3");
    assert_eq!(interpreted["source"]["inputProfile"]["id"], "p3");
    assert_eq!(interpreted["source"]["linearLight"], true);
    assert_eq!(interpreted["project"]["workingSpace"]["id"], "rec2020");
    assert_eq!(interpreted["project"]["outputSpace"]["id"], "p3");
    assert_eq!(interpreted["project"]["workingLinear"], true);
    let pipe = Pipe::of(&s.project.settings);
    assert_eq!(interpreted["project"]["workingLinear"], pipe.linear);
    s.execute("file.interpretFootage", json!({"item":id.0,"preserveRgb":true})).unwrap();
    let preserved = read(&mut s, id);
    assert!(preserved["source"]["inputProfile"].is_null());
    assert_eq!(preserved["source"]["preserveRgb"], true);
    s.execute("file.projectSettings", json!({"colorEngine":"ocio"})).unwrap();
    let ocio = read(&mut s, id);
    assert_eq!(ocio["project"]["engine"], "ocio");
    assert_eq!(ocio["project"]["workingLinear"], true);
    let restored = Project::from_json(&s.project.to_json()).unwrap();
    assert_eq!(restored.settings, s.project.settings);
}

#[test]
fn active_image_proxy_and_original_profiles_stay_distinct() {
    let (mut s, id) = setup();
    s.execute("file.interpretFootage", json!({"item":id.0,"colorProfile":"rec709"})).unwrap();
    let ItemKind::Footage(mut proxy) = s.project.item(id).unwrap().kind.clone() else { panic!("fixture") };
    proxy.color_profile = Some(ColorSpace::DisplayP3);
    proxy.missing = false;
    s.edit("Proxy fixture", None, |project, _| {
        project.item_mut(id).unwrap().proxy = Some(Box::new(Proxy { footage: proxy, enabled: true }));
        Ok(())
    })
    .unwrap();
    let active = read(&mut s, id);
    assert_eq!(active["source"]["scope"], "proxy");
    assert_eq!(active["source"]["profile"]["id"], "p3");
    assert_eq!(active["source"]["originalProfile"]["id"], "rec709");
    s.edit("Disable image proxy", None, |project, _| {
        project.item_mut(id).unwrap().proxy.as_mut().unwrap().footage.has_video = false;
        Ok(())
    })
    .unwrap();
    assert_eq!(read(&mut s, id)["source"]["scope"], "original");
    s.execute("edit.undo", json!({})).unwrap();
    assert_eq!(read(&mut s, id)["source"]["scope"], "proxy");
}

#[test]
fn viewer_configuration_is_read_only_and_unknown_display_is_not_silently_recognized() {
    let (mut s, id) = setup();
    s.execute("view.displayColorManagement", json!({"value":false})).unwrap();
    s.execute("view.simulateOutput", json!({"profile":"rec709","preserveRgb":true})).unwrap();
    s.prefs.previews.display_profile = "unrecognized-display".into();
    let before = s.project.to_json();
    let state = serde_json::to_value(&s.state).unwrap();
    let result = read(&mut s, id);
    assert_eq!(result["viewer"]["displayColorManagement"], false);
    assert_eq!(result["viewer"]["simulationPreserveRgb"], true);
    assert_eq!(result["viewer"]["displayRecognized"], false);
    assert_eq!(result["viewer"]["displayResolved"]["id"], "srgb");
    assert_eq!(s.project.to_json(), before);
    assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
}

#[test]
fn invalid_removed_and_non_file_targets_do_not_infer_profiles_or_edit_the_project() {
    let (mut s, id) = setup();
    let before = s.project.to_json();
    let history = s.history.undo.len();
    for params in [json!({}), json!({"item":-1}), json!({"item":"1"}), json!({"item":999999})] {
        assert!(s.execute("project.colorContext", params).is_err());
    }
    let comp = s.state.active_comp.unwrap();
    let result = read(&mut s, comp);
    assert_eq!(result["source"]["scope"], "notApplicable");
    assert!(result["source"]["profile"].is_null());
    assert!(result["source"]["preserveRgb"].is_null());
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.history.undo.len(), history);
    s.execute("file.newProject", json!({})).unwrap();
    assert!(s.execute("project.colorContext", json!({"item":id.0})).is_err());
}
