use super::*;
use l8engine_automation::Backend;

fn backend() -> Backend {
    Backend::headless(l8engine_host::session())
}

fn project() -> Backend {
    let mut backend = backend();
    for (command, params) in [
        ("comp.new", json!({"name": "Main", "width": 1920, "height": 1080, "frameRate": 30, "duration": 5})),
        ("layer.newSolid", json!({"name": "Hintergrund", "color": "#202020"})),
        ("layer.newText", json!({"name": "Titel", "text": "Hallo"})),
        ("time.set", json!({"time": 0})),
    ] {
        backend.exec(command, params).unwrap();
    }
    backend
}

fn step(anchor: &str, done: Value) -> Value {
    json!({"text": "Klick hier.", "anchor": anchor, "done": done})
}

fn guide(layer: Option<&str>, steps: Vec<Value>) -> Value {
    let mut guide = json!({"title": "Test", "steps": steps});
    if let Some(layer) = layer {
        guide["layer"] = json!(layer);
    }
    guide
}

fn refusal(backend: &mut Backend, input: &Value) -> String {
    check(backend, input).err().unwrap_or_else(|| panic!("accepted: {input}"))
}

#[test]
fn every_anchor_has_a_label_and_reachable_openers() {
    let raw: BTreeMap<String, Value> = serde_json::from_str(include_str!("../../../../src/features/guide/lib/guide-anchors.json")).unwrap();
    assert_eq!(raw.len(), ANCHORS.len());
    assert!(ANCHORS.len() > 40);
    for (id, anchor) in &raw {
        assert!(!ANCHORS[id].label.is_empty());
        for via in anchor["via"].as_array().unwrap() {
            assert!(raw.contains_key(via.as_str().unwrap()), "{id} -> {via}");
        }
    }
}

#[test]
fn the_tool_offers_exactly_the_known_anchors() {
    let schema = show_steps().input_schema;
    let offered = schema["properties"]["steps"]["items"]["properties"]["anchor"]["enum"].as_array().unwrap();
    assert_eq!(offered.len(), ANCHORS.len());
}

#[test]
fn an_unknown_anchor_is_refused_with_the_ones_nearby() {
    let error = refusal(&mut project(), &guide(Some("Titel"), vec![step("property.rotate", json!({"kind": "select"}))]));
    assert!(error.starts_with("Schritt 1: Den Anker `property.rotate` gibt es nicht."), "{error}");
    assert!(error.contains("property.rotation") && !error.contains("header.export"), "{error}");
    let error = refusal(&mut project(), &guide(Some("Titel"), vec![step("#title > button", json!({"kind": "select"}))]));
    assert!(error.contains("timeline.layer"), "{error}");
}

#[test]
fn an_impossible_order_is_refused() {
    let mut backend = project();
    let key = |at: f64| json!({"kind": "keyframe", "property": "rotation", "at": at, "value": [90]});
    let error = refusal(&mut backend, &guide(Some("Titel"), vec![step("property.rotation.key", key(2.0))]));
    assert!(error.contains("Setz davor einen Schritt `time`"), "{error}");
    let error = refusal(&mut backend, &guide(None, vec![step("property.rotation.key", key(0.0))]));
    assert!(error.contains("addLayer"), "{error}");
    let error = refusal(&mut backend, &guide(Some("Hintergrund"), vec![step("property.text", json!({"kind": "text", "text": "A"}))]));
    assert!(error.contains("Textebene"), "{error}");
    let turn = [step("timeline.ruler", json!({"kind": "time", "at": 2})), step("property.rotation.key", key(2.0))];
    let play = step("preview.play", json!({"kind": "play"}));
    assert!(check(&mut backend, &guide(Some("Titel"), turn.to_vec())).is_ok());
    let error = refusal(&mut backend, &guide(Some("Titel"), [turn.to_vec(), vec![play.clone()]].concat()));
    assert!(error.starts_with("Schritt 3") && error.contains("nichts zu sehen"), "{error}");
    let start = step("preview.start", json!({"kind": "time", "at": 0}));
    assert!(check(&mut backend, &guide(Some("Titel"), [turn.to_vec(), vec![start, play]].concat())).is_ok());
}

