use super::*;
use l8engine_keyframe::{Ease, Interp, Keyframe};
use l8engine_project::{Expression, ItemId, LayerId, Project};

fn setup() -> (Session, u64, u64, u64, u64) {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name":"Vectors","width":320,"height":180,"duration":10,"frameRate":30})).unwrap();
    let comp = s.state.active_comp.unwrap().0;
    let source = s.execute("layer.newSolid", json!({"name":"Source"})).unwrap()["layer"].as_u64().unwrap();
    let target = s.execute("layer.newSolid", json!({"name":"Target"})).unwrap()["layer"].as_u64().unwrap();
    let uid = s.project.comp(ItemId(comp)).unwrap().layer(LayerId(target)).unwrap().props.prop("transform/position").unwrap().uid;
    (s, comp, source, target, uid)
}
fn params(comp: u64, layer: u64, uid: u64, time: f64) -> Value {
    json!({"comp":comp,"layer":layer,"prop":uid,"time":time,"timeBase":"comp","vectorValueOnly":true})
}
fn write(s: &mut Session, mut p: Value, value: Value) -> Result<Value> {
    p["value"] = value;
    p["expectedRevision"] = json!(s.revision);
    s.execute("prop.set", p)
}
fn target_property(s: &Session, c: u64, l: u64, u: u64) -> &Property {
    s.project.comp(ItemId(c)).unwrap().layer(LayerId(l)).unwrap().props.find(u).unwrap()
}

#[test]
fn reads_pre_expression_sample_in_composition_time_without_any_mutation() {
    let (mut s, c, source, _, _) = setup();
    s.edit("Source fixture", None, |project, _| {
        let l = project.comp_mut(ItemId(c)).unwrap().layer_mut(LayerId(source)).unwrap();
        l.start_time = Tick::from_seconds_f64(1.0);
        l.stretch = 200.0;
        let p = l.props.prop_mut("transform/position").unwrap();
        p.keys = vec![Keyframe::new(Tick::ZERO, KV::Vec3([10., 20., 30.])), Keyframe::new(Tick::from_seconds_f64(2.), KV::Vec3([50., 60., 70.]))];
        p.expr = Some(Expression { text: "value * 4".into(), enabled: true });
        Ok(())
    })
    .unwrap();
    let uid = s.project.comp(ItemId(c)).unwrap().layer(LayerId(source)).unwrap().props.prop("transform/position").unwrap().uid;
    let project = s.project.to_json();
    let state = serde_json::to_value(&s.state).unwrap();
    let history = s.history.undo.len();
    let rev = s.revision;
    let read = s.execute("prop.get", params(c, source, uid, 2.)).unwrap();
    assert_eq!(read["value"], json!([20., 30., 40.]));
    assert_eq!(read["type"], "vec3");
    assert_eq!(read["hasExpression"], true);
    assert_eq!(read["keyTime"], Value::Null);
    assert_eq!(s.project.to_json(), project);
    assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
    assert_eq!(s.history.undo.len(), history);
    assert_eq!(s.revision, rev);
}

