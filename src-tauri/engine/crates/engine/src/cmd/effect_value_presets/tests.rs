use super::*;
use crate::settings::{config::DirConfig, prefs::Prefs};
use l8engine_keyframe::Keyframe;
use l8engine_project::Expression;
use l8engine_time::Tick;
use std::sync::Arc;

fn setup() -> (Session, u64, u64, u64) {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name":"Synthetic", "width":80,"height":60,"duration":5})).unwrap();
    let comp = s.state.active_comp.unwrap().0;
    let layer = s.execute("layer.newSolid", json!({"name":"Source","color":"#ffffff"})).unwrap()["layer"].as_u64().unwrap();
    let effect = s.execute("effect.apply", json!({"effect":"ec.control.slider","layers":[layer]})).unwrap()["effects"][0].as_u64().unwrap();
    (s, comp, layer, effect)
}
fn save_params(s: &Session, comp: u64, layer: u64, effect: u64, path: &Path) -> Value {
    json!({"comp":comp,"layer":layer,"effect":effect,"time":2.0,"path":path,"expectedRevision":s.revision})
}
fn project(s: &Session) -> Value {
    serde_json::to_value(s.project.as_ref()).unwrap()
}
fn apply(s: &mut Session, comp: u64, layer: u64, path: &Path) -> Result<Value> {
    s.execute("anim.applyPreset", json!({"comp":comp,"layers":[layer],"path":path,"effectValuesOnly":true,"expectedRevision":s.revision}))
}

#[test]
fn real_file_and_library_restart_preserve_source_and_sample_pre_expression_layer_time() {
    let (mut s, comp, layer, effect) = setup();
    let dir = tempfile::tempdir().unwrap();
    s.config = Some(Arc::new(DirConfig::new(dir.path().join("config"))));
    s.edit("Fixture", None, |project, _| {
        let l = project.comp_mut(ItemId(comp)).unwrap().layer_mut(LayerId(layer)).unwrap();
        l.start_time = Tick::from_seconds_f64(1.0);
        let p = l.props.prop_mut("effects/#1/slider").unwrap();
        p.keys = vec![Keyframe::new(Tick::ZERO, KV::Scalar(10.0)), Keyframe::new(Tick::from_seconds_f64(2.0), KV::Scalar(30.0))];
        p.expr = Some(Expression { text: "value * 9".into(), enabled: true });
        Ok(())
    })
    .unwrap();
    let before = project(&s);
    let history = s.history.undo.len();
    let path = dir.path().join("My start.ecpreset");
    let reply = s.execute("anim.saveEffectValues", save_params(&s, comp, layer, effect, &path)).unwrap();
    assert_eq!(reply["registered"], true);
    assert_eq!(project(&s), before);
    assert_eq!(s.history.undo.len(), history);
    let doc: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    let group: PropGroup = serde_json::from_value(doc["effects"][0].clone()).unwrap();
    let value = group.get("slider").unwrap();
    assert_eq!(value.value, KV::Scalar(20.0));
    assert!(value.keys.is_empty() && value.expr.is_none());
    let mut restart = Session::default();
    restart.prefs = Prefs::from_json(&std::fs::read_to_string(dir.path().join("config/prefs.json")).unwrap());
    assert_eq!(restart.execute("anim.effectPresets", json!({})).unwrap()[0]["name"], "My start");
    restart.prefs.reset(None).unwrap();
    assert_eq!(restart.prefs.effect_value_presets, vec![path.to_string_lossy()]);
}

