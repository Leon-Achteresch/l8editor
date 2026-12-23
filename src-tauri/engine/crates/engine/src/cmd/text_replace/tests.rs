use super::*;
use l8engine_project::Project;
use std::sync::{Arc, atomic::AtomicBool};

fn setup() -> (Session, Vec<u64>, Vec<u64>) {
    let mut s = Session::default();
    let (mut comps, mut layers) = (vec![], vec![]);
    for name in ["First", "Second", "Outside"] {
        let comp = s.execute_checked("comp.new", json!({"name":name,"duration":3})).unwrap()["comp"].as_u64().unwrap();
        let layer = s.execute_checked("layer.newText", json!({"text":"AA🌿 AA\nAA","edit":false})).unwrap()["layer"].as_u64().unwrap();
        let p = Arc::make_mut(&mut s.project).comp_mut(ItemId(comp)).unwrap().layer_mut(LayerId(layer)).unwrap().props.prop_mut("text/sourceText").unwrap();
        let KV::Text(doc) = &mut p.value else { panic!() };
        doc.apply_style(0..2, |style| {
            style.style = "Bold".into();
            style.size = 42.0;
        });
        doc.apply_style(4..6, |style| {
            style.style = "Italic".into();
            style.baseline_shift = 3.0;
        });
        doc.apply_para(7..9, |para| para.indent_first = 12.0);
        comps.push(comp);
        layers.push(layer);
    }
    comps.pop();
    layers.pop();
    (s, comps, layers)
}
fn find(s: &mut Session, comps: &[u64], needle: &str) -> Value {
    s.execute_checked("text.searchContent", json!({"comps":comps,"needle":needle})).unwrap()
}
fn selection(search: &Value) -> Vec<Value> {
    search["targets"]
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|t| {
            t["hits"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|h| h["supported"] == true)
                .map(|h| json!({"comp":t["comp"],"layer":t["layer"],"prop":t["prop"],"start":h["start"],"end":h["end"]}))
        })
        .collect()
}
fn preview_params(search: &Value, replacement: &str) -> Value {
    json!({"comps":search["comps"].as_array().unwrap().iter().map(|c|c["id"].clone()).collect::<Vec<_>>(),"needle":search["needle"],"selected":selection(search),"replacement":replacement,"expectedSearch":search})
}
fn build_plan(s: &mut Session, comps: &[u64], replacement: &str) -> Value {
    let search = find(s, comps, "AA");
    s.execute_checked("text.replacePlan", preview_params(&search, replacement)).unwrap()
}
fn apply_params(plan: &Value) -> Value {
    json!({"comps":plan["search"]["comps"].as_array().unwrap().iter().map(|c|c["id"].clone()).collect::<Vec<_>>(),"needle":plan["search"]["needle"],"selected":plan["selected"],"replacement":plan["replacement"],"expectedPlan":plan,"confirmReplace":true})
}
fn reject(s: &mut Session, params: Value) {
    let (before, rev, history, state, prefs) =
        (s.project.to_json(), s.revision, s.history.undo.len(), serde_json::to_value(&s.state).unwrap(), s.prefs.clone());
    assert!(s.execute_checked("text.replaceMatches", params).is_err());
    assert_eq!(
        (s.project.to_json(), s.revision, s.history.undo.len(), serde_json::to_value(&s.state).unwrap(), s.prefs.clone()),
        (before, rev, history, state, prefs)
    );
}

