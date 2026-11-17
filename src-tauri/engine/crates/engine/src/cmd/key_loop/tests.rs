use super::*;
use l8engine_project::Project;
use std::sync::{Arc, atomic::AtomicBool};

fn setup() -> (Session, Target) {
    let mut s = Session::default();
    s.expr_check = Some(l8engine_expr::check_syntax);
    s.expr = Some(Arc::new(l8engine_expr::Expressions));
    let comp = s.execute_checked("comp.new", json!({"name":"Loop test","duration":20,"frameRate":25})).unwrap()["comp"].as_u64().unwrap();
    let layer = s.execute_checked("layer.newSolid", json!({"name":"Animated","width":100,"height":100})).unwrap()["layer"].as_u64().unwrap();
    for (time, value) in [(-1.0, -100.0), (0.0, 0.0), (1.0, 100.0), (2.0, 200.0)] {
        s.execute_checked("prop.addKey", json!({"comp":comp,"layer":layer,"path":"transform/rotation","time":time,"timeBase":"layer","value":value})).unwrap();
    }
    let l = Arc::make_mut(&mut s.project).comp_mut(ItemId(comp)).unwrap().layer_mut(LayerId(layer)).unwrap();
    l.start_time = Tick::from_seconds_f64(2.0);
    l.stretch = 200.0;
    let p = l.props.prop_mut("transform/rotation").unwrap();
    // Keep metadata deliberately different; the helper must not rewrite it.
    p.keys[1].label = 3;
    p.keys[2].continuous = true;
    let prop = p.uid;
    s.state.selected_layers = vec![LayerId(layer)];
    s.state.selected_props = vec![(LayerId(layer), prop)];
    s.state.selected_keys = [0.0, 1.0].into_iter().map(|t| crate::KeyRef { layer: LayerId(layer), prop, time: Tick::from_seconds_f64(t) }).collect();
    (s, Target { comp, layer, prop })
}
fn source_json(s: &mut Session, t: &Target) -> Value {
    s.execute_checked("keys.loopSource", serde_json::to_value(t).unwrap()).unwrap()
}
fn plan(s: &mut Session, t: &Target, period: f64, offset: f64) -> Value {
    let original = source_json(s, t);
    s.execute_checked("keys.loopPlan", json!({"target":t,"periodSeconds":period,"offsetSeconds":offset,"expectedSource":original})).unwrap()
}
fn apply_params(p: &Value) -> Value {
    json!({"target":p["source"]["target"],"periodSeconds":p["settings"]["periodSeconds"],"offsetSeconds":p["settings"]["offsetSeconds"],"expectedPlan":p,"confirmLoop":true})
}
fn property<'a>(s: &'a Session, t: &Target) -> &'a Property {
    s.project.comp(ItemId(t.comp)).unwrap().layer(LayerId(t.layer)).unwrap().props.find(t.prop).unwrap()
}
fn reject(s: &mut Session, p: Value) {
    let before = (s.project.to_json(), s.revision, s.history.undo.len(), serde_json::to_value(&s.state).unwrap(), s.prefs.clone());
    assert!(s.execute_checked("keys.setupLoop", p).is_err());
    assert_eq!((s.project.to_json(), s.revision, s.history.undo.len(), serde_json::to_value(&s.state).unwrap(), s.prefs.clone()), before);
}

