use super::*;
use crate::tests::{changing_fonts, steady_fonts};
use l8engine_project::Project;
use std::sync::{Arc, RwLockReadGuard, atomic::AtomicBool};

fn setup() -> (RwLockReadGuard<'static, ()>, Session, Vec<Value>) {
    let fonts = steady_fonts();
    let (s, targets) = text_layers();
    (fonts, s, targets)
}
fn text_layers() -> (Session, Vec<Value>) {
    let mut s = Session::default();
    let doc: Value =
        serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../../src/editor/inspector/font-family/test/text-document.json")))
            .unwrap();
    let mut targets = vec![];
    for name in ["First", "Second"] {
        let comp = s.execute_checked("comp.new", json!({"name":name,"duration":3})).unwrap()["comp"].as_u64().unwrap();
        let layer = s.execute_checked("layer.newText", json!({"text":"Placeholder","edit":false})).unwrap()["layer"].as_u64().unwrap();
        s.execute_checked("prop.set", json!({"layer":layer,"path":"text/sourceText","value":doc})).unwrap();
        for time in [0, 1] {
            s.execute_checked("prop.addKey", json!({"layer":layer,"path":"text/sourceText","time":time,"value":doc})).unwrap();
        }
        let property =
            Arc::make_mut(&mut s.project).comp_mut(ItemId(comp)).unwrap().layer_mut(LayerId(layer)).unwrap().props.prop_mut("text/sourceText").unwrap();
        property.keys[1].muted = true;
        property.keys[1].label = 3;
        property.keys[1].continuous = true;
        targets.push(json!({"comp":comp,"layer":layer,"prop":property.uid}));
    }
    (s, targets)
}
fn inspect(s: &mut Session, targets: &[Value]) -> Value {
    s.execute_checked(COMMAND, json!({"targets":targets})).unwrap()
}
fn mapped(s: &mut Session, targets: &[Value], keep_italic: bool) -> Value {
    let initial = inspect(s, targets);
    let choices = initial["sources"]
        .as_array()
        .unwrap()
        .iter()
        .map(|source| json!({"source":source["id"],"style":if keep_italic && source["style"]=="Italic" {Value::Null} else {json!("Regular")}}))
        .collect::<Vec<_>>();
    s.execute_checked(COMMAND, json!({"targets":targets,"targetFamily":"JetBrains Mono","fontFamilyMap":choices,"expectedInventory":initial})).unwrap()
}
fn apply(plan: &Value) -> Value {
    json!({"targets":plan["targets"].as_array().unwrap().iter().map(|t|json!({"comp":t["comp"],"layer":t["layer"],"prop":t["prop"]})).collect::<Vec<_>>(),
        "targetFamily":plan["mapping"]["targetFamily"],"fontFamilyMap":plan["mapping"]["fontFamilyMap"],"expectedPlan":plan,"confirmFontChange":true})
}
fn property<'a>(p: &'a Project, t: &Value) -> &'a Property {
    p.comp(ItemId(t["comp"].as_u64().unwrap())).unwrap().layer(LayerId(t["layer"].as_u64().unwrap())).unwrap().props.find(t["prop"].as_u64().unwrap()).unwrap()
}
fn assert_unchanged_on_error(s: &mut Session, request: Value) {
    let (before, revision, history, prefs, state) = (s.project.to_json(), s.revision, s.history.undo.len(), s.prefs.clone(), s.state.clone());
    assert!(s.execute_checked("layer.setText", request).is_err());
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.revision, revision);
    assert_eq!(s.history.undo.len(), history);
    assert_eq!(s.prefs, prefs);
    assert_eq!(s.state.selected_layers, state.selected_layers);
}

#[test]
fn multi_plan_is_read_only_and_explicit_partial_mapping_preserves_every_other_field_and_one_undo() {
    let (_fonts, mut s, targets) = setup();
    let before = s.project.clone();
    let (revision, history, prefs) = (s.revision, s.history.undo.len(), s.prefs.clone());
    let plan = mapped(&mut s, &targets, true);
    assert_eq!(s.project.to_json(), before.to_json());
    assert_eq!(s.revision, revision);
    assert_eq!(s.history.undo.len(), history);
    assert_eq!(s.prefs, prefs);
    assert_eq!(plan["targets"].as_array().unwrap().len(), 2);
    assert_eq!(plan["changedDocuments"], 6);
    let result = s.execute_checked("layer.setText", apply(&plan)).unwrap();
    assert_eq!(result["changedTargets"], 2);
    assert_eq!(s.history.undo.len(), history + 1);
    for target in &targets {
        let old = property(&before, target);
        let new = property(&s.project, target);
        let mut expected = old.clone();
        for value in std::iter::once(&mut expected.value).chain(expected.keys.iter_mut().map(|k| &mut k.value)) {
            let KV::Text(doc) = value else { panic!() };
            if doc.style != "Italic" {
                doc.font = "JetBrains Mono".into();
                doc.style = "Regular".into();
            }
            for run in &mut doc.runs {
                if run.style.style != "Italic" {
                    run.style.font = "JetBrains Mono".into();
                    run.style.style = "Regular".into();
                }
            }
        }
        assert_eq!(new, &expected, "Only explicitly mapped font/style pairs may change, across all documents and keys");
    }
    let after = s.project.to_json();
    assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
    s.undo();
    assert_eq!(s.project.to_json(), before.to_json());
    s.redo();
    assert_eq!(s.project.to_json(), after);
}