#[test]
fn explicit_application_appends_one_effect_preserves_curves_and_undo_redo() {
    let (mut s, comp, layer, effect) = setup();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("Saved.ecpreset");
    s.execute("prop.set", json!({"layer":layer,"path":"effects/#1/slider","value":42})).unwrap();
    s.execute("anim.saveEffectValues", save_params(&s, comp, layer, effect, &path)).unwrap();
    s.edit("Curve fixture", None, |project, _| {
        let l = project.comp_mut(ItemId(comp)).unwrap().layer_mut(LayerId(layer)).unwrap();
        l.props.prop_mut("transform/opacity").unwrap().keys.push(Keyframe::new(Tick::ZERO, KV::Scalar(70.0)));
        l.props.prop_mut("effects/#1/slider").unwrap().keys.push(Keyframe::new(Tick::ZERO, KV::Scalar(13.0)));
        Ok(())
    })
    .unwrap();
    let other = s.execute("layer.newSolid", json!({"name":"Other","color":"#000000"})).unwrap()["layer"].as_u64().unwrap();
    let before = project(&s);
    let history = s.history.undo.len();
    let original_props = s.project.comp(ItemId(comp)).unwrap().layer(LayerId(layer)).unwrap().props.clone();
    let original_other = s.project.comp(ItemId(comp)).unwrap().layer(LayerId(other)).unwrap().clone();
    apply(&mut s, comp, layer, &path).unwrap();
    let after = project(&s);
    let c = s.active_comp().unwrap();
    let l = c.layer(LayerId(layer)).unwrap();
    assert_eq!(l.effects().unwrap().groups().count(), 2);
    assert_eq!(l.props.prop("effects/#2/slider").unwrap().value, KV::Scalar(42.0));
    assert!(l.props.prop("effects/#2/slider").unwrap().keys.is_empty());
    assert_eq!(l.props.prop("effects/#1/slider").unwrap().keys[0].value, KV::Scalar(13.0));
    assert_eq!(l.props.prop("transform/opacity").unwrap().keys.len(), 1);
    assert_eq!(c.layer(LayerId(other)).unwrap().effects().unwrap().groups().count(), 0);
    let mut restored_props = l.props.clone();
    restored_props.sub_mut("effects").unwrap().children.pop();
    assert_eq!(restored_props, original_props);
    assert_eq!(c.layer(LayerId(other)).unwrap(), &original_other);
    assert_eq!(s.history.undo.len(), history + 1);
    s.execute("edit.undo", json!({})).unwrap();
    assert_eq!(project(&s), before);
    s.execute("edit.redo", json!({})).unwrap();
    assert_eq!(project(&s), after);
}

#[test]
fn malformed_incompatible_animated_missing_and_stale_presets_never_mutate_project() {
    let (mut s, comp, layer, effect) = setup();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("Valid.ecpreset");
    s.execute("anim.saveEffectValues", save_params(&s, comp, layer, effect, &path)).unwrap();
    let valid: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    let before = project(&s);
    let history = s.history.undo.len();
    let mut variants = vec![json!({}), json!({PRESET_TAG:999})];
    let mut bad = valid.clone();
    bad["effects"][0]["children"] = json!([]);
    variants.push(bad);
    let mut bad = valid.clone();
    bad["properties"] = json!([{"path":"transform/opacity"}]);
    variants.push(bad);
    let mut bad = valid.clone();
    bad["effects"][0]["children"][0]["keys"] = json!([{"time":0,"value":13}]);
    variants.push(bad);
    let mut bad = valid.clone();
    bad["effects"][0]["kind"] = json!({"effect":"missing"});
    variants.push(bad);
    for doc in variants {
        assert!(
            s.execute("anim.applyPreset", json!({"comp":comp,"layers":[layer],"preset":doc,"effectValuesOnly":true,"expectedRevision":s.revision})).is_err()
        );
        assert_eq!(project(&s), before);
        assert_eq!(s.history.undo.len(), history);
    }
    for invalid in ["relative.ecpreset", "/tmp/../bad.ecpreset", "/tmp/ bad.ecpreset", "/tmp/wrong.json"] {
        assert!(s.execute("anim.saveEffectValues", save_params(&s, comp, layer, effect, Path::new(invalid))).is_err());
    }
    let mut stale = save_params(&s, comp, layer, effect, &path);
    stale["expectedRevision"] = json!(0);
    assert!(s.execute("anim.saveEffectValues", stale).is_err());
    assert!(
        s.execute("anim.applyPreset", json!({"comp":comp,"layers":[layer,layer],"path":path,"effectValuesOnly":true,"expectedRevision":s.revision})).is_err()
    );
    assert!(s.execute("anim.applyPreset", json!({"comp":comp,"layers":[layer],"path":path,"effectValuesOnly":true,"expectedRevision":0})).is_err());
    std::fs::write(&path, vec![b' '; MAX_EFFECT_PRESET_BYTES + 1]).unwrap();
    assert!(apply(&mut s, comp, layer, &path).is_err());
    std::fs::write(&path, b"broken").unwrap();
    assert!(apply(&mut s, comp, layer, &path).is_err());
    assert!(s.execute("anim.effectPresets", json!({})).unwrap()[0]["error"].is_string());
    std::fs::remove_file(&path).unwrap();
    assert!(apply(&mut s, comp, layer, &path).is_err());
    assert_eq!(project(&s), before);
    assert_eq!(s.history.undo.len(), history);
}

