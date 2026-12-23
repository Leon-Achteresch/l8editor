use super::*;
use l8engine_project::Project;
use std::sync::Arc;

fn fixture() -> Value {
    serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../../src/editor/inspector/font-family/test/text-document.json"))).unwrap()
}
fn setup() -> (Session, Target) {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name":"C","width":320,"height":180,"duration":3})).unwrap();
    let layer = s.execute("layer.newText", json!({"text":"placeholder"})).unwrap()["layer"].as_u64().unwrap();
    s.execute("prop.set", json!({"layer":layer,"path":"text/sourceText","value":fixture()})).unwrap();
    let comp = s.state.active_comp.unwrap().0;
    let prop = s.active_comp().unwrap().layer(LayerId(layer)).unwrap().props.prop("text/sourceText").unwrap().uid;
    (s, Target { comp, layer, prop })
}
fn inspect(s: &mut Session, t: &Target) -> Value {
    s.execute_checked(COMMAND, json!({"comp":t.comp,"layer":t.layer,"prop":t.prop})).unwrap()
}
fn params(s: &mut Session, target: &Target) -> Value {
    let plan = inspect(s, target);
    json!({"comp":target.comp,"layer":target.layer,"prop":target.prop,"expectedRevision":plan["revision"],
        "targetFamily":"JetBrains Mono","fontFamilyMap":plan["sources"].as_array().unwrap().iter().map(|source|json!({"source":source["id"],"style":"Regular"})).collect::<Vec<_>>(),"confirmFontChange":true})
}
fn property<'a>(s: &'a Session, t: &Target) -> &'a Property {
    s.project.comp(ItemId(t.comp)).unwrap().layer(LayerId(t.layer)).unwrap().props.find(t.prop).unwrap()
}
fn property_mut<'a>(s: &'a mut Session, t: &Target) -> &'a mut Property {
    Arc::make_mut(&mut s.project).comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap().props.find_mut(t.prop).unwrap()
}
fn without_fonts(value: &KV) -> Value {
    let mut doc = document(value).unwrap().clone();
    doc.font.clear();
    doc.style.clear();
    for run in &mut doc.runs {
        run.style.font.clear();
        run.style.style.clear();
    }
    json!(doc)
}

#[test]
fn reports_real_inventory_and_raw_style_records_without_mutating_project_history_or_preferences() {
    let _fonts = crate::tests::steady_fonts();
    let (mut s, target) = setup();
    let before = s.project.to_json();
    let history = s.history.undo.len();
    let revision = s.revision;
    let prefs = s.prefs.clone();
    let plan = inspect(&mut s, &target);
    assert_eq!(plan["keys"], 0);
    assert_eq!(plan["documents"], 1);
    assert_eq!(plan["sources"].as_array().unwrap().len(), 3);
    let inventory = super::super::text_edit::fonts(&mut s, &json!({})).unwrap();
    assert_eq!(plan["families"], inventory["families"]);
    let mono = plan["families"].as_array().unwrap().iter().find(|f| f["family"] == "JetBrains Mono").unwrap();
    assert!(mono["styles"].as_array().unwrap().contains(&json!("Regular")));
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.history.undo.len(), history);
    assert_eq!(s.revision, revision);
    assert_eq!(s.prefs, prefs);
}