#[test]
fn invalid_targets_last_target_failures_and_limits_reject_the_whole_operation() {
    let (_fonts, mut s, targets) = setup();
    let plan = mapped(&mut s, &targets, false);
    for list in [vec![], vec![targets[0].clone(); 2], vec![targets[0].clone(); 33], vec![targets[0].clone(), json!({"comp":999,"layer":2,"prop":3})]] {
        assert!(s.execute_checked(COMMAND, json!({"targets":list})).is_err());
        let mut request = apply(&plan);
        request["targets"] = json!(list);
        assert_unchanged_on_error(&mut s, request);
    }
    let t = &targets[1];
    Arc::make_mut(&mut s.project)
        .comp_mut(ItemId(t["comp"].as_u64().unwrap()))
        .unwrap()
        .layer_mut(LayerId(t["layer"].as_u64().unwrap()))
        .unwrap()
        .switches
        .locked = true;
    assert_unchanged_on_error(&mut s, apply(&plan));
}

#[test]
fn incomplete_invalid_mapping_fonts_and_modified_plan_are_refused_without_partial_edits() {
    let (_fonts, mut s, targets) = setup();
    let valid = apply(&mapped(&mut s, &targets, false));
    let mut cases = vec![];
    for (key, value) in [
        ("targetFamily", json!("Missing Font N02")),
        ("fontFamilyMap", json!([])),
        ("confirmFontChange", json!(false)),
        ("size", json!(900)),
        ("expectedRevision", json!(0)),
    ] {
        let mut p = valid.clone();
        p[key] = value;
        cases.push(p);
    }
    for (key, value) in [("style", json!("Not available")), ("style", json!(false)), ("source", json!(999))] {
        let mut p = valid.clone();
        p["fontFamilyMap"][0][key] = value;
        cases.push(p);
    }
    let mut duplicate = valid.clone();
    duplicate["fontFamilyMap"][1]["source"] = duplicate["fontFamilyMap"][0]["source"].clone();
    cases.push(duplicate);
    for field in ["revision", "families", "mapping", "targets", "changedDocuments"] {
        let mut p = valid.clone();
        p["expectedPlan"][field] = Value::Null;
        cases.push(p);
    }
    for field in ["targets", "targetFamily", "fontFamilyMap", "expectedPlan", "confirmFontChange"] {
        let mut p = valid.clone();
        p.as_object_mut().unwrap().remove(field);
        cases.push(p);
    }
    let mut missing = valid.clone();
    missing["fontFamilyMap"][0].as_object_mut().unwrap().remove("style");
    cases.push(missing);
    for p in cases {
        assert_unchanged_on_error(&mut s, p);
    }
}

#[test]
fn no_op_is_reported_without_history_and_cancel_or_changed_project_never_mutates() {
    let (_fonts, mut s, targets) = setup();
    let initial = inspect(&mut s, &targets);
    let choices = initial["sources"].as_array().unwrap().iter().map(|source| json!({"source":source["id"],"style":null})).collect::<Vec<_>>();
    let plan = s.execute_checked(COMMAND, json!({"targets":targets,"targetFamily":"Inter","fontFamilyMap":choices,"expectedInventory":initial})).unwrap();
    assert_eq!(plan["changedDocuments"], 0);
    let (before, revision, history) = (s.project.to_json(), s.revision, s.history.undo.len());
    assert_eq!(s.execute_checked("layer.setText", apply(&plan)).unwrap()["changedTargets"], 0);
    assert_eq!((s.project.to_json(), s.revision, s.history.undo.len()), (before, revision, history));
    let plan = mapped(&mut s, &targets, false);
    s.tracking_abort = Some(Arc::new(AtomicBool::new(true)));
    assert_unchanged_on_error(&mut s, apply(&plan));
    s.tracking_abort = None;
    let old = (*s.project).clone();
    s.replace_project(old, None);
    assert_unchanged_on_error(&mut s, apply(&plan));
}

#[test]
fn stale_ordered_selection_font_inventory_and_mapping_choices_invalidate_confirmation() {
    let _fonts = changing_fonts();
    let (mut s, targets) = text_layers();
    let inventory = inspect(&mut s, &targets);
    let plan = mapped(&mut s, &targets, true);
    let mut reordered = apply(&plan);
    reordered["targets"] = json!([targets[1], targets[0]]);
    assert_unchanged_on_error(&mut s, reordered);
    let mut changed = apply(&plan);
    changed["fontFamilyMap"][0]["style"] = Value::Null;
    assert_unchanged_on_error(&mut s, changed);
    // Register one actual readable bundled font under a unique test family.
    // A live inventory change invalidates the whole plan even when the chosen
    // family and source documents stayed the same.
    struct Extra;
    impl l8engine_text::fonts::FontSource for Extra {
        fn faces(&self) -> Vec<l8engine_text::fonts::FaceInfo> {
            let mut face = l8engine_text::fonts::all_faces()[0].info.clone();
            face.family = "N02 multi inventory test".into();
            face.style = "Regular".into();
            face.full_name = "N02 multi inventory test Regular".into();
            face.postscript = None;
            vec![face]
        }
    }
    l8engine_text::fonts::add_source(&Extra);
    assert!(
        s.execute_checked(
            COMMAND,
            json!({"targets":targets,"targetFamily":"JetBrains Mono","fontFamilyMap":plan["mapping"]["fontFamilyMap"],"expectedInventory":inventory})
        )
        .is_err()
    );
    assert_unchanged_on_error(&mut s, apply(&plan));
}

