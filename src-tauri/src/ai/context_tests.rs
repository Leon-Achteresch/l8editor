use super::*;
use crate::l8engine::Engine;

const SECOND: i64 = TICKS_PER_SECOND;

fn comp(layers: usize) -> Value {
    let layers: Vec<Value> = (1..=layers as u64).map(|id| json!({"id": id, "name": format!("Ebene{id}")})).collect();
    json!({"id": 7, "name": "Main", "width": 1920, "height": 1080, "duration": 6.0, "layers": layers})
}

fn tree(layer: u64, uid: u64, path: &str) -> Value {
    json!({"id": layer, "properties": {"path": "", "uid": 1, "children": [{"path": "transform", "uid": 2, "children": [{"path": path, "uid": uid}]}]}})
}

fn lines(snapshot: &Snapshot) -> Vec<String> {
    section(snapshot).lines().map(str::to_string).collect()
}

#[test]
fn without_a_composition_only_that_is_said() {
    assert_eq!(lines(&Snapshot::default()), ["Aktueller Stand:", "- Keine Komposition offen."]);
}

#[test]
fn a_composition_without_selection_lists_nothing_selected() {
    let snapshot = Snapshot { state: json!({"active_comp": 7, "times": {"7": SECOND / 2}}), comp: Some(comp(2)), trees: BTreeMap::new() };
    assert_eq!(
        lines(&snapshot),
        [
            "Aktueller Stand:",
            "- Komposition: \"Main\" (Id 7), 1920×1080 px, 6 s",
            "- Abspielkopf: 0.5 s",
            "- Ausgewählte Ebenen: keine",
            "- Ausgewählte Eigenschaften: keine",
            "- Ausgewählte Keyframes: keine",
        ]
    );
}

#[test]
fn the_selection_is_named_with_layer_names_and_property_paths() {
    let state = json!({
        "active_comp": 7,
        "times": {"7": 2 * SECOND},
        "selected_layers": [2],
        "selected_props": [[2, 15]],
        "selected_keys": [{"layer": 2, "prop": 15, "time": SECOND + SECOND / 4}],
    });
    let snapshot = Snapshot { state, comp: Some(comp(2)), trees: BTreeMap::from([(2, tree(2, 15, "transform/opacity"))]) };
    let text = lines(&snapshot);
    assert_eq!(text[2], "- Abspielkopf: 2 s");
    assert_eq!(text[3], "- Ausgewählte Ebenen: \"Ebene2\" (Id 2)");
    assert_eq!(text[4], "- Ausgewählte Eigenschaften: \"Ebene2\" transform/opacity");
    assert_eq!(text[5], "- Ausgewählte Keyframes: \"Ebene2\" transform/opacity bei 1.25 s");
}

#[test]
fn long_lists_show_twenty_entries_and_the_count() {
    let state = json!({"active_comp": 7, "selected_layers": (1..=25).collect::<Vec<u64>>()});
    let snapshot = Snapshot { state, comp: Some(comp(25)), trees: BTreeMap::new() };
    let layers = &lines(&snapshot)[3];
    assert!(layers.contains("\"Ebene20\" (Id 20) und 5 weitere (25 insgesamt)"), "{layers}");
    assert!(!layers.contains("Ebene21"), "{layers}");
}

#[test]
fn the_engine_state_is_read_with_the_selected_property() {
    let engine = Engine::start().unwrap();
    for (id, params) in [
        ("comp.new", json!({"name": "Main", "width": 1280, "height": 720, "frameRate": 30, "duration": 4})),
        ("layer.newSolid", json!({"name": "Hintergrund", "color": "#202020"})),
        ("time.set", json!({"time": 1.5})),
        ("prop.select", json!({"layer": "Hintergrund", "path": "transform/opacity", "selectKeys": false})),
    ] {
        engine.tool("command_run".into(), json!({"id": id, "params": params})).unwrap();
    }
    let snapshot = engine.with(read).unwrap().recv().unwrap().unwrap();
    let text = section(&snapshot);
    assert!(text.contains("\"Main\""), "{text}");
    assert!(text.contains("1280×720 px, 4 s"), "{text}");
    assert!(text.contains("- Abspielkopf: 1.5 s"), "{text}");
    assert!(text.contains("- Ausgewählte Eigenschaften: \"Hintergrund\" transform/opacity"), "{text}");
}

#[test]
fn an_empty_engine_has_no_composition() {
    let engine = Engine::start().unwrap();
    let snapshot = engine.with(read).unwrap().recv().unwrap().unwrap();
    assert_eq!(section(&snapshot), format!("{HEADING}:\n- {NO_COMP}"));
}
