use super::*;
use std::sync::{Arc, atomic::AtomicBool};
fn setup(path: &str) -> (Session, Target) {
    let mut s = Session::default();
    let comp = s.execute_checked("comp.new", json!({"width":100,"height":100,"duration":10,"frameRate":25})).unwrap()["comp"].as_u64().unwrap();
    let layer = s.execute_checked("layer.newSolid", json!({"width":20,"height":20})).unwrap()["layer"].as_u64().unwrap();
    let prop = s.project.comp(ItemId(comp)).unwrap().layer(LayerId(layer)).unwrap().props.prop(path).unwrap().uid;
    (s, Target { comp, layer, prop })
}
fn settings(delta: Vec<f64>) -> Settings {
    Settings { start_seconds: 1.0, duration_seconds: 2.0, peak_fraction: 0.25, delta }
}
fn plan(s: &mut Session, t: &Target, p: &Settings) -> Value {
    s.execute_checked("anim.peakPlan", json!({"target":t,"settings":p})).unwrap()
}
fn params(p: &Value) -> Value {
    json!({"target":p["target"],"settings":p["settings"],"expectedPlan":p,"confirmPattern":true})
}
fn property<'a>(s: &'a Session, t: &Target) -> &'a Property {
    s.project.comp(ItemId(t.comp)).unwrap().layer(LayerId(t.layer)).unwrap().props.find(t.prop).unwrap()
}
fn reject(s: &mut Session, p: Value) {
    let before = (s.project.to_json(), s.history.undo.len(), s.history.redo.len(), serde_json::to_value(&s.state).unwrap());
    assert!(s.execute_checked("anim.applyPeakPattern", p).is_err());
    assert_eq!((s.project.to_json(), s.history.undo.len(), s.history.redo.len(), serde_json::to_value(&s.state).unwrap()), before);
}
#[test]
fn relative_peak_values_frame_conversion_and_one_undo_redo_use_real_key_commands() {
    let (mut s, t) = setup("transform/rotation");
    let l = Arc::make_mut(&mut s.project).comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap();
    l.start_time = Tick::from_seconds_f64(-1.0);
    l.stretch = 200.0;
    let before = s.project.to_json();
    let h = s.history.undo.len();
    let state = serde_json::to_value(&s.state).unwrap();
    let revision = s.revision;
    let p = plan(&mut s, &t, &settings(vec![40.0]));
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.revision, revision);
    assert_eq!(p["rows"][1]["compSeconds"], 1.48); // The native grid resolves an exact tie toward the earlier frame.
    assert_eq!(p["rows"][1]["layerSeconds"], 1.24);
    assert_eq!(p["rows"][1]["value"], json!([40.0]));
    let mut unconfirmed = params(&p);
    unconfirmed["confirmPattern"] = json!(false);
    reject(&mut s, unconfirmed);
    let mut altered = params(&p);
    altered["expectedPlan"]["rows"][1]["value"] = json!([41.0]);
    reject(&mut s, altered);
    assert_eq!(s.revision, revision);
    s.execute_checked("anim.applyPeakPattern", params(&p)).unwrap();
    assert_eq!(s.history.undo.len(), h + 1);
    assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
    let actual = property(&s, &t);
    assert_eq!(actual.keys.len(), 3);
    assert_eq!(actual.value_at(Tick::from_seconds_f64(1.24)).as_f64(), 40.0);
    assert!((actual.value_at(Tick::from_seconds_f64(1.12)).as_f64() - 20.0).abs() < 1e-7);
    let after = s.project.to_json();
    assert_eq!(l8engine_project::Project::from_json(&after).unwrap().to_json(), after);
    s.undo();
    assert_eq!(s.project.to_json(), before);
    s.redo();
    assert_eq!(s.project.to_json(), after);
}
#[test]
fn units_vector_hidden_components_and_exact_native_values() {
    for (path, delta, unit) in [
        ("transform/position", vec![20.0, -10.0, 0.0], "px"),
        ("transform/scale", vec![10.0, 20.0, 0.0], "Prozentpunkte"),
        ("transform/opacity", vec![-20.0], "Prozentpunkte"),
    ] {
        let (mut s, t) = setup(path);
        let old = property(&s, &t).value.clone();
        let p = plan(&mut s, &t, &settings(delta.clone()));
        assert_eq!(p["unit"], unit);
        s.execute_checked("anim.applyPeakPattern", params(&p)).unwrap();
        let keys = &property(&s, &t).keys;
        assert_eq!(keys[0].value, old);
        assert_eq!(keys[2].value, old);
        assert_eq!(keys[1].value.components(), old.components().iter().zip(delta).map(|(v, d)| v + d).collect::<Vec<_>>());
    }
    let (mut s, t) = setup("transform/position");
    assert!(s.execute_checked("anim.peakPlan", json!({"target":t,"settings":settings(vec![0.0,0.0,1.0])})).is_err());
}
#[test]
fn existing_keys_never_overwritten_and_identical_or_zero_are_noops() {
    let (mut s, t) = setup("transform/rotation");
    let a = settings(vec![20.0]);
    s.execute_checked("prop.addKey", json!({"comp":t.comp,"layer":t.layer,"prop":t.prop,"timeBase":"comp","time":0,"value":10})).unwrap();
    let outside = property(&s, &t).keys.clone();
    let p = plan(&mut s, &t, &a);
    s.execute_checked("anim.applyPeakPattern", params(&p)).unwrap();
    assert_eq!(property(&s, &t).keys[0], outside[0]);
    let before = (s.project.to_json(), s.revision, s.history.undo.len());
    let same = plan(&mut s, &t, &a);
    assert_eq!(same["changed"], false);
    s.execute_checked("anim.applyPeakPattern", params(&same)).unwrap();
    let zero = plan(&mut s, &t, &settings(vec![0.0]));
    assert_eq!(zero["changed"], false);
    s.execute_checked("anim.applyPeakPattern", params(&zero)).unwrap();
    assert_eq!((s.project.to_json(), s.revision, s.history.undo.len()), before);
    assert!(s.execute_checked("anim.peakPlan", json!({"target":t,"settings":settings(vec![30.0])})).is_err());
}
#[test]
fn invalid_duration_fraction_frame_edges_and_values_are_rejected_read_only() {
    let (mut s, t) = setup("transform/rotation");
    let before = s.project.to_json();
    for (start, duration, fraction) in [
        (0.0, 0.0, 0.5),
        (0.0, -1.0, 0.5),
        (-1.0, 2.0, 0.5),
        (0.0, 0.01, 0.5),
        (0.0, 0.04, 0.5),
        (9.0, 1.0, 0.5),
        (0.0, 2.0, 0.0),
        (0.0, 2.0, 1.0),
        (0.0, 2.0, 0.00001),
        (86400.0, 86400.0, 0.5),
    ] {
        assert!(
            s.execute_checked(
                "anim.peakPlan",
                json!({"target":t,"settings":{"startSeconds":start,"durationSeconds":duration,"peakFraction":fraction,"delta":[1]}})
            )
            .is_err()
        );
    }
    let mut a = settings(vec![f64::INFINITY]);
    assert!(prepare(&s, t.clone(), a.clone()).is_err());
    a.delta = vec![1.0];
    a.duration_seconds = f64::NAN;
    assert!(prepare(&s, t.clone(), a).is_err());
    assert_eq!(s.project.to_json(), before);
    let mut a = settings(vec![1.0]);
    a.start_seconds = 0.0;
    a.duration_seconds = 0.08;
    a.peak_fraction = 0.5;
    let p = plan(&mut s, &t, &a);
    assert_eq!(p["rows"][1]["compSeconds"], 0.04);
}
#[test]
fn stale_revision_selection_values_timing_context_and_cancel_reject_atomically() {
    for change in ["revision", "selection", "keys", "value", "stretch", "comp", "lock", "cancel", "project", "prefs"] {
        let (mut s, t) = setup("transform/rotation");
        let p = plan(&mut s, &t, &settings(vec![20.0]));
        match change {
            "revision" => s.revision += 1,
            "selection" => s.state.selected_props.push((LayerId(t.layer), t.prop)),
            "comp" => s.state.active_comp = None,
            "cancel" => s.tracking_abort = Some(Arc::new(AtomicBool::new(true))),
            "project" => {
                let project = (*s.project).clone();
                s.replace_project(project, None);
            }
            "prefs" => s.prefs.general.default_spatial_linear = !s.prefs.general.default_spatial_linear,
            _ => {
                let l = Arc::make_mut(&mut s.project).comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap();
                match change {
                    "lock" => l.switches.locked = true,
                    "stretch" => l.stretch = 50.0,
                    "value" => l.props.find_mut(t.prop).unwrap().value = KV::Scalar(2.0),
                    _ => l.props.find_mut(t.prop).unwrap().keys.push(Keyframe::new(Tick::from_seconds_f64(2.0), KV::Scalar(1.0))),
                }
            }
        }
        reject(&mut s, params(&p));
    }
}
#[test]
fn wire_roundtrip_and_unsupported_expression_reverse_or_nested_batch() {
    let (mut s, t) = setup("transform/rotation");
    let p = plan(&mut s, &t, &settings(vec![42.0]));
    let mut request = params(&p);
    fn js(v: &mut Value) {
        match v {
            Value::Number(n) if n.is_f64() && n.as_f64().unwrap().fract() == 0.0 => *v = json!(n.as_f64().unwrap() as i64),
            Value::Object(m) => m.values_mut().for_each(js),
            Value::Array(a) => a.iter_mut().for_each(js),
            _ => {}
        }
    }
    js(&mut request);
    s.execute_checked("anim.applyPeakPattern", request).unwrap();
    let p = plan(&mut s, &t, &settings(vec![42.0]));
    let before = s.project.to_json();
    assert!(s.execute_checked("engine.batch", json!({"steps":[{"command":"anim.applyPeakPattern","params":params(&p)}]})).is_err());
    assert_eq!(s.project.to_json(), before);
    for mode in ["expression", "reverse", "muted"] {
        let (mut s, t) = setup("transform/rotation");
        let l = Arc::make_mut(&mut s.project).comp_mut(ItemId(t.comp)).unwrap().layer_mut(LayerId(t.layer)).unwrap();
        if mode == "reverse" {
            l.stretch = -100.0;
        } else if mode == "expression" {
            l.props.find_mut(t.prop).unwrap().expr = Some(l8engine_project::Expression { text: "value".into(), enabled: false });
        } else {
            let mut k = Keyframe::new(Tick::ZERO, KV::Scalar(1.0));
            k.muted = true;
            l.props.find_mut(t.prop).unwrap().keys.push(k);
        }
        assert!(s.execute_checked("anim.peakPlan", json!({"target":t,"settings":settings(vec![1.0])})).is_err());
    }
}