#[test]
fn full_plan_is_read_only_and_one_expression_edit_preserves_all_keys_with_undo_redo_and_serialization() {
    let (mut s, t) = setup();
    s.execute_checked("keys.select",json!({"comp":t.comp,"keys":[{"layer":t.layer,"prop":t.prop,"time":0},{"layer":t.layer,"prop":t.prop,"time":1}],"timeBase":"layer","selectProperties":true})).unwrap();
    let before = s.project.to_json();
    let old = property(&s, &t).clone();
    let revision = s.revision;
    let history = s.history.undo.len();
    let state = serde_json::to_value(&s.state).unwrap();
    let p = plan(&mut s, &t, 2.0, 0.25);
    assert_eq!(p["source"]["rangeStart"], 2.0);
    assert_eq!(p["source"]["rangeEnd"], 4.0);
    assert_eq!((s.project.to_json(), s.revision, s.history.undo.len(), serde_json::to_value(&s.state).unwrap()), (before.clone(), revision, history, state));
    assert_eq!(s.execute_checked("keys.setupLoop", apply_params(&p)).unwrap()["changed"], true);
    let mut expected = old;
    expected.expr = Some(Expression { text: p["expression"].as_str().unwrap().into(), enabled: true });
    assert_eq!(property(&s, &t), &expected);
    assert_eq!(s.history.undo.len(), history + 1);
    let after = s.project.to_json();
    assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
    s.undo();
    assert_eq!(s.project.to_json(), before);
    s.redo();
    assert_eq!(s.project.to_json(), after);
}

#[test]
fn actual_expression_engine_evaluates_period_offset_negative_times_and_exact_cycle_boundaries() {
    for (period, offset) in [(2.0, 0.0), (4.0, 0.25), (1.5, -0.5), (0.5, -4.0)] {
        let (mut s, t) = setup();
        let p = plan(&mut s, &t, period, offset);
        s.execute_checked("keys.setupLoop", apply_params(&p)).unwrap();
        for (sample, phase_value) in p["samples"].as_array().unwrap().iter().zip([75.0, 0.0, 25.0, 50.0, 0.0, 25.0]) {
            let time = sample["compSeconds"].as_f64().unwrap();
            let expected: KV = serde_json::from_str(sample["valueJson"].as_str().unwrap()).unwrap();
            let actual = l8engine_expr::eval_property(&s.project, ItemId(t.comp), LayerId(t.layer), "transform/rotation", time).unwrap();
            // Independent values of the linear 0..100 window: changing period must
            // stretch time while these fractional-cycle values stay unchanged.
            assert!((actual.as_f64() - phase_value).abs() < 1e-6, "period {period}, offset {offset}, time {time}: {actual:?} vs phase value {phase_value}");
            assert!((actual.as_f64() - expected.as_f64()).abs() < 1e-6, "period {period}, offset {offset}, time {time}: {actual:?} vs {expected:?}");
        }
        let start = 2.0 + offset;
        for time in [start - period, start, start + period, start + period * 2.0] {
            let actual = l8engine_expr::eval_property(&s.project, ItemId(t.comp), LayerId(t.layer), "transform/rotation", time).unwrap();
            assert!(actual.as_f64().abs() < 1e-6, "half-open cycle boundary at {time}: {actual:?}");
        }
    }
}

#[test]
fn own_exact_helper_updates_without_resampling_and_identical_settings_are_a_noop() {
    let (mut s, t) = setup();
    let p = plan(&mut s, &t, 2.0, 0.25);
    s.execute_checked("keys.setupLoop", apply_params(&p)).unwrap();
    let keys = property(&s, &t).keys.clone();
    let p = plan(&mut s, &t, 2.0, 0.25);
    assert_eq!(p["changed"], false);
    let before = (s.project.to_json(), s.revision, s.history.undo.len());
    s.execute_checked("keys.setupLoop", apply_params(&p)).unwrap();
    assert_eq!((s.project.to_json(), s.revision, s.history.undo.len()), before);
    let p = plan(&mut s, &t, 4.0, -0.75);
    assert_eq!(p["changed"], true);
    s.execute_checked("keys.setupLoop", apply_params(&p)).unwrap();
    assert_eq!(property(&s, &t).keys, keys);
}