#[test]
fn missing_layers_times_and_values_are_refused() {
    let mut backend = project();
    let refused = |backend: &mut Backend, layer: &str, anchor: &str, done: Value| refusal(backend, &guide(Some(layer), vec![step(anchor, done)]));
    assert!(refused(&mut backend, "Logo", "timeline.layer", json!({"kind": "select"})).contains("\"Titel\""));
    assert!(refused(&mut backend, "Titel", "timeline.ruler", json!({"kind": "time", "at": 9})).contains("außerhalb"));
    assert!(refused(&mut backend, "Titel", "property.opacity", json!({"kind": "value", "property": "opacity", "value": [140]})).contains("Der Wert passt nicht"));
    assert!(refused(&mut backend, "Titel", "property.position", json!({"kind": "value", "property": "rotation", "value": [10]})).contains("gehört nicht"));
    assert!(refused(&mut backend, "Titel", "effects.search", json!({"kind": "effect", "effect": "Zauberstaub"})).contains("list_effects"));
    assert!(refused(&mut backend, "Titel", "timeline.layer.start", json!({"kind": "timing", "start": 3, "end": 2})).contains("start muss vor end"));
    assert!(refused(&mut backend, "Titel", "timeline.ruler", json!({"kind": "time"})).contains("unvollständig"));
    assert!(refusal(&mut backend, &guide(Some("Titel"), Vec::new())).contains("1 bis"));
    backend.exec("layer.rename", json!({"layer": "Hintergrund", "name": "Titel"})).unwrap();
    assert!(refused(&mut backend, "Titel", "timeline.layer", json!({"kind": "select"})).contains("mehrfach"));
}

#[test]
fn without_a_composition_the_guide_starts_by_opening_one() {
    let add = step("timeline.add.text", json!({"kind": "addLayer", "layer": "text"}));
    let error = refusal(&mut backend(), &guide(None, vec![add.clone()]));
    assert!(error.contains("welcome.new"), "{error}");
    assert!(check(&mut backend(), &guide(None, vec![step("welcome.new", json!({"kind": "comp"})), add])).is_ok());
}

#[test]
fn a_step_done_by_the_app_is_one_undo_step() {
    let mut backend = project();
    let layer = backend.session().unwrap().state.selected_layers[0].0;
    let undo_steps = |backend: &mut Backend| backend.session().unwrap().history.undo.len();
    let before = undo_steps(&mut backend);
    perform(&mut backend, &Goal::Preset { preset: Preset::Pop, direction: Direction::Out }, Some(layer)).unwrap();
    assert_eq!(undo_steps(&mut backend), before + 1);
    let scale = backend.exec("prop.get", json!({"layer": layer, "path": "transform/scale"})).unwrap();
    assert_eq!(scale["keys"].as_array().unwrap().len(), 2);
    assert_eq!(scale["keys"][1]["value"][0], 80.0);
}

#[test]
fn a_value_keeps_the_parts_the_guide_does_not_name() {
    let mut backend = project();
    let layer = backend.session().unwrap().state.selected_layers[0].0;
    perform(&mut backend, &Goal::Value { property: Property::Position, value: Amount::Vector(vec![-400.0, 540.0]) }, Some(layer)).unwrap();
    let position = backend.exec("prop.get", json!({"layer": layer, "path": "transform/position"})).unwrap();
    assert_eq!(position["value"][0], -400.0);
    assert_eq!(position["value"].as_array().unwrap().len(), 3);
}

#[test]
fn a_step_done_by_the_app_selects_its_layer() {
    let mut backend = project();
    let layer = backend.session().unwrap().state.selected_layers[0].0;
    backend.exec("layer.select", json!({"layers": ["Hintergrund"]})).unwrap();
    perform(&mut backend, &Goal::Time { at: 1.0 }, Some(layer)).unwrap();
    assert_ne!(backend.session().unwrap().state.selected_layers[0].0, layer);
    perform(&mut backend, &Goal::Value { property: Property::Rotation, value: Amount::Number(90.0) }, Some(layer)).unwrap();
    assert_eq!(backend.session().unwrap().state.selected_layers.iter().map(|id| id.0).collect::<Vec<_>>(), [layer]);
}