#[test]
fn atomically_maps_base_and_all_keys_preserving_run_structure_text_formatting_key_metadata_and_undo() {
    let (mut s, target) = setup();
    s.execute("prop.addKey", json!({"layer":target.layer,"path":"text/sourceText","time":0,"value":fixture()})).unwrap();
    let mut other = fixture();
    other["text"] = json!("Late text 🌿");
    other["size"] = json!(52);
    s.execute("prop.addKey", json!({"layer":target.layer,"path":"text/sourceText","time":1,"value":other})).unwrap();
    let pr = property_mut(&mut s, &target);
    pr.keys[1].muted = true;
    pr.keys[1].label = 3;
    pr.keys[1].continuous = true;
    pr.keys[1].in_ease.push(l8engine_keyframe::Ease { speed: 2.0, influence: 40.0 });
    let before = s.project.to_json();
    let original = property(&s, &target).clone();
    let history = s.history.undo.len();
    let expected_plan: Value =
        serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../../src/editor/inspector/font-family/test/font-family-plan.json")))
            .unwrap();
    assert_eq!(inspect(&mut s, &target)["sources"], expected_plan["sources"], "Shared frontend plan matches the actual native stored styles");
    let request = params(&mut s, &target);
    assert_eq!(s.execute_checked("layer.setText", request).unwrap()["documents"], 3);
    let mapped = property(&s, &target);
    for (old, new) in std::iter::once((&original.value, &mapped.value)).chain(original.keys.iter().zip(&mapped.keys).map(|(a, b)| (&a.value, &b.value))) {
        assert_eq!(without_fonts(old), without_fonts(new));
        let doc = document(new).unwrap();
        assert_eq!(doc.font, "JetBrains Mono");
        assert_eq!(doc.style, "Regular");
        for run in &doc.runs {
            assert_eq!((&run.style.font, &run.style.style), (&doc.font, &doc.style));
        }
    }
    let mut expected = original.clone();
    expected.value = mapped.value.clone();
    for (key, new) in expected.keys.iter_mut().zip(&mapped.keys) {
        key.value = new.value.clone();
    }
    assert_eq!(&expected, mapped, "Only document font/style values may change");
    assert_eq!(s.history.undo.len(), history + 1);
    let after = s.project.to_json();
    assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
    s.execute("edit.undo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), before);
    s.execute("edit.redo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), after);
}

#[test]
fn preserves_other_layers_and_leaves_legacy_set_text_behavior_available() {
    let (mut s, target) = setup();
    let other = s.execute("layer.newText", json!({"text":"Untouched","font":"Inter","style":"Bold"})).unwrap()["layer"].as_u64().unwrap();
    s.execute("layer.select", json!({"layers":[target.layer]})).unwrap();
    let other_before = s.active_comp().unwrap().layer(LayerId(other)).unwrap().clone();
    let request = params(&mut s, &target);
    s.execute_checked("layer.setText", request).unwrap();
    assert_eq!(s.active_comp().unwrap().layer(LayerId(other)).unwrap(), &other_before);
    s.execute("layer.setText", json!({"layer":target.layer,"range":[0,2],"size":55})).unwrap();
    let doc = crate::cmd::text_edit::layer_doc(&s, LayerId(target.layer)).unwrap();
    assert_eq!(doc.style_at(0).size, 55.0);
    assert_ne!(doc.style_at(3).size, 55.0);
}

#[test]
fn rejects_missing_or_synthetic_styles_incomplete_duplicate_unknown_mappings_and_extra_attributes_atomically() {
    let (mut s, target) = setup();
    let valid = params(&mut s, &target);
    let mut bad_cases = Vec::new();
    for (key, value) in [
        ("targetFamily", json!("Does Not Exist N02")),
        ("targetFamily", json!("JetBrains Mono Regular")),
        ("confirmFontChange", json!(false)),
        ("expectedRevision", json!(0)),
        ("fontFamilyMap", json!([])),
        ("text", json!("MUST NOT CHANGE")),
        ("size", json!(400)),
    ] {
        let mut request = valid.clone();
        request[key] = value;
        bad_cases.push(request);
    }
    for style in ["Nonexistent", "Heavy Italic N02"] {
        let mut request = valid.clone();
        request["fontFamilyMap"][0]["style"] = json!(style);
        bad_cases.push(request);
    }
    let mut duplicate = valid.clone();
    duplicate["fontFamilyMap"][1]["source"] = duplicate["fontFamilyMap"][0]["source"].clone();
    bad_cases.push(duplicate);
    let mut unknown = valid.clone();
    unknown["fontFamilyMap"][0]["source"] = json!(999);
    bad_cases.push(unknown);
    let mut extra = valid.clone();
    extra["fontFamilyMap"][0]["font"] = json!("Inter");
    bad_cases.push(extra);
    for key in ["expectedRevision", "fontFamilyMap", "targetFamily", "confirmFontChange", "comp", "layer", "prop"] {
        let mut missing = valid.clone();
        missing.as_object_mut().unwrap().remove(key);
        bad_cases.push(missing);
    }
    for request in bad_cases {
        let before = s.project.to_json();
        let history = s.history.undo.len();
        let prefs = s.prefs.clone();
        assert!(s.execute_checked("layer.setText", request).is_err());
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.history.undo.len(), history);
        assert_eq!(s.prefs, prefs);
    }
}

#[test]
fn rejects_stale_revision_selection_project_and_deleted_targets() {
    for change in ["revision", "selection", "multiple", "project", "comp", "prop", "deleted"] {
        let (mut s, target) = setup();
        let mut request = params(&mut s, &target);
        match change {
            "revision" => {
                s.execute("layer.setText", json!({"layer":target.layer,"size":99})).unwrap();
            }
            "selection" => s.state.selected_layers.clear(),
            "multiple" => s.state.selected_layers.push(LayerId(999)),
            "project" => {
                s.execute("file.newProject", json!({})).unwrap();
                s.execute("comp.new", json!({})).unwrap();
                s.execute("layer.newText", json!({})).unwrap();
            }
            "comp" => request["comp"] = json!(999),
            "prop" => request["prop"] = json!(999),
            _ => {
                Arc::make_mut(&mut s.project).comp_mut(ItemId(target.comp)).unwrap().layers.clear();
            }
        }
        let before = s.project.to_json();
        let history = s.history.undo.len();
        assert!(s.execute_checked("layer.setText", request).is_err(), "{change}");
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.history.undo.len(), history);
    }
}