#[test]
fn explicit_search_plan_and_one_atomic_undo_preserve_rich_text_and_outside_comps() {
    let (mut s, comps, layers) = setup();
    let before = s.project.clone();
    let revision = s.revision;
    let history = s.history.undo.len();
    let state = serde_json::to_value(&s.state).unwrap();
    let search = find(&mut s, &comps, "AA");
    assert_eq!(search["total"], 6);
    assert_eq!(search["unsupported"], json!([]));
    assert_eq!(search["targets"][0]["hits"][1]["start"], 4); // Unicode scalar offsets, not UTF-8/UTF-16.
    let plan = s.execute_checked("text.replacePlan", preview_params(&search, "$1🌿")).unwrap();
    assert_eq!((s.project.to_json(), s.revision, s.history.undo.len(), serde_json::to_value(&s.state).unwrap()), (before.to_json(), revision, history, state));
    assert_eq!(s.execute_checked("text.replaceMatches", apply_params(&plan)).unwrap()["changedTargets"], 2);
    assert_eq!(s.history.undo.len(), history + 1);
    for (comp, layer) in comps.iter().zip(layers) {
        let p = s.project.comp(ItemId(*comp)).unwrap().layer(LayerId(layer)).unwrap().props.prop("text/sourceText").unwrap();
        let old = before.comp(ItemId(*comp)).unwrap().layer(LayerId(layer)).unwrap().props.prop("text/sourceText").unwrap();
        let (KV::Text(doc), KV::Text(old_doc)) = (&p.value, &old.value) else { panic!() };
        assert_eq!(doc.text, "$1🌿🌿 $1🌿\n$1🌿");
        assert_eq!(doc.style_at(0), old_doc.style_at(0));
        assert_eq!(doc.style_at(5), old_doc.style_at(4));
        assert_eq!(doc.paras(), old_doc.paras());
        assert_eq!(p.keys, old.keys);
        let mut expected = old.clone();
        expected.value = p.value.clone();
        assert_eq!(p, &expected);
    }
    let after = s.project.to_json();
    assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
    s.undo();
    assert_eq!(s.project.to_json(), before.to_json());
    s.redo();
    assert_eq!(s.project.to_json(), after);
    let outside = before.comps().find(|(id, _)| !comps.contains(&id.0)).unwrap().0;
    assert_eq!(s.project.comp(*outside), before.comp(*outside));
}

#[test]
fn exact_subset_deletion_and_noop_never_research_inserted_text_or_make_empty_history() {
    let (mut s, comps, _) = setup();
    let search = find(&mut s, &comps, "AA");
    let mut p = preview_params(&search, "");
    p["selected"] = json!([selection(&search)[1]]);
    let plan = s.execute_checked("text.replacePlan", p).unwrap();
    assert_eq!(plan["changes"][0]["after"]["text"], "AA🌿 \nAA");
    s.execute_checked("text.replaceMatches", apply_params(&plan)).unwrap();
    let plan = build_plan(&mut s, &comps, "AA");
    let before = (s.project.to_json(), s.revision, s.history.undo.len());
    assert_eq!(plan["changedTargets"], 0);
    s.execute_checked("text.replaceMatches", apply_params(&plan)).unwrap();
    assert_eq!((s.project.to_json(), s.revision, s.history.undo.len()), before);
}

#[test]
fn style_boundaries_and_unsupported_layers_are_honest_and_never_simplified() {
    let (mut s, comps, layers) = setup();
    let cross = find(&mut s, &comps, "A🌿");
    assert_eq!(cross["total"], 2);
    assert_eq!(cross["targets"][0]["hits"][0]["supported"], false);
    let mut request = preview_params(&cross, "X");
    request["selected"] = json!([{"comp":comps[0],"layer":layers[0],"prop":cross["targets"][0]["prop"],"start":1,"end":3}]);
    assert!(s.execute_checked("text.replacePlan", request).is_err());
    s.execute_checked("prop.addKey", json!({"comp":comps[1],"layer":layers[1],"path":"text/sourceText","time":0,"value":"AA"})).unwrap();
    let result = find(&mut s, &comps, "AA");
    assert_eq!(result["targets"].as_array().unwrap().len(), 1);
    assert!(result["unsupported"][0]["reason"].as_str().unwrap().contains("Text-Keyframes"));
    let plan = build_plan(&mut s, &comps, "X");
    let keyed = s.project.comp(ItemId(comps[1])).unwrap().clone();
    s.execute_checked("text.replaceMatches", apply_params(&plan)).unwrap();
    assert_eq!(s.project.comp(ItemId(comps[1])), Some(&keyed));
}

#[test]
fn invalid_last_target_or_changed_text_style_revision_project_or_selection_rejects_all() {
    let (mut s, comps, layers) = setup();
    let plan = build_plan(&mut s, &comps, "X");
    let valid = apply_params(&plan);
    for (field, value) in [
        ("confirmReplace", json!(false)),
        ("replacement", json!("Y")),
        ("selected", json!([])),
        ("comps", json!([comps[1], comps[0]])),
        ("expectedPlan", json!({})),
        ("text", json!("unrelated")),
    ] {
        let mut p = valid.clone();
        p[field] = value;
        reject(&mut s, p);
    }
    let mut p = valid.clone();
    p["selected"][5]["layer"] = json!(999);
    reject(&mut s, p);
    let mut p = valid.clone();
    p["selected"][1] = p["selected"][0].clone();
    reject(&mut s, p);
    let layer = Arc::make_mut(&mut s.project).comp_mut(ItemId(comps[1])).unwrap().layer_mut(LayerId(layers[1])).unwrap();
    layer.switches.locked = true;
    reject(&mut s, valid.clone());
    layer_unlock(&mut s, comps[1], layers[1]);
    s.execute_checked("layer.setText", json!({"comp":comps[1],"layer":layers[1],"size":99})).unwrap();
    reject(&mut s, valid.clone());
    let fresh = build_plan(&mut s, &comps, "X");
    let project = (*s.project).clone();
    s.replace_project(project, None);
    reject(&mut s, apply_params(&fresh));
}
fn layer_unlock(s: &mut Session, comp: u64, layer: u64) {
    Arc::make_mut(&mut s.project).comp_mut(ItemId(comp)).unwrap().layer_mut(LayerId(layer)).unwrap().switches.locked = false;
}

