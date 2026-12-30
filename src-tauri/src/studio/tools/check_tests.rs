use super::*;
use crate::studio::lab::Lab;

fn check(lab: &Lab) -> String {
    lab.tool("check_video", json!({})).unwrap().text
}

fn text(lab: &Lab, text: &str, size: f64, at: [f64; 2], span: [f64; 2]) -> u64 {
    let layer = lab.call("layer.newText", json!({"text": text, "size": size, "position": at, "justify": "center", "fill": "#ffffff"}))["layer"].as_u64().unwrap();
    lab.call("layer.timing", json!({"layers": [layer], "in": span[0], "out": span[1]}));
    layer
}

#[test]
fn a_clean_video_has_no_errors() {
    let lab = Lab::new();
    lab.comp("Gut", 1080, 1920, 3.0);
    text(&lab, "Guten Morgen", 120.0, [520.0, 800.0], [0.0, 3.0]);
    let report = check(&lab);
    assert!(!report.contains("FEHLER"), "{report}");
    assert!(report.contains("1080×1920") && report.contains("keinen Ton"), "{report}");
}

#[test]
fn text_problems_are_measured() {
    let lab = Lab::new();
    lab.comp("Text", 1080, 1920, 6.0);
    let cut = text(&lab, "Viel zu breiter Titel für das Bild", 160.0, [540.0, 700.0], [0.0, 6.0]);
    let low = text(&lab, "Zu tief", 80.0, [520.0, 1800.0], [0.0, 6.0]);
    let small = text(&lab, "Winzig", 14.0, [520.0, 1000.0], [0.0, 6.0]);
    let short = text(&lab, "Diesen langen Satz kann in der Zeit niemand lesen", 36.0, [520.0, 1200.0], [2.0, 2.5]);
    let report = check(&lab);
    for (layer, problem) in [(cut, "abgeschnitten"), (low, "außerhalb des sicheren Bereichs"), (small, "Schrift 14 px"), (short, "zum Lesen braucht es")] {
        assert!(report.lines().any(|line| line.contains(&format!("Ebene {layer} ")) && line.contains(problem)), "{problem}: {report}");
    }
}

#[test]
fn overlapping_and_invisible_text_is_found() {
    let lab = Lab::new();
    lab.comp("Übereinander", 1080, 1080, 3.0);
    text(&lab, "Erster Titel", 100.0, [540.0, 500.0], [0.0, 3.0]);
    text(&lab, "Zweiter Text", 100.0, [540.0, 510.0], [0.0, 3.0]);
    let dark = lab.call("layer.newText", json!({"text": "Unsichtbar", "size": 100, "position": [540, 850], "justify": "center", "fill": "#1c1c1c"}))["layer"].clone();
    let report = check(&lab);
    assert!(report.contains("übereinander"), "{report}");
    assert!(report.lines().any(|line| line.contains(&format!("Ebene {dark} ")) && line.contains("Kontrast")), "{report}");
}

#[test]
fn empty_black_and_frozen_parts_are_found() {
    let lab = Lab::new();
    lab.comp("Lücken", 640, 360, 12.0);
    text(&lab, "Da", 90.0, [320.0, 180.0], [1.0, 9.0]);
    let report = check(&lab);
    assert!(report.contains("Das erste Bild ist leer"), "{report}");
    assert!(report.contains("0–1 s: nur Hintergrund"), "{report}");
    assert!(report.contains("9–12 s: nur Hintergrund"), "{report}");
    assert!(report.contains("steht still"), "{report}");
    lab.comp("Nichts", 640, 360, 1.0);
    assert!(check(&lab).contains("ist leer"));
}

#[test]
fn animated_text_and_nested_scenes_are_judged_where_they_rest() {
    let lab = Lab::new();
    lab.comp("Szene", 1080, 1920, 3.0);
    let title = text(&lab, "Fliegt ein", 110.0, [520.0, 900.0], [0.0, 3.0]);
    lab.call("motion.apply", json!({"preset": "slideIn", "layers": [title], "direction": "left"}));
    assert!(!check(&lab).contains("sicheren"), "{}", check(&lab));
    let scene = lab.call("comp.info", json!({}))["id"].clone();
    lab.comp("Film", 1080, 1920, 3.0);
    let nested = lab.call("layer.addItem", json!({"item": scene, "position": [540, 1850]}))["layer"].clone();
    let report = check(&lab);
    assert!(report.contains(&format!("in Ebene {nested}")) && report.contains("sicheren"), "{report}");
}