#[test]
fn blocks_expressions_custom_axes_legacy_values_locked_layers_and_large_inputs_without_repair() {
    for change in ["expression", "axes", "runAxes", "legacy", "locked", "keys", "records", "styles", "editing"] {
        let (mut s, target) = setup();
        let request = params(&mut s, &target);
        match change {
            "expression" => property_mut(&mut s, &target).expr = Some(l8engine_project::Expression { text: "value".into(), enabled: false }),
            "axes" => {
                let KV::Text(doc) = &mut property_mut(&mut s, &target).value else { panic!() };
                doc.variations.push(("wght".into(), 650.0));
            }
            "runAxes" => {
                let KV::Text(doc) = &mut property_mut(&mut s, &target).value else { panic!() };
                doc.runs[0].style.variations.push(("wdth".into(), 80.0));
            }
            "legacy" => property_mut(&mut s, &target).value = KV::Str("legacy".into()),
            "locked" => Arc::make_mut(&mut s.project).comp_mut(ItemId(target.comp)).unwrap().layer_mut(LayerId(target.layer)).unwrap().switches.locked = true,
            "keys" => {
                let value = property(&s, &target).value.clone();
                property_mut(&mut s, &target).keys = vec![l8engine_keyframe::Keyframe::new(crate::time::Tick::ZERO, value); 201];
            }
            "records" => {
                let KV::Text(doc) = &mut property_mut(&mut s, &target).value else { panic!() };
                doc.runs = vec![doc.runs[0].clone(); 4096];
            }
            "styles" => {
                let KV::Text(doc) = &mut property_mut(&mut s, &target).value else { panic!() };
                doc.runs = (0..33)
                    .map(|i| {
                        let mut run = doc.runs[0].clone();
                        run.style.style = format!("Style{i}");
                        run
                    })
                    .collect();
            }
            _ => {
                s.execute("text.edit", json!({"layer":target.layer})).unwrap();
            }
        }
        let before = s.project.to_json();
        let history = s.history.undo.len();
        assert!(s.execute_checked(COMMAND, json!({"comp":target.comp,"layer":target.layer,"prop":target.prop})).is_err(), "{change}");
        assert!(s.execute_checked("layer.setText", request).is_err(), "{change}");
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.history.undo.len(), history);
    }
}