#[test]
fn an_anchor_that_does_not_lead_to_the_goal_is_refused() {
    let mut backend = project();
    let refused = |backend: &mut Backend, anchor: &str, done: Value| refusal(backend, &guide(Some("Titel"), vec![step(anchor, done)]));
    for (anchor, done, fitting) in [
        ("timeline.add.shape", json!({"kind": "addLayer", "layer": "text"}), "timeline.add.text"),
        ("preview.play", json!({"kind": "export"}), "export.start"),
        ("export.start", json!({"kind": "play"}), "preview.play"),
        ("export.start", json!({"kind": "open", "anchor": "export.start"}), "header.export"),
        ("effects.search", json!({"kind": "preset", "preset": "fade", "direction": "in"}), "motion.apply"),
        ("preview.start", json!({"kind": "time", "at": 2}), "timeline.ruler"),
        ("preview.end", json!({"kind": "time", "at": 2}), "timeline.ruler"),
    ] {
        let error = refused(&mut backend, anchor, done);
        assert!(error.contains(fitting), "{anchor}: {error}");
    }
}

#[test]
fn an_existing_animation_is_never_overwritten_by_a_preset() {
    let mut backend = project();
    let layer = backend.session().unwrap().state.selected_layers[0].0;
    let fade = Goal::Preset { preset: Preset::Fade, direction: Direction::Out };
    perform(&mut backend, &Goal::Preset { preset: Preset::Fade, direction: Direction::In }, Some(layer)).unwrap();
    assert!(perform(&mut backend, &fade, Some(layer)).unwrap_err().contains("erhalten"));
    let input = guide(Some("Titel"), vec![step("motion.apply", json!({"kind": "preset", "preset": "fade", "direction": "out"}))]);
    assert!(refusal(&mut backend, &input).contains("Nimm `keyframe`"));
    assert_eq!(title(&mut backend, "transform/opacity")["keys"].as_array().unwrap().len(), 2);
}

#[test]
fn a_short_animation_needs_the_playhead_in_the_right_place() {
    let mut backend = project();
    let key = step("property.rotation", json!({"kind": "keyframe", "property": "rotation", "at": 0.4, "value": [90]}));
    assert!(refusal(&mut backend, &guide(Some("Titel"), vec![key.clone()])).contains("Setz davor einen Schritt `time`"));
    let input = guide(Some("Titel"), vec![step("timeline.ruler", json!({"kind": "time", "at": 0.4})), key]);
    assert!(check(&mut backend, &input).is_ok());
}

#[test]
fn a_step_never_changes_another_composition_or_a_deleted_layer() {
    let mut backend = project();
    let layer = backend.session().unwrap().state.selected_layers[0].0;
    let comp = backend.session().unwrap().active_comp_id().unwrap().0;
    let turn = Goal::Value { property: Property::Rotation, value: Amount::Number(90.0) };
    backend.exec("comp.new", json!({"name": "Zweite", "width": 1920, "height": 1080, "frameRate": 30, "duration": 5})).unwrap();
    backend.exec("layer.newText", json!({"name": "Andere", "text": "B"})).unwrap();
    assert!(perform::perform_in(&mut backend, &turn, Some(comp), Some(layer)).unwrap_err().contains("andere Komposition"));
    assert!(perform::perform_in(&mut backend, &turn, None, Some(layer)).is_err());
    let other = backend.exec("prop.get", json!({"layer": "Andere", "path": "transform/rotation"})).unwrap();
    assert_eq!(other["value"], 0.0);

    let mut backend = project();
    let layer = backend.session().unwrap().state.selected_layers[0].0;
    backend.exec("edit.clear", json!({})).unwrap();
    for goal in [turn, Goal::Select] {
        assert!(perform::perform_in(&mut backend, &goal, None, Some(layer)).unwrap_err().contains("fehlt die Ebene"));
    }
}

#[test]
fn a_locked_layer_is_unlocked_for_the_step() {
    let mut backend = project();
    let layer = backend.session().unwrap().state.selected_layers[0].0;
    backend.exec("layer.setSwitch", json!({"layers": [layer], "switch": "lock", "value": true})).unwrap();
    perform(&mut backend, &Goal::Value { property: Property::Opacity, value: Amount::Number(50.0) }, Some(layer)).unwrap();
    let opacity = backend.exec("prop.get", json!({"layer": layer, "path": "transform/opacity"})).unwrap();
    assert_eq!(opacity["value"], 50.0);
}