#[test]
fn stale_selection_comp_layer_property_revision_original_values_and_cancel_reject_without_mutation() {
    for change in ["selection", "comp", "layer", "property", "revision", "value", "cancel", "project"] {
        let (mut s, t) = setup();
        let p = plan(&mut s, &t, 2.0, 0.0);
        match change {
            "selection" => {
                s.state.selected_keys.pop();
            }
            "comp" => s.state.active_comp = None,
            "layer" => s.state.selected_layers.clear(),
            "property" => s.state.selected_props.clear(),
            "revision" => {
                s.execute_checked("comp.settings", json!({"comp":t.comp,"name":"Changed"})).unwrap();
            }
            "value" => {
                let p = Arc::make_mut(&mut s.project).comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap().props.find_mut(t.prop).unwrap();
                p.keys[1].value = KV::Scalar(9.0);
            }
            "cancel" => s.tracking_abort = Some(Arc::new(AtomicBool::new(true))),
            _ => {
                let project = (*s.project).clone();
                s.replace_project(project, None);
            }
        }
        reject(&mut s, apply_params(&p));
    }
}

#[test]
fn invalid_period_offset_plan_and_incomplete_or_duplicate_key_ranges_are_refused() {
    let (mut s, t) = setup();
    let p = plan(&mut s, &t, 2.0, 0.0);
    for (field, value) in [
        ("periodSeconds", json!(0)),
        ("periodSeconds", json!(-1)),
        ("periodSeconds", json!(0.00001)),
        ("periodSeconds", json!(86401)),
        ("offsetSeconds", json!(86401)),
        ("offsetSeconds", Value::Null),
        ("confirmLoop", json!(false)),
        ("expectedPlan", json!({})),
        ("text", json!("unrelated")),
    ] {
        let mut request = apply_params(&p);
        request[field] = value;
        reject(&mut s, request);
    }
    let original = source_json(&mut s, &t);
    s.state.selected_keys[1].time = Tick::from_seconds_f64(2.0);
    assert!(s.execute_checked("keys.loopPlan", json!({"target":t,"periodSeconds":2,"offsetSeconds":0,"expectedSource":original})).is_err());
    s.state.selected_keys[1] = s.state.selected_keys[0];
    assert!(s.execute_checked("keys.loopSource", serde_json::to_value(&t).unwrap()).is_err());
}

#[test]
fn expressions_muted_degenerate_keys_locks_reverse_stretch_and_time_remap_are_honest_rejections() {
    for kind in ["foreign", "disabled", "edited", "muted", "duplicate", "degenerate", "locked", "reverse", "timeRemap"] {
        let (mut s, mut t) = setup();
        if kind == "edited" {
            let p = plan(&mut s, &t, 2.0, 0.0);
            s.execute_checked("keys.setupLoop", apply_params(&p)).unwrap();
        }
        let layer = Arc::make_mut(&mut s.project).comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap();
        match kind {
            "locked" => layer.switches.locked = true,
            "reverse" => layer.stretch = -100.0,
            "timeRemap" => {
                let p = layer.props.find_mut(t.prop).unwrap();
                p.match_id = "timeRemap".into();
            }
            _ => {
                let p = layer.props.find_mut(t.prop).unwrap();
                match kind {
                    "foreign" => p.expr = Some(Expression { text: "value * 2".into(), enabled: true }),
                    "disabled" => p.expr = Some(Expression { text: "value".into(), enabled: false }),
                    "edited" => p.expr.as_mut().unwrap().text.push_str("\n// user edit"),
                    "muted" => p.keys[1].muted = true,
                    "duplicate" => p.keys[2].time = p.keys[1].time,
                    _ => {
                        p.keys[2].time = p.keys[1].time + Tick(1);
                        s.state.selected_keys[1].time = p.keys[2].time;
                    }
                }
            }
        }
        if kind == "timeRemap" {
            s.state.selected_props = vec![(LayerId(t.layer), t.prop)];
            t.prop = property(&s, &t).uid;
        }
        assert!(s.execute_checked("keys.loopSource", serde_json::to_value(&t).unwrap()).is_err(), "{kind}");
    }
}