#[test]
fn stale_original_search_cannot_reinterpret_match_positions_and_cancellation_is_read_only() {
    let (mut s, comps, layers) = setup();
    let search = find(&mut s, &comps, "AA");
    s.execute_checked("layer.setText", json!({"comp":comps[1],"layer":layers[1],"text":"AA shifted AA"})).unwrap();
    let before = s.project.to_json();
    assert!(s.execute_checked("text.replacePlan", preview_params(&search, "X")).is_err());
    assert_eq!(s.project.to_json(), before);
    let plan = build_plan(&mut s, &comps, "X");
    s.tracking_abort = Some(Arc::new(AtomicBool::new(true)));
    reject(&mut s, apply_params(&plan));
    s.tracking_abort = None;
    s.execute_checked("text.edit", json!({"comp":comps[1],"layer":layers[1]})).unwrap();
    reject(&mut s, apply_params(&plan));
}

#[test]
fn bounds_literal_case_and_nonoverlap_are_explicit_and_never_truncate() {
    let (mut s, comps, layers) = setup();
    for p in [
        json!({"comps":[],"needle":"AA"}),
        json!({"comps":[comps[0],comps[0]],"needle":"AA"}),
        json!({"comps":[999],"needle":"AA"}),
        json!({"comps":comps,"needle":""}),
        json!({"comps":comps,"needle":"\n"}),
        json!({"comps":comps,"needle":"x".repeat(257)}),
    ] {
        assert!(s.execute_checked("text.searchContent", p).is_err());
    }
    assert_eq!(find(&mut s, &comps, "aa")["total"], 0);
    assert_eq!(find(&mut s, &comps, "[A].*")["total"], 0);
    s.execute_checked("layer.setText", json!({"comp":comps[0],"layer":layers[0],"text":"AAAAA"})).unwrap();
    assert_eq!(find(&mut s, &[comps[0]], "AA")["total"], 2);
    s.execute_checked("layer.setText", json!({"comp":comps[0],"layer":layers[0],"text":"A".repeat(201)})).unwrap();
    assert!(s.execute_checked("text.searchContent", json!({"comps":[comps[0]],"needle":"A"})).is_err());
}

#[test]
fn expressions_locks_animators_and_noncanonical_records_are_reported_without_evaluation_or_repair() {
    for kind in ["locked", "expression", "animator", "noncanonical", "legacy"] {
        let (mut s, comps, layers) = setup();
        if kind == "expression" {
            s.execute_checked("prop.setExpression", json!({"comp":comps[1],"layer":layers[1],"path":"text/sourceText","expression":"'AA'","enabled":false}))
                .unwrap();
        } else if kind == "animator" {
            s.execute_checked("layer.applyTextPreset", json!({"comp":comps[1],"layer":layers[1],"preset":"typewriter"})).unwrap();
        } else {
            let layer = Arc::make_mut(&mut s.project).comp_mut(ItemId(comps[1])).unwrap().layer_mut(LayerId(layers[1])).unwrap();
            match kind {
                "locked" => layer.switches.locked = true,
                "legacy" => layer.props.prop_mut("text/sourceText").unwrap().value = KV::Str("AA".into()),
                _ => {
                    let KV::Text(doc) = &mut layer.props.prop_mut("text/sourceText").unwrap().value else { panic!() };
                    let mut dormant = doc.runs[0].clone();
                    dormant.len = 0;
                    doc.runs.push(dormant);
                }
            }
        }
        s.expr_check = Some(|_| panic!("search must never evaluate or diagnose expressions"));
        let before = (s.project.to_json(), s.revision, s.history.undo.len());
        let search = find(&mut s, &comps, "AA");
        assert_eq!(search["unsupported"].as_array().unwrap().len(), 1, "{kind}");
        assert_eq!(search["unsupported"][0]["layer"], layers[1]);
        assert_eq!((s.project.to_json(), s.revision, s.history.undo.len()), before);
    }
}