#[test]
fn explicit_keeps_preserve_missing_source_fonts_and_stale_edits_reject_all_targets() {
    let (_fonts, mut s, targets) = setup();
    let t = &targets[0];
    let p = Arc::make_mut(&mut s.project)
        .comp_mut(ItemId(t["comp"].as_u64().unwrap()))
        .unwrap()
        .layer_mut(LayerId(t["layer"].as_u64().unwrap()))
        .unwrap()
        .props
        .find_mut(t["prop"].as_u64().unwrap())
        .unwrap();
    let KV::Text(doc) = &mut p.value else { panic!() };
    doc.font = "Unknown source N02 multi".into();
    let inventory = inspect(&mut s, &targets);
    assert!(inventory["sources"].as_array().unwrap().iter().any(|s| s["family"] == "Unknown source N02 multi" && s["available"] == false));
    let choices = inventory["sources"]
        .as_array()
        .unwrap()
        .iter()
        .map(|s| json!({"source":s["id"],"style":if s["available"]==false {Value::Null} else {json!("Regular")}}))
        .collect::<Vec<_>>();
    let plan =
        s.execute_checked(COMMAND, json!({"targets":targets,"targetFamily":"JetBrains Mono","fontFamilyMap":choices,"expectedInventory":inventory})).unwrap();
    s.execute_checked("layer.setText", apply(&plan)).unwrap();
    let KV::Text(doc) = &property(&s.project, t).value else { panic!() };
    assert_eq!(doc.font, "Unknown source N02 multi");
    let plan = mapped(&mut s, &targets, false);
    s.execute_checked("layer.setText", json!({"layer":targets[1]["layer"],"size":99})).unwrap();
    assert_unchanged_on_error(&mut s, apply(&plan));
}

#[test]
fn native_union_and_target_records_match_the_frontend_contract() {
    let (_fonts, mut s, targets) = setup();
    let actual = inspect(&mut s, &targets);
    let mut expected: Value = serde_json::from_str(include_str!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../../../src/editor/inspector/font-family/batch/test/font-batch-plan.json"
    )))
    .unwrap();
    expected["revision"] = actual["revision"].clone();
    expected["families"] = actual["families"].clone();
    for (i, target) in actual["targets"].as_array().unwrap().iter().enumerate() {
        for key in ["comp", "layer", "prop", "compName", "layerName"] {
            expected["targets"][i][key] = target[key].clone();
        }
    }
    assert_eq!(actual, expected);
}

#[test]
fn explicit_multi_targets_need_no_active_composition_or_implicit_layer_selection() {
    let (_fonts, mut s, targets) = setup();
    let plan = mapped(&mut s, &targets, true);
    for t in targets.iter().rev() {
        s.execute_checked("comp.close", json!({"comp":t["comp"]})).unwrap();
    }
    assert!(s.state.active_comp.is_none());
    assert!(s.state.selected_layers.is_empty());
    let result = s.execute_checked("layer.setText", apply(&plan)).unwrap();
    assert_eq!(result["changedTargets"], 2);
}

#[test]
fn prepared_mapping_requires_the_original_inventory_not_reinterpreted_source_indices() {
    let (_fonts, mut s, targets) = setup();
    let inventory = inspect(&mut s, &targets);
    let choices = inventory["sources"].as_array().unwrap().iter().map(|s| json!({"source":s["id"],"style":"Regular"})).collect::<Vec<_>>();
    let params = json!({"targets":targets,"targetFamily":"JetBrains Mono","fontFamilyMap":choices,"expectedInventory":inventory});
    let mut missing = params.clone();
    missing.as_object_mut().unwrap().remove("expectedInventory");
    assert!(s.execute_checked(COMMAND, missing).is_err());
    let mut reordered = params.clone();
    reordered["targets"] = json!([targets[1], targets[0]]);
    assert!(s.execute_checked(COMMAND, reordered).is_err());
    s.execute_checked("layer.setText", json!({"layer":targets[1]["layer"],"font":"Noto Serif","style":"Regular"})).unwrap();
    let before = s.project.to_json();
    let revision = s.revision;
    assert!(s.execute_checked(COMMAND, params).is_err());
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.revision, revision);
    let current = mapped(&mut s, &targets, false);
    s.execute_checked("text.edit", json!({"layer":targets[1]["layer"]})).unwrap();
    assert_unchanged_on_error(&mut s, apply(&current));
}