#[test]
fn old_preferences_and_registration_failure_and_write_failure_are_explicit() {
    assert!(Prefs::from_json(r#"{"version":4}"#).effect_value_presets.is_empty());
    let (mut s, comp, layer, effect) = setup();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("Session.ecpreset");
    let reply = s.execute("anim.saveEffectValues", save_params(&s, comp, layer, effect, &path)).unwrap();
    assert!(path.is_file());
    assert_eq!(reply["registered"], false);
    assert!(reply["warning"].is_string());
    let failed = path.join("Impossible.ecpreset");
    let refs = s.prefs.effect_value_presets.clone();
    assert!(s.execute("anim.saveEffectValues", save_params(&s, comp, layer, effect, &failed)).is_err());
    assert_eq!(s.prefs.effect_value_presets, refs);
}

#[test]
fn resource_references_popup_bounds_and_slider_bounds_reject_incompatible_data() {
    let doc_for = |id: &str| {
        let spec = l8engine_effects::find(id).unwrap();
        let mut next = 1;
        let group = l8engine_effects::instantiate(spec, &mut Ids(&mut next), spec.name, [100.0, 100.0]);
        json!({PRESET_TAG:PRESET_VERSION,"name":"Start","effectValuesOnly":true,"properties":[],"effects":[group]})
    };
    for (id, value) in [("ec.control.layer", KV::Layer(Some(9))), ("ec.control.dropdown", KV::Enum(999)), ("ec.control.slider", KV::Scalar(1e12))] {
        let mut doc = doc_for(id);
        assert!(validate_document(&doc).is_ok());
        let mut group: PropGroup = serde_json::from_value(doc["effects"][0].clone()).unwrap();
        group.walk_mut(&mut |property| property.value = value.clone());
        doc["effects"][0] = serde_json::to_value(group).unwrap();
        assert!(validate_document(&doc).is_err(), "{id}");
    }
}

#[test]
fn revision_guard_rejects_project_changes_and_library_bounds_preserve_existing_references() {
    let (mut s, comp, layer, effect) = setup();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("Start.ecpreset");
    let stale = save_params(&s, comp, layer, effect, &path);
    s.execute("comp.new", json!({"name":"Other","width":80,"height":60,"duration":5,"frameRate":30})).unwrap();
    let before = project(&s);
    assert!(s.execute("anim.saveEffectValues", stale).is_err());
    assert_eq!(project(&s), before);
    assert!(!path.exists());
    s.prefs.effect_value_presets = (0..MAX_EFFECT_VALUE_PRESETS).map(|i| format!("/tmp/Start{i}.ecpreset")).collect();
    assert!(s.execute("anim.saveEffectValues", save_params(&s, comp, layer, effect, &path)).is_err());
    assert!(!path.exists());
    let old = s.prefs.effect_value_presets.clone();
    s.prefs.reset(None).unwrap();
    assert_eq!(s.prefs.effect_value_presets, old);
    let loaded = crate::settings::prefs::Prefs::from_json(&s.prefs.to_json());
    assert_eq!(loaded.effect_value_presets, old);
}