#[test]
fn what_only_the_user_can_do_is_refused() {
    let mut backend = project();
    assert!(perform(&mut backend, &Goal::Export, None).is_err());
    assert!(perform(&mut backend, &Goal::AddLayer { layer: LayerKind::Media }, None).is_err());
    assert!(perform(&mut backend, &Goal::Select, None).is_err());
}

#[test]
fn the_prompt_names_the_mode_and_the_running_guide() {
    assert_eq!(Guidance::default().section(), "");
    let section = Guidance { show: true, progress: Some("Laufende Führung: Schritt 2 von 5".into()) }.section();
    assert!(section.contains("Zeig mir") && section.contains("Schritt 2 von 5"));
}

fn builtin(id: &str) -> Backend {
    let guides: BTreeMap<String, Value> = serde_json::from_str(include_str!("../../../../tests/agent-evals/builtin-guides.json")).unwrap();
    let mut input = guides[id].clone();
    let mut backend = project();
    if input.get("layer").is_some() {
        input["layer"] = json!("Titel");
    }
    let (guide, mut layer) = check(&mut backend, &input).unwrap_or_else(|error| panic!("{id}: {error}"));
    for step in &guide.steps {
        if matches!(step.done, Goal::Export | Goal::AddLayer { layer: LayerKind::Media }) {
            continue;
        }
        perform(&mut backend, &step.done, layer).unwrap_or_else(|error| panic!("{id}: {error}"));
        if matches!(step.done, Goal::AddLayer { .. }) {
            layer = Some(backend.session().unwrap().state.selected_layers[0].0);
        }
    }
    backend
}

fn title(backend: &mut Backend, path: &str) -> Value {
    backend.exec("prop.get", json!({"layer": "Titel", "path": path})).unwrap()
}

#[test]
fn every_builtin_guide_reaches_its_result() {
    let guides: BTreeMap<String, Value> = serde_json::from_str(include_str!("../../../../tests/agent-evals/builtin-guides.json")).unwrap();
    assert_eq!(guides.len(), 11);
    for id in ["media", "export"] {
        builtin(id);
    }

    let mut backend = builtin("first-steps");
    assert_eq!(title(&mut backend, "text/sourceText")["value"], "Mein erster Titel");
    assert_eq!(title(&mut backend, "transform/position")["keys"].as_array().unwrap().len(), 2);

    let mut backend = builtin("fly-and-spin");
    let position = title(&mut backend, "transform/position");
    assert_eq!((&position["keys"][0]["value"][0], &position["keys"][1]["value"][0]), (&json!(-384.0), &json!(1498.0)));
    assert_eq!(position["keys"][0]["value"][1], position["keys"][1]["value"][1]);
    assert_eq!(title(&mut backend, "transform/rotation")["keys"][1]["value"], 360.0);

    let mut backend = builtin("fade-in");
    assert_eq!(title(&mut backend, "transform/opacity")["keys"][0]["value"], 0.0);
    let mut backend = builtin("fade-out");
    let opacity = title(&mut backend, "transform/opacity");
    assert_eq!((&opacity["keys"][0]["value"], &opacity["keys"][1]["value"]), (&json!(100.0), &json!(0.0)));
    let mut backend = builtin("grow");
    assert_eq!(title(&mut backend, "transform/scale")["keys"][1]["value"][0], 100.0);

    let layers = |backend: &mut Backend| backend.exec("comp.info", json!({})).unwrap()["layers"].as_array().unwrap().len();
    assert_eq!(layers(&mut builtin("add-text")), 3);
    let later = builtin("later").session().unwrap().active_comp().unwrap().layers.iter().find(|layer| layer.name == "Titel").unwrap().in_point;
    assert_eq!(later.seconds(), 2.0);
    let mut backend = builtin("shadow");
    assert!(backend.exec("prop.get", json!({"layer": "Titel", "path": "effects/#1/softness"})).is_ok());
    let mut backend = builtin("portrait");
    let comp = backend.session().unwrap().active_comp().unwrap();
    assert_eq!((comp.width, comp.height), (1080, 1920));
    assert_eq!(title(&mut backend, "transform/position")["value"][0], 540.0);
}