#[test]
fn cycle_sampling_matches_existing_loop_in_out_for_the_same_window_and_preserves_vector_dimensions() {
    let (mut s, t) = setup();
    let p = Arc::make_mut(&mut s.project).comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap().props.find_mut(t.prop).unwrap();
    p.keys = p.keys[1..3].to_vec();
    let planned = plan(&mut s, &t, 2.0, 0.0);
    s.execute_checked("keys.setupLoop", apply_params(&planned)).unwrap();
    for (time, legacy) in [(4.5, "loopOut('cycle')"), (6.5, "loopOut('cycle')"), (-0.5, "loopIn('cycle')"), (1.5, "loopIn('cycle')")] {
        let current = l8engine_expr::eval_property(&s.project, ItemId(t.comp), LayerId(t.layer), "transform/rotation", time).unwrap();
        let mut legacy_project = (*s.project).clone();
        legacy_project.comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap().props.find_mut(t.prop).unwrap().expr =
            Some(Expression { text: legacy.into(), enabled: true });
        let old = l8engine_expr::eval_property(&legacy_project, ItemId(t.comp), LayerId(t.layer), "transform/rotation", time).unwrap();
        assert_eq!(current, old);
    }
    let (mut s, old) = setup();
    let layer = Arc::make_mut(&mut s.project).comp_mut(ItemId(old.comp)).unwrap().layer_mut(LayerId(old.layer)).unwrap();
    layer.switches.three_d = true;
    let keys = layer.props.find(old.prop).unwrap().keys.clone();
    let p = layer.props.prop_mut("transform/position").unwrap();
    p.keys = keys
        .into_iter()
        .map(|mut k| {
            let v = k.value.as_f64();
            k.value = KV::Vec3([v, v * 2.0, v * 3.0]);
            k
        })
        .collect();
    let prop = p.uid;
    s.state.selected_props = vec![(LayerId(old.layer), prop)];
    for k in &mut s.state.selected_keys {
        k.prop = prop;
    }
    let t = Target { prop, ..old };
    let planned = plan(&mut s, &t, 4.0, -1.0);
    s.execute_checked("keys.setupLoop", apply_params(&planned)).unwrap();
    let value = l8engine_expr::eval_property(&s.project, ItemId(t.comp), LayerId(t.layer), "transform/position", 2.0).unwrap();
    let KV::Vec3(v) = value else { panic!("vector dimensions lost") };
    for (actual, expected) in v.into_iter().zip([25.0, 50.0, 75.0]) {
        assert!((actual - expected).abs() < 1e-6);
    }
}

#[test]
fn source_contract_matches_frontend_fixture_and_javascript_roundtrip_preserves_large_tick_identities() {
    let (mut s, t) = setup();
    let actual: Source = serde_json::from_value(source_json(&mut s, &t)).unwrap();
    let mut expected: Source =
        serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../../src/editor/keyframes/loop/test/source.json"))).unwrap();
    expected.target = actual.target.clone();
    expected.revision = actual.revision;
    expected.property_json = actual.property_json.clone();
    expected.property_name = actual.property_name.clone();
    assert_eq!(actual, expected);
    let layer = Arc::make_mut(&mut s.project).comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap();
    layer.start_time = Tick::ZERO;
    layer.stretch = 100.0;
    for key in &mut layer.props.find_mut(t.prop).unwrap().keys {
        key.time += Tick::from_seconds_f64(40000.0);
    }
    for key in &mut s.state.selected_keys {
        key.time += Tick::from_seconds_f64(40000.0);
    }
    let original = source_json(&mut s, &t);
    assert!(original["selection"][0].as_str().unwrap().parse::<i64>().unwrap() > 9_007_199_254_740_991);
    fn js_numbers(v: &mut Value) {
        match v {
            Value::Array(a) => a.iter_mut().for_each(js_numbers),
            Value::Object(o) => o.values_mut().for_each(js_numbers),
            Value::Number(n) if n.is_f64() => {
                let x = n.as_f64().unwrap();
                if x.fract() == 0.0 && x.abs() <= 9_007_199_254_740_991.0 {
                    *v = json!(x as i64);
                }
            }
            _ => {}
        }
    }
    let mut request = json!({"target":t,"periodSeconds":3.0,"offsetSeconds":-0.125,"expectedSource":original});
    js_numbers(&mut request);
    let p = s.execute_checked("keys.loopPlan", request).unwrap();
    let mut request = apply_params(&p);
    js_numbers(&mut request);
    s.execute_checked("keys.setupLoop", request).unwrap();
    let value = l8engine_expr::eval_property(&s.project, ItemId(t.comp), LayerId(t.layer), "transform/rotation", 40000.625).unwrap();
    assert!((value.as_f64() - 25.0).abs() < 1e-6);
    assert!(expression::seconds(f64::NAN, true).is_err());
    assert!(expression::seconds(f64::INFINITY, false).is_err());
}