#[test]
fn a_scene_that_leaves_an_edge_open_is_found() {
    let lab = Lab::new();
    let scene = lab.comp("Szene", 1080, 1920, 3.0);
    lab.call("layer.newSolid", json!({"color": "#f3e9d8"}));
    let film = lab.comp("Film", 1080, 1920, 3.0);
    let layer = lab.call("layer.addItem", json!({"comp": film, "item": scene, "time": 0}))["layer"].clone();
    assert!(!check(&lab).contains("Rand"));
    lab.call("prop.set", json!({"layer": layer, "path": "transform/position", "value": [540, 1000]}));
    let report = check(&lab);
    assert!(report.contains(&format!("0–3 s Ebene {layer}: deckt das Bild nicht")) && report.contains("oben 40 px"), "{report}");
    lab.call("prop.set", json!({"layer": layer, "path": "transform/scale", "value": [106, 106]}));
    assert!(!check(&lab).contains("Rand"), "{}", check(&lab));
}

fn scale_from_to(lab: &Lab, layer: &Value, from: f64, to: f64) {
    for (time, value) in [(0.0, from), (2.9, to)] {
        lab.call("prop.addKey", json!({"layer": layer, "path": "transform/scale", "time": time, "value": [value, value]}));
    }
}

#[test]
fn a_strip_of_color_beside_a_moving_scene_is_found() {
    let lab = Lab::new();
    let scene = lab.comp("Szene", 1080, 1920, 3.0);
    lab.call("layer.newSolid", json!({"color": "#f3e9d8"}));
    let film = lab.comp("Film", 1080, 1920, 3.0);
    lab.call("layer.newSolid", json!({"color": "#c4572e"}));
    let layer = lab.call("layer.addItem", json!({"comp": film, "item": scene, "time": 0}))["layer"].clone();
    scale_from_to(&lab, &layer, 90.0, 90.0);
    assert!(!check(&lab).contains("Farbstreifen"), "a steady frame is a choice");
    scale_from_to(&lab, &layer, 104.0, 94.0);
    let report = check(&lab);
    assert!(report.contains(&format!("Ebene {layer}: deckt das Bild nicht, am Rand ist ein Farbstreifen")), "{report}");
}

#[test]
fn an_open_edge_inside_a_scene_is_found() {
    let lab = Lab::new();
    let scene = lab.comp("1 Hook", 1080, 1920, 3.0);
    let ground = lab.call("layer.newShape", json!({"kind": "rect", "size": [1080, 1920], "position": [540, 960], "fill": "#c4572e"}))["layer"].clone();
    let film = lab.comp("Film", 1080, 1920, 3.0);
    lab.call("layer.addItem", json!({"comp": film, "item": scene, "time": 0}));
    assert!(!check(&lab).contains("Rand"), "{}", check(&lab));
    lab.call("comp.open", json!({"comp": scene}));
    for (time, x) in [(0.0, 540), (2.9, 620)] {
        lab.call("prop.addKey", json!({"layer": ground, "path": "transform/position", "time": time, "value": [x, 960]}));
    }
    lab.call("comp.open", json!({"comp": film}));
    let report = check(&lab);
    assert!(report.contains(&format!("Ebene {ground} in „1 Hook“: deckt das Bild nicht")) && report.contains("links"), "{report}");
}

