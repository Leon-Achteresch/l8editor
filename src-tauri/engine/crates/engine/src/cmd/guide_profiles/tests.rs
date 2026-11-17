use super::*;
use l8engine_project::Project;
use std::sync::Arc;

fn profile() -> Value {
    serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../../src/editor/viewer/guides/test/guide-profile.json"))).unwrap()
}

fn setup() -> (Session, ItemId) {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name":"Portrait","width":1080,"height":1920,"duration":1})).unwrap();
    let id = s.state.active_comp.unwrap();
    s.execute("view.addGuide", json!({"orientation":"horizontal","position":20})).unwrap();
    (s, id)
}

fn params(s: &Session, comp: ItemId) -> Value {
    json!({"comp":comp.0,"expectedRevision":s.revision,"confirmAppend":true,"profile":profile()})
}

#[test]
fn captures_the_existing_guide_file_contract_without_mutation() {
    let (mut s, comp) = setup();
    s.execute("view.addPercentGuide", json!({"position":100})).unwrap();
    let before = s.project.to_json();
    let revision = s.revision;
    let history = s.history.undo.len();
    let result = s.execute(COMMAND, json!({"comp":comp.0})).unwrap();
    assert_eq!(result["document"], document(s.active_comp().unwrap()));
    assert_eq!(result["revision"], revision);
    let info = s.execute("comp.info", json!({"comp":comp.0})).unwrap();
    assert_eq!(info["guides"], result["document"]["guides"]);
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.revision, revision);
    assert_eq!(s.history.undo.len(), history);
    let query = s.execute(COMMAND, json!({"comp":comp.0,"profile":profile()})).unwrap();
    assert_eq!(query["document"], profile()["document"]);
}