#[test]
fn full_document_and_style_binding_work_without_ui_selection_and_reject_unrevisioned_changes() {
    let (mut s, comps, layers) = setup();
    let plan = build_plan(&mut s, &comps, "X");
    let p = Arc::make_mut(&mut s.project).comp_mut(ItemId(comps[1])).unwrap().layer_mut(LayerId(layers[1])).unwrap().props.prop_mut("text/sourceText").unwrap();
    let KV::Text(doc) = &mut p.value else { panic!() };
    doc.apply_style(0..2, |style| style.fill = [0.2, 0.3, 0.4, 1.0]);
    reject(&mut s, apply_params(&plan));
    let plan = build_plan(&mut s, &comps, "X");
    let open: Vec<_> = s.project.comps().map(|(id, _)| id.0).collect();
    for id in open {
        s.execute_checked("comp.close", json!({"comp":id})).unwrap();
    }
    assert!(s.state.active_comp.is_none());
    assert_eq!(s.execute_checked("text.replaceMatches", apply_params(&plan)).unwrap()["changedTargets"], 2);
}

#[test]
fn actual_style_documents_survive_javascript_json_number_roundtrip_without_weakening_plan_binding() {
    fn js_numbers(value: &mut Value) {
        match value {
            Value::Array(values) => values.iter_mut().for_each(js_numbers),
            Value::Object(values) => values.values_mut().for_each(js_numbers),
            Value::Number(number) if number.is_f64() => {
                let n = number.as_f64().unwrap();
                if n.fract() == 0.0 && n.abs() <= 9_007_199_254_740_991.0 {
                    *value = json!(n as i64);
                }
            }
            _ => {}
        }
    }
    assert_ne!(json!(42.0), json!(42));
    let (mut s, comps, _) = setup();
    let search = find(&mut s, &comps, "AA");
    let mut request = preview_params(&search, "X");
    js_numbers(&mut request);
    let plan = s.execute_checked("text.replacePlan", request).unwrap();
    let mut apply = apply_params(&plan);
    js_numbers(&mut apply);
    assert_eq!(s.execute_checked("text.replaceMatches", apply).unwrap()["changedTargets"], 2);
    assert!(!wire::equivalent(&json!({"id":9_007_199_254_740_992u64}), &json!({"id":9_007_199_254_740_993u64})));
    assert!(!wire::equivalent(&json!({"size":42.00000001}), &json!({"size":42})));
    assert!(!wire::equivalent(&json!({"id":9_007_199_254_740_992u64}), &json!({"id":9_007_199_254_740_992.0})));
}

#[test]
fn the_ui_stress_budget_accepts_128_text_layers_and_200_matches_as_one_native_edit() {
    let mut s = Session::default();
    // Leave room for the fixture's 129 creation edits before counting the apply.
    s.prefs.general.undo_levels = 256;
    let comp = s.execute_checked("comp.new", json!({"name":"Stress","duration":2,"frameRate":25})).unwrap()["comp"].as_u64().unwrap();
    for i in 0..128 {
        let text = "AA ".repeat(if i < 72 { 2 } else { 1 });
        s.execute_checked("layer.newText", json!({"text":text,"edit":false})).unwrap();
    }
    let before = s.project.to_json();
    let unchanged = (s.revision, s.history.undo.len(), serde_json::to_value(&s.state).unwrap());
    let search = find(&mut s, &[comp], "AA");
    assert_eq!(search["total"], 200);
    assert_eq!(search["textLayers"], 128);
    assert_eq!(search["targets"].as_array().unwrap().len(), 128);
    assert_eq!(selection(&search).len(), 200);
    assert_eq!(search["unsupported"], json!([]));
    let noop = s.execute_checked("text.replacePlan", preview_params(&search, "AA")).unwrap();
    assert_eq!(noop["changedTargets"], 0);
    s.execute_checked("text.replaceMatches", apply_params(&noop)).unwrap();
    assert_eq!(s.project.to_json(), before);
    assert_eq!((s.revision, s.history.undo.len(), serde_json::to_value(&s.state).unwrap()), unchanged);
    let plan = s.execute_checked("text.replacePlan", preview_params(&search, "X")).unwrap();
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.execute_checked("text.replaceMatches", apply_params(&plan)).unwrap()["changedTargets"], 128);
    assert_eq!(s.history.undo.len(), unchanged.1 + 1);
    assert_eq!(find(&mut s, &[comp], "X")["total"], 200);
    let after = s.project.to_json();
    s.undo();
    assert_eq!(s.project.to_json(), before);
    s.redo();
    assert_eq!(s.project.to_json(), after);
}