#[test]
fn static_paste_preserves_expression_source_and_other_selection_and_roundtrips_undo() {
    let (mut s, c, source, target, uid) = setup();
    s.execute("prop.setExpression", json!({"comp":c,"layer":target,"prop":uid,"expression":"value + [1,2,3]"})).unwrap();
    s.execute("layer.select", json!({"layers":[source]})).unwrap();
    let before = s.project.to_json();
    let history = s.history.undo.len();
    write(&mut s, params(c, target, uid, 1.25), json!([5., 6., 7.])).unwrap();
    let after = s.project.to_json();
    assert_eq!(target_property(&s, c, target, uid).value, KV::Vec3([5., 6., 7.]));
    assert_eq!(target_property(&s, c, target, uid).expr.as_ref().unwrap().text, "value + [1,2,3]");
    assert!(target_property(&s, c, target, uid).keys.is_empty());
    assert_eq!(s.history.undo.len(), history + 1);
    let restored = Project::from_json(&s.project.to_json()).unwrap();
    assert_eq!(restored.to_json(), after);
    s.execute("edit.undo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), before);
    s.execute("edit.redo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), after);
}

#[test]
fn existing_off_frame_key_keeps_every_other_field_for_positive_and_negative_stretch() {
    for stretch in [50., 200., -200.] {
        let (mut s, c, _, target, uid) = setup();
        let t = Tick::from_seconds_f64(1.12345);
        s.edit("Rich keys", None, |project, _| {
            let l = project.comp_mut(ItemId(c)).unwrap().layer_mut(LayerId(target)).unwrap();
            l.start_time = Tick::from_seconds_f64(4.);
            l.stretch = stretch;
            let p = l.props.find_mut(uid).unwrap();
            let mut key = Keyframe::new(t, KV::Vec3([1., 2., 3.]));
            key.in_interp = Interp::Bezier;
            key.out_interp = Interp::Hold;
            key.in_ease = vec![Ease { speed: 2., influence: 0.2 }];
            key.out_ease = vec![Ease::EASY];
            key.spatial_in = [1., 2., 3.];
            key.spatial_out = [4., 5., 6.];
            key.auto_bezier = true;
            key.continuous = true;
            key.roving = true;
            key.label = 8;
            key.muted = true;
            p.keys = vec![Keyframe::new(Tick::ZERO, KV::Vec3([8., 9., 10.])), key, Keyframe::new(Tick::from_seconds_f64(3.), KV::Vec3([40., 50., 60.]))];
            p.expr = Some(Expression { text: "value".into(), enabled: false });
            Ok(())
        })
        .unwrap();
        let before = target_property(&s, c, target, uid).clone();
        let at = s.project.comp(ItemId(c)).unwrap().layer(LayerId(target)).unwrap().comp_time(t).seconds();
        let mut expected = before.clone();
        expected.keys[1].value = KV::Vec3([100., 200., 300.]);
        write(&mut s, params(c, target, uid, at), json!([100., 200., 300.])).unwrap();
        assert_eq!(target_property(&s, c, target, uid), &expected);
        let after = s.project.to_json();
        let restored = Project::from_json(&after).unwrap();
        assert_eq!(restored.comp(ItemId(c)).unwrap().layer(LayerId(target)).unwrap().props.find(uid).unwrap(), &expected);
        s.execute("edit.undo", json!({})).unwrap();
        assert_eq!(target_property(&s, c, target, uid), &before);
        s.execute("edit.redo", json!({})).unwrap();
        assert_eq!(s.project.to_json(), after);
        let before = s.project.to_json();
        let history = s.history.undo.len();
        assert!(write(&mut s, params(c, target, uid, at + 0.1), json!([4., 5., 6.])).is_err());
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.history.undo.len(), history);
    }
}

#[test]
fn invalid_dimensions_timing_targets_and_stale_project_never_write() {
    let (mut s, c, _, target, uid) = setup();
    let p = params(c, target, uid, 0.);
    let before = s.project.to_json();
    let history = s.history.undo.len();
    for value in [json!([1, 2]), json!([1, 2, 3, 4]), json!([1, null, 3]), json!(3), json!([1, "x", 3])] {
        assert!(write(&mut s, p.clone(), value).is_err());
    }
    for (key, value) in
        [("timeBase", json!("layer")), ("time", json!(1e100)), ("comp", json!(999)), ("prop", json!(999)), ("layer", json!(999)), ("selected", json!(true))]
    {
        let mut bad = p.clone();
        bad[key] = value;
        assert!(write(&mut s, bad, json!([1, 2, 3])).is_err());
    }
    let mut stale = p;
    stale["expectedRevision"] = json!(s.revision);
    stale["value"] = json!([1, 2, 3]);
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.history.undo.len(), history);
    s.execute("file.newProject", json!({})).unwrap();
    s.execute("comp.new", json!({"name":"Reused"})).unwrap();
    s.execute("layer.newSolid", json!({})).unwrap();
    let before = s.project.to_json();
    assert!(s.execute("prop.set", stale).is_err());
    assert_eq!(s.project.to_json(), before);
}

#[test]
fn xy_values_work_but_locked_scalar_and_implicit_targets_do_not() {
    let (mut s, c, _, target, _) = setup();
    s.execute("effect.apply", json!({"comp":c,"layers":[target],"effect":"ec.control.point"})).unwrap();
    let uid = s.project.comp(ItemId(c)).unwrap().layer(LayerId(target)).unwrap().props.prop("effects/#1/point").unwrap().uid;
    let p = params(c, target, uid, 0.);
    let read = s.execute("prop.get", p.clone()).unwrap();
    assert_eq!(read["type"], "vec2");
    assert_eq!(read["path"], "effects/#1/point");
    write(&mut s, p.clone(), json!([10, 20])).unwrap();
    assert_eq!(target_property(&s, c, target, uid).value, KV::Vec2([10., 20.]));
    for field in ["comp", "layer", "prop", "time"] {
        let mut bad = p.clone();
        bad.as_object_mut().unwrap().remove(field);
        let before = s.project.to_json();
        assert!(write(&mut s, bad, json!([1, 2])).is_err());
        assert_eq!(s.project.to_json(), before);
    }
    let mut bad = p.clone();
    bad["vectorValueOnly"] = json!("true");
    assert!(write(&mut s, bad, json!([1, 2])).is_err());
    s.edit("Lock fixture", None, |project, _| {
        project.comp_mut(ItemId(c)).unwrap().layer_mut(LayerId(target)).unwrap().switches.locked = true;
        Ok(())
    })
    .unwrap();
    let before = s.project.to_json();
    let history = s.history.undo.len();
    assert!(write(&mut s, p, json!([1, 2])).is_err());
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.history.undo.len(), history);
    let opacity = s.project.comp(ItemId(c)).unwrap().layer(LayerId(target)).unwrap().props.prop("transform/opacity").unwrap().uid;
    assert!(s.execute("prop.get", params(c, target, opacity, 0.)).is_err());
}

#[test]
fn ordinary_property_commands_keep_their_existing_key_creation_contract() {
    let (mut s, c, _, target, uid) = setup();
    s.execute("prop.addKey", json!({"comp":c,"layer":target,"prop":uid,"time":0,"timeBase":"comp","value":[1,2,3]})).unwrap();
    s.execute("prop.set", json!({"comp":c,"layer":target,"prop":uid,"time":0.5,"timeBase":"comp","value":[9,8,7]})).unwrap();
    assert_eq!(target_property(&s, c, target, uid).keys.len(), 2);
    let reply = s.execute("prop.get", json!({"comp":c,"layer":target,"prop":uid,"time":0.5})).unwrap();
    assert_eq!(reply["value"], json!([9., 8., 7.]));
    assert_eq!(reply["animated"], true);
    assert!(reply.get("revision").is_none());
}