#[test]
fn appends_to_only_the_explicit_target_preserving_guides_units_undo_redo_and_serialization() {
    let (mut s, first) = setup();
    let original = s.project.comp(first).unwrap().guides.clone();
    s.execute("comp.new", json!({"name":"Other","width":1080,"height":1920})).unwrap();
    let target = s.state.active_comp.unwrap();
    s.execute("view.addGuide", json!({"position":1})).unwrap();
    let before = s.project.to_json();
    let history = s.history.undo.len();
    let pixels = s.render_rgba8(target, crate::time::Tick::ZERO, 32).unwrap();
    let request = params(&s, target);
    assert_eq!(s.execute("view.applyGuideProfile", request).unwrap()["added"], 3);
    let applied = s.active_comp().unwrap();
    assert_eq!(applied.guides.len(), 4);
    assert_eq!(applied.guides[0].position, 1.0);
    assert_eq!(applied.guides[1].px(applied.width, applied.height), 108.0);
    assert_eq!(applied.guides[2].px(applied.width, applied.height), 972.0);
    assert_eq!(applied.guides[3].position, 240.0);
    assert!(!applied.guides[3].percent);
    assert_eq!(s.project.comp(first).unwrap().guides, original);
    assert_eq!(s.history.undo.len(), history + 1);
    assert_eq!(s.execute("comp.info", json!({"comp":target.0})).unwrap()["guides"].as_array().unwrap().len(), 4);
    assert_eq!(s.render_rgba8(target, crate::time::Tick::ZERO, 32).unwrap(), pixels, "Guide lines are viewer overlays, not rendered content");
    let after = s.project.to_json();
    assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
    s.execute("edit.undo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), before);
    s.execute("edit.redo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), after);
}

#[test]
fn requires_current_revision_confirmation_existing_active_comp_and_profile() {
    for change in ["missingComp", "missingProfile", "missingRevision", "unconfirmed", "unknown", "inactive", "edited", "project"] {
        let (mut s, comp) = setup();
        let mut request = params(&s, comp);
        match change {
            "missingComp" => {
                request.as_object_mut().unwrap().remove("comp");
            }
            "missingProfile" => {
                request.as_object_mut().unwrap().remove("profile");
            }
            "missingRevision" => {
                request.as_object_mut().unwrap().remove("expectedRevision");
            }
            "unconfirmed" => request["confirmAppend"] = json!(false),
            "unknown" => request["comp"] = json!(9999),
            "inactive" => {
                s.execute("comp.new", json!({"width":1080,"height":1920})).unwrap();
                request["expectedRevision"] = json!(s.revision);
            }
            "edited" => {
                s.execute("view.addGuide", json!({})).unwrap();
            }
            _ => {
                s.execute("file.newProject", json!({})).unwrap();
                s.execute("comp.new", json!({"width":1080,"height":1920})).unwrap();
                assert_eq!(s.state.active_comp, Some(comp));
            }
        }
        let before = s.project.to_json();
        let history = s.history.undo.len();
        assert!(s.execute("view.applyGuideProfile", request).is_err(), "{change}");
        assert_eq!(s.project.to_json(), before, "{change}");
        assert_eq!(s.history.undo.len(), history);
    }
}

#[test]
fn rejects_old_incomplete_profiles_labels_and_non_calendar_review_dates() {
    let (mut s, comp) = setup();
    for (key, value) in [
        ("version", json!(0)),
        ("name", json!("")),
        ("name", json!(" x ")),
        ("platform", json!("x\nprivate")),
        ("platform", json!("a".repeat(65))),
        ("usage", json!("unknown")),
        ("reviewedOn", json!("2026-02-29")),
        ("reviewedOn", json!("2026-11-31")),
        ("reviewedOn", json!("0000-01-01")),
        ("reviewedOn", json!("2026-1-01")),
        ("path", json!("old.json")),
    ] {
        let mut request = params(&s, comp);
        request["profile"][key] = value;
        assert!(s.execute("view.applyGuideProfile", request).is_err(), "{key}");
    }
    for key in ["name", "platform", "usage", "reviewedOn", "document", "version"] {
        let mut request = params(&s, comp);
        request["profile"].as_object_mut().unwrap().remove(key);
        assert!(s.execute("view.applyGuideProfile", request).is_err(), "{key}");
    }
    for date in ["2024-02-29", "2000-02-29", "2026-11-17"] {
        assert!(review_date(date));
    }
    assert!(!review_date("1900-02-29"));
}

#[test]
fn rejects_out_of_bounds_malformed_guides_and_format_changes_without_partial_edits() {
    let (mut s, comp) = setup();
    for doc in [
        json!({"l8engineGuides":0,"width":1080,"height":1920,"guides":profile()["document"]["guides"]}),
        json!({"l8engineGuides":1,"width":1920,"height":1080,"guides":profile()["document"]["guides"]}),
        json!({"l8engineGuides":1,"width":1080,"height":1920,"guides":[]}),
        json!({"l8engineGuides":1,"width":1080,"height":1920,"guides":vec![json!({"vertical":true,"position":1});129]}),
    ] {
        let mut request = params(&s, comp);
        request["profile"]["document"] = doc;
        assert!(s.execute("view.applyGuideProfile", request).is_err());
    }
    for guide in [
        json!({"vertical":true,"position":-1}),
        json!({"vertical":true,"position":1081}),
        json!({"vertical":false,"position":1921}),
        json!({"vertical":false,"position":101,"percent":true}),
        json!({"vertical":true,"position":null}),
        json!({"vertical":true,"position":"10"}),
        json!({"vertical":true,"position":10,"old":true}),
        json!({"position":10}),
    ] {
        let before = s.project.to_json();
        let history = s.history.undo.len();
        let mut request = params(&s, comp);
        request["profile"]["document"]["guides"][0] = guide;
        assert!(s.execute("view.applyGuideProfile", request).is_err());
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.history.undo.len(), history);
    }
}

#[test]
fn bounds_capture_and_target_count_without_changing_legacy_guides() {
    let (mut s, comp) = setup();
    s.execute("view.addGuide", json!({"position":-1})).unwrap();
    let before = s.project.to_json();
    assert!(s.execute(COMMAND, json!({"comp":comp.0})).is_err());
    assert_eq!(s.project.to_json(), before);
    let original = s.active_comp().unwrap().guides[0];
    Arc::make_mut(&mut s.project).comp_mut(comp).unwrap().guides = vec![original; 510];
    let request = params(&s, comp);
    let before = s.project.to_json();
    assert!(s.execute("view.applyGuideProfile", request).is_err());
    assert_eq!(s.project.to_json(), before);
    Arc::make_mut(&mut s.project).comp_mut(comp).unwrap().guides = vec![original; 509];
    let request = params(&s, comp);
    s.execute("view.applyGuideProfile", request).unwrap();
    assert_eq!(s.active_comp().unwrap().guides.len(), 512);
}