#[test]
fn missing_runtime_or_syntax_failure_never_attaches_a_disabled_or_partial_expression() {
    let (mut s, t) = setup();
    let p = plan(&mut s, &t, 2.0, 0.0);
    s.expr = None;
    reject(&mut s, apply_params(&p));
    let source = source_json(&mut s, &t);
    assert!(s.execute_checked("keys.loopPlan", json!({"target":t,"periodSeconds":2,"offsetSeconds":0,"expectedSource":source})).is_err());
    s.expr = Some(Arc::new(l8engine_expr::Expressions));
    s.expr_check = Some(|_| Err("synthetic checker failure".into()));
    reject(&mut s, apply_params(&p));
}

#[test]
fn two_dimensional_vector_preview_uses_the_existing_runtime_hidden_component_contract() {
    let (mut s, old) = setup();
    let layer = Arc::make_mut(&mut s.project).comp_mut(ItemId(old.comp)).unwrap().layer_mut(LayerId(old.layer)).unwrap();
    let keys = layer.props.find(old.prop).unwrap().keys.clone();
    let p = layer.props.prop_mut("transform/position").unwrap();
    p.shown_dims = 2;
    p.keys = keys
        .into_iter()
        .map(|mut k| {
            let v = k.value.as_f64();
            k.value = KV::Vec3([v, v * 2.0, v * 3.0]);
            k
        })
        .collect();
    let prop = p.uid;
    s.state.selected_props = vec![(LayerId(old.layer), prop)];
    for k in &mut s.state.selected_keys {
        k.prop = prop;
    }
    let t = Target { prop, ..old };
    let planned = plan(&mut s, &t, 4.0, -1.0);
    let preview: KV = serde_json::from_str(planned["samples"][2]["valueJson"].as_str().unwrap()).unwrap();
    assert_eq!(preview, KV::Vec3([25.0, 50.0, 0.0]), "hidden Z stays at original current time, matching normal 2D expression coercion");
    s.execute_checked("keys.setupLoop", apply_params(&planned)).unwrap();
    assert_eq!(l8engine_expr::eval_property(&s.project, ItemId(t.comp), LayerId(t.layer), "transform/position", 2.0).unwrap(), preview);
}

#[test]
fn minimum_period_and_signed_subframe_offsets_use_finite_existing_runtime_values_without_seam_correction() {
    let (mut s, t) = setup();
    let p = plan(&mut s, &t, 0.001, -0.001);
    assert_eq!(p["settings"]["periodSeconds"], 0.001);
    for sample in p["samples"].as_array().unwrap() {
        let value: KV = serde_json::from_str(sample["valueJson"].as_str().unwrap()).unwrap();
        assert!(value.as_f64().is_finite() && value.as_f64() >= -1e-6 && value.as_f64() <= 100.000001);
    }
    s.execute_checked("keys.setupLoop", apply_params(&p)).unwrap();
    // Exact boundaries retain the existing double-modulo/tick rounding policy.
    // Do not snap the curve or invent an epsilon-based seam correction.
    for time in [-0.001, 1.998, 1.999, 2.0, 2.00025] {
        assert!(l8engine_expr::eval_property(&s.project, ItemId(t.comp), LayerId(t.layer), "transform/rotation", time).unwrap().as_f64().is_finite());
    }
}