#[test]
fn a_graphic_that_cuts_into_a_title_is_named() {
    let lab = Lab::new();
    lab.comp("Szene", 1080, 1920, 3.0);
    text(&lab, "Frisch gebrüht.", 120.0, [520.0, 800.0], [0.0, 3.0]);
    let shape = |y: f64, size: [f64; 2]| lab.call("layer.newShape", json!({"kind": "rect", "size": size, "position": [520, y], "fill": "#c4572e"}))["layer"].clone();
    lab.call("layer.arrange", json!({"layers": [shape(780.0, [1000.0, 200.0])], "to": "back"}));
    lab.call("layer.arrange", json!({"layers": [shape(1300.0, [400.0, 400.0])], "to": "back"}));
    assert!(!check(&lab).contains("ragt"), "{}", check(&lab));
    let kettle = shape(900.0, [300.0, 260.0]);
    let report = check(&lab);
    assert!(report.contains(&format!("Ebene {kettle} ragt in die Schrift")), "{report}");
}

#[test]
fn slide_shows_are_called_out() {
    let lab = Lab::new();
    let film = lab.comp("Folien", 640, 360, 9.0);
    text(&lab, "Eine Folie", 60.0, [320.0, 180.0], [0.0, 9.0]);
    let report = check(&lab);
    assert!(report.contains("bewegt sich fast nichts") && report.contains("lange dasselbe Bild"), "{report}");
    lab.call("comp.open", json!({"comp": film}));
    for (index, color) in ["#c4572e", "#f3e9d8", "#2b1d16", "#7c8c6b", "#c4572e", "#f3e9d8"].iter().enumerate() {
        let layer = lab.call("layer.newSolid", json!({"color": color}))["layer"].clone();
        lab.call("layer.timing", json!({"layers": [layer], "in": index as f64 * 1.5, "out": index as f64 * 1.5 + 1.5}));
    }
    assert!(!check(&lab).contains("lange dasselbe Bild"), "{}", check(&lab));
}

#[test]
fn levels_become_advice() {
    let (head, good) = sound_findings(&Ok(json!({"integrated": -14.4, "peak": -1.5})));
    assert!(head.contains("-14.4 LUFS") && good.is_empty());
    assert!(sound_findings(&Ok(json!({"integrated": -15.9, "peak": -6.0}))).1[0].contains("audio.normalize mit target -14"));
    assert!(sound_findings(&Ok(json!({"integrated": -15.9, "peak": -1.0}))).1[0].contains("lautesten Spitzen"));
    let (_, bad) = sound_findings(&Ok(json!({"integrated": -31.0, "peak": -0.1})));
    assert_eq!(bad.len(), 2);
    assert!(bad[0].contains("audio.normalize"));
    assert!(sound_findings(&Err("no sound".into())).1[0].contains("keinen Ton"));
}

#[test]
fn text_behind_another_layer_is_reported_once() {
    let lab = Lab::new();
    lab.comp("Verdeckt", 1080, 1080, 3.0);
    let title = text(&lab, "Kaum zu lesen", 110.0, [540.0, 500.0], [0.0, 3.0]);
    let free = text(&lab, "Gut zu lesen", 110.0, [540.0, 900.0], [0.0, 3.0]);
    let plate = lab.call("layer.newShape", json!({"kind": "rect", "size": [420, 300], "fill": "#d8452e", "position": [420, 480]}))["layer"].clone();
    let report = check(&lab);
    let about = |layer: u64| report.lines().filter(|line| line.contains(&format!("Ebene {layer} "))).count();
    assert!(report.contains(&format!("% von Ebene {plate} verdeckt")), "{report}");
    assert_eq!((about(title), about(free)), (1, 0), "{report}");
    lab.call("layer.arrange", json!({"layers": [plate], "to": "back"}));
    assert!(!check(&lab).contains("verdeckt"));
}

#[test]
fn a_thin_veil_over_the_whole_picture_hides_no_text() {
    let lab = Lab::new();
    lab.comp("Schleier", 1080, 1080, 3.0);
    text(&lab, "Gut zu lesen", 110.0, [540.0, 500.0], [0.0, 3.0]);
    let veil = lab.call("layer.newSolid", json!({"color": "#000000"}))["layer"].clone();
    lab.call("prop.set", json!({"layer": veil, "path": "transform/opacity", "value": 30}));
    assert!(!check(&lab).contains("verdeckt"), "{}", check(&lab));
}
