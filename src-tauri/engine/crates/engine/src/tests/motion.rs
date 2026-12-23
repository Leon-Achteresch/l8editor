use l8engine_keyframe::Keyframe;
use l8engine_project::Property;
use l8engine_time::Tick;
use serde_json::{Value, json};
use std::collections::HashSet;

use crate::Session;
use crate::commands::motion::{LOOKS_JSON, MOTION_JSON, load};

const CATEGORIES: [&str; 13] =
    ["Einblenden", "Betonen", "Ausblenden", "Schleife", "Text", "Kamera", "Licht", "Farbe", "Film", "Stil", "Schatten", "Verlauf", "Hintergrund"];

fn session(width: u32, height: u32, rate: f64, duration: f64) -> Session {
    let mut s = Session::default();
    s.execute("comp.new", json!({"name": "M", "width": width, "height": height, "frameRate": rate, "duration": duration})).unwrap();
    s
}

fn text(s: &mut Session, words: &str) -> u64 {
    s.execute("layer.newText", json!({"text": words, "size": 90})).unwrap()["layer"].as_u64().unwrap()
}

fn solid(s: &mut Session) -> u64 {
    s.execute("layer.newSolid", json!({"name": "S", "color": "#ffffff", "width": 200, "height": 100})).unwrap()["layer"].as_u64().unwrap()
}

fn shape(s: &mut Session) -> u64 {
    s.execute("layer.newShape", json!({"kind": "rect"})).unwrap()["layer"].as_u64().unwrap()
}

fn apply(s: &mut Session, layer: u64, preset: &str, extra: Value) -> Value {
    let mut params = json!({"layers": [layer], "preset": preset});
    params.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
    s.execute("motion.apply", params).unwrap()
}

fn property<'a>(s: &'a Session, layer: u64, path: &str) -> &'a Property {
    s.active_comp().unwrap().layers.iter().find(|l| l.id.0 == layer).unwrap().props.prop(path).unwrap()
}

fn keys<'a>(s: &'a Session, layer: u64, path: &str) -> &'a [Keyframe] {
    &property(s, layer, path).keys
}

fn at(s: &Session, layer: u64, path: &str, seconds: f64) -> Vec<f64> {
    property(s, layer, path).value_at(Tick::from_seconds_f64(seconds)).components()
}

fn near(a: &[f64], b: &[f64]) -> bool {
    a.len() == b.len() && a.iter().zip(b).all(|(x, y)| (x - y).abs() < 1e-3)
}

fn presets(s: &mut Session, params: Value) -> Vec<Value> {
    s.execute("motion.presets", params).unwrap().as_array().unwrap().clone()
}

#[test]
fn the_catalogue_is_valid_unique_and_large_enough() {
    let all = load(&[MOTION_JSON, LOOKS_JSON]).unwrap();
    let mut ids = HashSet::new();
    let mut names = HashSet::new();
    for preset in &all {
        assert!(ids.insert(preset.id.to_lowercase()), "doppelte ID {}", preset.id);
        assert!(names.insert(preset.name.to_lowercase()), "doppelter Name {}", preset.name);
        assert!(CATEGORIES.contains(&preset.category.as_str()), "{}: {}", preset.id, preset.category);
        assert!(preset.name.chars().count() <= 26, "{} ist zu lang", preset.name);
        assert!(!preset.description.is_empty() && !preset.keywords.is_empty(), "{}", preset.id);
    }
    let count = |category: &str| all.iter().filter(|p| p.category == category).count();
    assert!(CATEGORIES[..6].iter().map(|c| count(c)).sum::<usize>() >= 80);
    assert!(CATEGORIES[6..12].iter().map(|c| count(c)).sum::<usize>() >= 25);
    for (id, name, _) in crate::commands::motion::names() {
        assert!(ids.contains(&id.to_lowercase()) && names.contains(&name.to_lowercase()));
    }
}

#[test]
fn every_preset_applies_to_text_shape_and_picture_and_undoes() {
    let mut s = session(640, 360, 30.0, 4.0);
    let layers = [("Text", text(&mut s, "Hallo Welt 25 %\nZeile zwei")), ("Form", shape(&mut s)), ("Bild", solid(&mut s))];
    let clean = s.project.clone();
    for preset in presets(&mut s, json!({})) {
        let id = preset["id"].as_str().unwrap();
        let mut fits = 0;
        for (kind, layer) in layers {
            let applied = s.execute("motion.apply", json!({"layers": [layer], "preset": id}));
            let applied = match applied {
                Ok(value) => value,
                Err(error) => {
                    assert!(preset["applies"] != "any", "{id} auf {kind}: {error}");
                    assert!(s.project.same_content(&clean), "{id}: Fehler ändert nichts");
                    continue;
                }
            };
            fits += 1;
            assert_eq!(applied["stale"], false, "{id}");
            assert!(!s.project.same_content(&clean), "{id} auf {kind} ändert nichts");
            s.execute("edit.undo", json!({})).unwrap();
            assert!(s.project.same_content(&clean), "{id} auf {kind}: ein Rückgängig genügt");
            s.execute("edit.redo", json!({})).unwrap();
            assert!(!s.project.same_content(&clean), "{id}");
            s.execute("edit.undo", json!({})).unwrap();
        }
        assert!(fits > 0 || preset["applies"] == "picture", "{id} passt auf keine Ebene");
    }
}

#[test]
fn entrances_rest_on_the_original_values_and_exits_start_there() {
    let mut s = session(1280, 720, 25.0, 5.0);
    let layer = solid(&mut s);
    let paths = ["transform/position", "transform/scale", "transform/rotation", "transform/opacity"];
    let rest: Vec<Vec<f64>> = paths.iter().map(|p| at(&s, layer, p, 0.0)).collect();
    for preset in presets(&mut s, json!({"layers": [layer]})) {
        let (id, mode) = (preset["id"].as_str().unwrap(), preset["mode"].as_str().unwrap());
        if !["in", "out", "accent"].contains(&mode) || ["swingIn", "dropIn", "hop", "fallOut"].contains(&id) {
            continue;
        }
        let done = apply(&mut s, layer, id, json!({}));
        let (start, end) = (done["start"].as_f64().unwrap(), done["end"].as_f64().unwrap());
        for (path, value) in paths.iter().zip(&rest) {
            if mode != "out" {
                let settled: Vec<f64> = at(&s, layer, path, end);
                let turns = *path == "transform/rotation" && (settled[0] - value[0]).rem_euclid(360.0).min((value[0] - settled[0]).rem_euclid(360.0)) < 1e-3;
                assert!(turns || near(&settled, value), "{id}: {path} endet bei {settled:?} statt {value:?}");
            }
            if mode != "in" {
                assert!(near(&at(&s, layer, path, start), value), "{id}: {path} startet nicht im Ruhezustand");
            }
        }
        s.execute("edit.undo", json!({})).unwrap();
    }
}

#[test]
fn placement_follows_the_layer_and_the_mode() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    s.execute("layer.timing", json!({"layers": [layer], "in": 1.0, "out": 5.0})).unwrap();
    s.execute("time.set", json!({"time": 3.0})).unwrap();
    let entrance = apply(&mut s, layer, "softIn", json!({}));
    assert_eq!(entrance["start"], 1.0);
    let exit = apply(&mut s, layer, "softOut", json!({"duration": 0.5}));
    assert!((exit["end"].as_f64().unwrap() - (5.0 - 1.0 / 30.0)).abs() < 1e-6);
    let accent = apply(&mut s, layer, "pulse", json!({}));
    assert_eq!(accent["start"], 3.0);
    let placed = apply(&mut s, layer, "wiggle", json!({"at": "start"}));
    assert_eq!(placed["start"], 1.0);
    let timed = apply(&mut s, layer, "shake", json!({"time": 2.0}));
    assert_eq!(timed["start"], 2.0);
    let fade: Vec<f64> = [1.0, 2.0, 4.0, 4.9667].iter().map(|t| at(&s, layer, "transform/opacity", t - 1.0 + layer_offset(&s, layer))[0]).collect();
    assert!(fade[0] < 1.0 && fade[1] > 99.0 && fade[2] > 99.0 && fade[3] < 1.0, "{fade:?}");
}

fn layer_offset(s: &Session, layer: u64) -> f64 {
    let l = s.active_comp().unwrap().layers.iter().find(|l| l.id.0 == layer).unwrap().clone();
    l.layer_time(Tick::from_seconds_f64(1.0)).seconds()
}

#[test]
fn a_short_layer_shortens_the_animation_and_a_single_frame_is_refused() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    s.execute("layer.timing", json!({"layers": [layer], "in": 0.0, "out": 0.2})).unwrap();
    let done = apply(&mut s, layer, "elasticIn", json!({}));
    assert!(done["end"].as_f64().unwrap() < 0.2);
    let scale = keys(&s, layer, "transform/scale");
    assert!(scale.windows(2).all(|pair| pair[0].time < pair[1].time));
    assert!(near(&scale.last().unwrap().value.components(), &[100.0, 100.0, 100.0]));
    s.execute("edit.undo", json!({})).unwrap();
    s.execute("layer.timing", json!({"layers": [layer], "in": 0.0, "out": 1.0 / 30.0})).unwrap();
    let error = s.execute("motion.apply", json!({"layers": [layer], "preset": "popIn"})).unwrap_err().to_string();
    assert!(error.contains("zu kurz"), "{error}");
}

#[test]
fn existing_keyframes_survive_and_are_extended() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    for (time, x) in [(2.0, 100.0), (3.0, 400.0)] {
        s.execute("prop.addKey", json!({"layer": layer, "path": "transform/position", "time": time, "value": [x, 180.0]})).unwrap();
    }
    let before: Vec<Vec<f64>> = (60..=180).map(|f| at(&s, layer, "transform/position", f as f64 / 30.0)).collect();
    apply(&mut s, layer, "slideIn", json!({}));
    let after: Vec<Vec<f64>> = (60..=180).map(|f| at(&s, layer, "transform/position", f as f64 / 30.0)).collect();
    assert!(before.iter().zip(&after).all(|(a, b)| near(a, b)));
    assert!(at(&s, layer, "transform/position", 0.0)[0] < -50.0);
    apply(&mut s, layer, "float", json!({}));
    let middle = at(&s, layer, "transform/position", 2.5);
    assert!((middle[0] - 250.0).abs() < 1.0, "die Fahrt bleibt erhalten: {middle:?}");
    assert!(keys(&s, layer, "transform/position").len() < 400);
}

#[test]
fn a_loop_over_a_moving_layer_adds_up_exactly() {
    let mut s = session(640, 360, 30.0, 3.0);
    let layer = solid(&mut s);
    let other = solid(&mut s);
    for (time, y) in [(0.5, 50.0), (1.5, 300.0)] {
        s.execute("prop.addKey", json!({"layer": layer, "path": "transform/position", "time": time, "value": [320.0, y]})).unwrap();
    }
    let base: Vec<f64> = (0..88).map(|f| at(&s, layer, "transform/position", f as f64 / 30.0)[1]).collect();
    let still = at(&s, other, "transform/position", 0.0)[1];
    apply(&mut s, layer, "float", json!({"duration": 1.0}));
    apply(&mut s, other, "float", json!({"duration": 1.0}));
    for (frame, value) in base.iter().enumerate() {
        let time = frame as f64 / 30.0;
        let swing = at(&s, other, "transform/position", time)[1] - still;
        let moved = at(&s, layer, "transform/position", time)[1];
        assert!((moved - value - swing).abs() < 0.8, "Bild {frame}: {moved} statt {}", value + swing);
    }
}

#[test]
fn a_second_entrance_does_not_hide_the_first() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    apply(&mut s, layer, "softIn", json!({}));
    apply(&mut s, layer, "softOut", json!({}));
    apply(&mut s, layer, "softOut", json!({"time": 2.0, "duration": 0.4}));
    apply(&mut s, layer, "softIn", json!({"time": 3.0, "duration": 0.4}));
    let opacity = |t: f64| at(&s, layer, "transform/opacity", t)[0];
    assert!(opacity(1.5) > 99.0, "{}", opacity(1.5));
    assert!(opacity(2.7) < 1.0, "{}", opacity(2.7));
    assert!(opacity(3.0) < 1.0 && opacity(3.6) > 99.0 && opacity(4.8) > 99.0);
    assert!(opacity(5.9666) < 1.0, "das frühere Ausblenden am Ende lebt wieder auf");
}

#[test]
fn a_layer_at_rest_does_not_drift_next_to_an_animation() {
    let track =
        |s: &Session, layer: u64, frames: std::ops::Range<usize>| frames.map(|f| at(s, layer, "transform/position", f as f64 / 30.0)[0]).collect::<Vec<_>>();
    for (points, preset, frames) in [([(0.0, 0.0), (1.0, 960.0)], "slideOut", 31..270), ([(2.0, 100.0), (3.0, 400.0)], "slideIn", 26..60)] {
        let mut s = session(1280, 720, 30.0, 10.0);
        let layer = solid(&mut s);
        for (time, x) in points {
            s.execute("prop.addKey", json!({"layer": layer, "path": "transform/position", "time": time, "value": [x, 300.0]})).unwrap();
        }
        let before = track(&s, layer, frames.clone());
        apply(&mut s, layer, preset, json!({}));
        for (old, new) in before.iter().zip(track(&s, layer, frames)) {
            assert!((old - new).abs() < 0.01, "{preset}: {old} {new}");
        }
    }
}

#[test]
fn own_keyframes_after_a_hidden_stretch_are_kept() {
    let mut s = session(640, 360, 30.0, 12.0);
    let layer = solid(&mut s);
    let own = [(0.0, 100.0), (1.0, 100.0), (1.5, 0.0), (5.0, 0.0), (6.0, 100.0), (9.0, 100.0), (10.0, 0.0)];
    for (time, value) in own {
        s.execute("prop.addKey", json!({"layer": layer, "path": "transform/opacity", "time": time, "value": value})).unwrap();
    }
    apply(&mut s, layer, "softIn", json!({"time": 2.0, "duration": 0.5}));
    let opacity = |t: f64| at(&s, layer, "transform/opacity", t)[0];
    assert!(opacity(1.8) < 1.0 && opacity(3.0) > 99.0 && opacity(5.0) > 99.0 && opacity(8.0) > 99.0 && opacity(10.5) < 1.0);
    let times: Vec<f64> = keys(&s, layer, "transform/opacity").iter().map(|k| k.time.seconds()).collect();
    assert!(own.iter().all(|(time, _)| times.iter().any(|t| (t - time).abs() < 1e-6)), "{times:?}");
}

#[test]
fn an_exit_mutes_later_keyframes_and_says_so() {
    let mut s = session(640, 360, 30.0, 10.0);
    let layer = solid(&mut s);
    for (time, x) in [(6.0, 320.0), (8.0, 100.0)] {
        s.execute("prop.addKey", json!({"layer": layer, "path": "transform/position", "time": time, "value": [x, 180.0]})).unwrap();
    }
    let done = apply(&mut s, layer, "slideOut", json!({"time": 2.0}));
    assert!(done["notes"][0].as_str().unwrap().contains("stummgeschaltet"));
    let muted = |s: &Session| keys(s, layer, "transform/position").iter().filter(|k| k.muted).map(|k| k.value.components()[0]).collect::<Vec<_>>();
    assert_eq!(muted(&s), [320.0, 100.0]);
    apply(&mut s, layer, "slideIn", json!({"time": 4.0, "duration": 0.5}));
    assert!(muted(&s).is_empty());
    let x = |time: f64| at(&s, layer, "transform/position", time)[0];
    assert!((x(5.0) - 320.0).abs() < 0.5 && (x(8.0) - 100.0).abs() < 0.5);
    assert!(x(4.0) < -90.0, "kommt von ganz außen: {}", x(4.0));
}

#[test]
fn muted_keyframes_inside_an_animation_survive() {
    let mut s = session(640, 360, 30.0, 4.0);
    let layer = solid(&mut s);
    for (time, x) in [(0.37, 50.0), (2.0, 320.0)] {
        s.execute("prop.addKey", json!({"layer": layer, "path": "transform/position", "time": time, "value": [x, 180.0]})).unwrap();
    }
    s.execute(
        "keys.select",
        json!({"keys": [{"layer": layer, "prop": "transform/position", "time": keys(&s, layer, "transform/position")[0].time.seconds()}]}),
    )
    .unwrap();
    s.execute("keys.setMuted", json!({})).unwrap();
    apply(&mut s, layer, "slideIn", json!({}));
    assert_eq!(keys(&s, layer, "transform/position").iter().filter(|k| k.muted).count(), 1);
}

#[test]
fn an_exit_in_the_middle_stays_gone_and_an_entrance_brings_the_layer_back() {
    for exit in ["softOut", "slideOut", "popOut", "zoomOut", "blurOut", "maskOut", "fallOut"] {
        let mut s = session(640, 360, 30.0, 10.0);
        let layer = solid(&mut s);
        for (time, x) in [(8.0, 320.0), (9.5, 200.0)] {
            s.execute("prop.addKey", json!({"layer": layer, "path": "transform/position", "time": time, "value": [x, 180.0]})).unwrap();
        }
        let comp = s.active_comp_id().unwrap();
        let ink = |s: &Session, time: f64| {
            let (_, _, pixels) = s.render_rgba8(comp, Tick::from_seconds_f64(time), 64).unwrap();
            pixels.chunks(4).filter(|p| p[0] > 200).count()
        };
        let whole = ink(&s, 1.0);
        apply(&mut s, layer, exit, json!({"time": 4.0, "duration": 0.8}));
        for time in [4.9, 6.0, 8.5, 9.8] {
            assert_eq!(ink(&s, time), 0, "{exit} bei {time}");
        }
        apply(&mut s, layer, "softIn", json!({"time": 6.0, "duration": 0.5}));
        assert_eq!(ink(&s, 5.5), 0, "{exit}: vorher noch weg");
        for time in [7.0, 9.0] {
            assert!(ink(&s, time).abs_diff(whole) <= whole / 8 + 1, "{exit} bei {time}: {} statt {whole}", ink(&s, time));
        }
    }
}

#[test]
fn a_layer_that_fades_in_by_itself_stays_hidden_until_then() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    for (time, value) in [(2.0, 0.0), (3.0, 100.0)] {
        s.execute("prop.addKey", json!({"layer": layer, "path": "transform/opacity", "time": time, "value": value})).unwrap();
    }
    apply(&mut s, layer, "popIn", json!({}));
    let opacity = |t: f64| at(&s, layer, "transform/opacity", t)[0];
    assert!(opacity(0.3) < 0.01 && opacity(1.5) < 0.01 && opacity(3.2) > 99.0);
}

#[test]
fn a_curved_eased_move_keeps_its_shape_and_stays_editable() {
    let mut s = session(1280, 720, 30.0, 12.0);
    let layer = solid(&mut s);
    for (time, point) in [(0.0, [100.0, 500.0]), (4.0, [500.0, 100.0]), (10.0, [900.0, 500.0])] {
        s.execute("prop.addKey", json!({"layer": layer, "path": "transform/position", "time": time, "value": point})).unwrap();
    }
    let selected: Vec<Value> = [0.0, 4.0, 10.0].iter().map(|time| json!({"layer": layer, "prop": "transform/position", "time": time})).collect();
    s.execute("keys.select", json!({"keys": selected})).unwrap();
    s.execute("keys.easyEase", json!({})).unwrap();
    let track = |s: &Session, from: usize| (from..350).map(|f| at(s, layer, "transform/position", f as f64 / 30.0)).collect::<Vec<_>>();
    let before = track(&s, 25);
    apply(&mut s, layer, "slideIn", json!({"duration": 0.8}));
    for (index, (old, new)) in before.iter().zip(track(&s, 25)).enumerate() {
        assert!(old.iter().zip(&new).all(|(a, b)| (a - b).abs() < 0.5), "Bild {}: {old:?} {new:?}", index + 25);
    }
    assert!(keys(&s, layer, "transform/position").len() < 40, "{}", keys(&s, layer, "transform/position").len());
}

#[test]
fn separated_axes_with_keys_do_not_jump() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = text(&mut s, "Titel");
    s.execute("prop.separateDimensions", json!({"layer": layer, "value": true})).unwrap();
    for (time, y) in [(2.0, 100.0), (3.0, 250.0)] {
        s.execute("prop.addKey", json!({"layer": layer, "path": "transform/positionY", "time": time, "value": y})).unwrap();
    }
    let rest = at(&s, layer, "transform/anchor", 0.0);
    apply(&mut s, layer, "popIn", json!({}));
    assert!(near(&at(&s, layer, "transform/anchor", 0.0), &rest));
}

#[test]
fn exits_of_several_layers_end_one_after_another() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layers = [solid(&mut s), solid(&mut s), solid(&mut s)];
    s.execute("motion.apply", json!({"layers": layers, "preset": "softOut", "layerOffset": 0.5})).unwrap();
    let ends: Vec<f64> = layers.iter().map(|l| keys(&s, *l, "transform/opacity").last().unwrap().time.seconds()).collect();
    let last = 6.0 - 1.0 / 30.0;
    assert!(ends.iter().zip([last - 1.0, last - 0.5, last]).all(|(a, b)| (a - b).abs() < 0.02), "{ends:?}");
}

#[test]
fn a_reversed_layer_still_fades_in_at_its_start() {
    let mut s = session(640, 360, 30.0, 4.0);
    let layer = solid(&mut s);
    s.execute("layer.timeReverse", json!({"layers": [layer]})).unwrap();
    apply(&mut s, layer, "softIn", json!({"duration": 1.0}));
    let shown = |s: &Session, time: f64| {
        let l = s.active_comp().unwrap().layers.iter().find(|l| l.id.0 == layer).unwrap().clone();
        property(s, layer, "transform/opacity").value_at(l.layer_time(Tick::from_seconds_f64(time))).components()[0]
    };
    assert!(shown(&s, 0.0) < 5.0 && shown(&s, 0.5) > 20.0 && shown(&s, 1.2) > 99.0 && shown(&s, 3.5) > 99.0);
}

#[test]
fn replace_retunes_the_last_application_in_one_undo_step() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    let clean = s.project.clone();
    let steps = s.history.undo.len();
    apply(&mut s, layer, "slideIn", json!({}));
    for duration in [0.5, 1.0, 1.5] {
        let done = apply(&mut s, layer, "slideIn", json!({"duration": duration, "replace": true}));
        assert_eq!(done["end"], duration);
    }
    let swapped = apply(&mut s, layer, "popIn", json!({"replace": true}));
    assert_eq!(s.execute("motion.state", json!({})).unwrap()["preset"], "popIn");
    assert_eq!(swapped["stale"], false);
    assert!(keys(&s, layer, "transform/position").is_empty());
    assert_eq!(s.history.undo.len(), steps + 1);
    s.execute("edit.undo", json!({})).unwrap();
    assert!(s.project.same_content(&clean));
    let stale = apply(&mut s, layer, "popIn", json!({"replace": true}));
    assert_eq!(stale["stale"], true);
    assert!(s.project.same_content(&clean));
    apply(&mut s, layer, "popIn", json!({}));
    s.execute("layer.rename", json!({"layer": layer, "name": "Neu"})).unwrap();
    assert_eq!(apply(&mut s, layer, "popIn", json!({"replace": true}))["stale"], true);
    assert_eq!(s.execute("motion.state", json!({})).unwrap(), Value::Null);
}

#[test]
fn a_second_preset_is_its_own_undo_step_and_replacing_it_keeps_the_first() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    let steps = s.history.undo.len();
    apply(&mut s, layer, "popIn", json!({}));
    let popped = s.project.clone();
    apply(&mut s, layer, "float", json!({}));
    assert_eq!(s.history.undo.len(), steps + 2);
    apply(&mut s, layer, "sway", json!({"replace": true}));
    assert_eq!(s.history.undo.len(), steps + 2);
    assert_eq!(s.history.undo.last().unwrap().0, "Wiegen");
    assert!(!keys(&s, layer, "transform/scale").is_empty());
    s.execute("edit.undo", json!({})).unwrap();
    assert!(s.project.same_content(&popped));
}

#[test]
fn trying_out_similar_presets_swaps_them_and_other_kinds_add_up() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    let steps = s.history.undo.len();
    let try_out = |s: &mut Session, preset: &str| apply(s, layer, preset, json!({"replace": "similar"}));
    try_out(&mut s, "popIn");
    try_out(&mut s, "slideIn");
    assert_eq!(s.history.undo.len(), steps + 1);
    assert!(keys(&s, layer, "transform/scale").is_empty() && !keys(&s, layer, "transform/position").is_empty());
    try_out(&mut s, "softOut");
    assert_eq!(s.history.undo.len(), steps + 2);
    assert!(!keys(&s, layer, "transform/position").is_empty());
    s.execute("time.set", json!({"time": 2.0})).unwrap();
    try_out(&mut s, "pulse");
    try_out(&mut s, "wiggle");
    assert_eq!(s.history.undo.len(), steps + 3);
    s.execute("time.set", json!({"time": 4.0})).unwrap();
    try_out(&mut s, "wiggle");
    assert_eq!(s.history.undo.len(), steps + 4);
    assert_eq!(s.execute("motion.state", json!({})).unwrap()["start"], 4.0);
}

#[test]
fn retuning_an_accent_keeps_its_place_after_the_playhead_moved() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layer = solid(&mut s);
    s.execute("time.set", json!({"time": 1.0})).unwrap();
    apply(&mut s, layer, "pulse", json!({"at": "playhead"}));
    s.execute("time.set", json!({"time": 4.0})).unwrap();
    for strength in [1.5, 2.0] {
        let tuned = apply(&mut s, layer, "pulse", json!({"at": "playhead", "strength": strength, "replace": true}));
        assert_eq!(tuned["start"], 1.0);
    }
    assert_eq!(apply(&mut s, layer, "pulse", json!({"at": "start", "replace": true}))["start"], 0.0);
    assert_eq!(apply(&mut s, layer, "pulse", json!({"at": "playhead", "replace": true}))["start"], 4.0);
}

#[test]
fn a_background_gets_its_own_layer_behind_everything_and_swaps_in_one_step() {
    let mut s = session(640, 360, 30.0, 4.0);
    let names = |s: &Session| s.active_comp().unwrap().layers.iter().map(|l| l.name.clone()).collect::<Vec<_>>();
    s.execute("motion.apply", json!({"layers": [], "preset": "bgAuroraVeil"})).unwrap();
    assert_eq!(names(&s), ["Polarlicht"]);
    s.execute("edit.undo", json!({})).unwrap();
    let title = text(&mut s, "Titel");
    let clean = s.project.clone();
    let steps = s.history.undo.len();
    s.execute("motion.apply", json!({"layers": [title], "preset": "bgAuroraVeil"})).unwrap();
    assert_eq!(names(&s), ["Titel", "Polarlicht"]);
    s.execute("motion.apply", json!({"preset": "bgSlowFog", "replace": "similar"})).unwrap();
    assert_eq!(names(&s), ["Titel", "Nebel"]);
    assert_eq!(s.history.undo.len(), steps + 1);
    s.execute("edit.undo", json!({})).unwrap();
    assert!(s.project.same_content(&clean));
    let area = solid(&mut s);
    s.execute("motion.apply", json!({"layers": [area], "preset": "bgSlowFog"})).unwrap();
    assert_eq!(s.active_comp().unwrap().layers.len(), 2);
}

#[test]
fn outlines_contrast_with_the_colour_of_the_text() {
    for (fill, light) in [("#ffffff", false), ("#101010", true)] {
        let mut s = session(640, 360, 30.0, 4.0);
        let layer = s.execute("layer.newText", json!({"text": "Hallo", "fill": fill})).unwrap()["layer"].as_u64().unwrap();
        apply(&mut s, layer, "lookSticker", json!({}));
        let styles = s.active_comp().unwrap().layers[0].props.sub("layerStyles").unwrap();
        let stroke = styles.groups().find(|g| g.match_id == "stroke").unwrap();
        assert_eq!(stroke.prop("color").unwrap().value.components()[0] > 0.5, light, "{fill}");
    }
}

#[test]
fn several_layers_start_one_after_another() {
    let mut s = session(640, 360, 30.0, 6.0);
    let layers = [solid(&mut s), solid(&mut s), solid(&mut s)];
    s.execute("motion.apply", json!({"layers": layers, "preset": "popIn", "layerOffset": 0.2})).unwrap();
    let starts: Vec<f64> = layers.iter().map(|l| keys(&s, *l, "transform/scale")[0].time.seconds()).collect();
    assert!(near(&starts, &[0.0, 0.2, 0.4]), "{starts:?}");
    s.execute("edit.undo", json!({})).unwrap();
    assert!(layers.iter().all(|l| keys(&s, *l, "transform/scale").is_empty()));
}

#[test]
fn parallax_moves_the_front_layer_further() {
    let mut s = session(640, 360, 30.0, 4.0);
    let layers = [solid(&mut s), solid(&mut s), solid(&mut s)];
    s.execute("motion.apply", json!({"layers": layers, "preset": "parallax"})).unwrap();
    let reach = |layer: u64| (at(&s, layer, "transform/position", 0.0)[0] - at(&s, layer, "transform/position", 3.9)[0]).abs();
    let (back, middle, front) = (reach(layers[0]), reach(layers[1]), reach(layers[2]));
    assert!(back < middle && middle < front, "{back} {middle} {front}");
}

#[test]
fn a_flight_leaves_the_frame_in_every_format_and_under_a_scaled_parent() {
    for (width, height) in [(1920, 1080), (1080, 1920), (1080, 1080)] {
        let mut s = session(width, height, 30.0, 4.0);
        let layer = solid(&mut s);
        let parent = s.execute("layer.newNull", json!({})).unwrap()["layer"].as_u64().unwrap();
        s.execute("prop.set", json!({"layer": parent, "path": "transform/scale", "value": [50.0, 50.0]})).unwrap();
        s.execute("layer.setParent", json!({"layers": [layer], "parent": parent})).unwrap();
        for (direction, axis) in [("left", 0), ("right", 0), ("up", 1), ("down", 1)] {
            apply(&mut s, layer, "slideIn", json!({"direction": direction}));
            let limit = f64::from(if axis == 0 { width } else { height });
            let moved = (at(&s, layer, "transform/position", 0.0)[axis] - at(&s, layer, "transform/position", 3.0)[axis]).abs() * 0.5;
            assert!(moved > limit * 0.5, "{width}x{height} {direction}: {moved}");
            s.execute("edit.undo", json!({})).unwrap();
        }
    }
}

#[test]
fn odd_frame_rates_and_stretched_layers_keep_keys_on_frames() {
    for rate in [23.976, 29.97, 59.94] {
        let mut s = session(640, 360, rate, 4.0);
        let layer = solid(&mut s);
        for preset in ["elasticIn", "wander", "quake"] {
            apply(&mut s, layer, preset, json!({}));
        }
        let frame_rate = s.active_comp().unwrap().frame_rate;
        for key in keys(&s, layer, "transform/scale") {
            assert_eq!(frame_rate.snap_nearest(key.time), key.time, "{rate}");
        }
    }
    let mut s = session(640, 360, 30.0, 4.0);
    let layer = solid(&mut s);
    s.execute("layer.timeStretch", json!({"layers": [layer], "percent": 200})).unwrap();
    apply(&mut s, layer, "softIn", json!({"duration": 1.0}));
    let last = keys(&s, layer, "transform/opacity").last().unwrap().time.seconds();
    assert!((last - 0.5).abs() < 0.02, "{last}");
}

#[test]
fn separated_position_and_existing_masks_are_respected() {
    let mut s = session(640, 360, 30.0, 4.0);
    let layer = solid(&mut s);
    s.execute("mask.new", json!({"layer": layer, "vertices": [[0, 0], [200, 0], [200, 100], [0, 100]]})).unwrap();
    apply(&mut s, layer, "maskIn", json!({}));
    let masks = s.active_comp().unwrap().layers[0].masks().unwrap();
    assert_eq!(masks.groups().count(), 2);
    let second = masks.groups().nth(1).unwrap();
    assert!(matches!(second.kind, l8engine_project::GroupKind::Mask { mode: l8engine_project::MaskMode::Intersect, .. }));
    assert_eq!(second.prop("path").unwrap().keys.len(), 3);
}

#[test]
fn text_edge_cases_apply_without_errors() {
    let long = "Lorem ipsum dolor sit amet ".repeat(60);
    for words in ["A", "7", "مرحبا بالعالم 25", "שלום עולם 3", "Eins\nZwei\nDrei 4", long.as_str()] {
        let mut s = session(1080, 1920, 30.0, 4.0);
        let layer = text(&mut s, words);
        for preset in presets(&mut s, json!({"category": "Text"})) {
            let id = preset["id"].as_str().unwrap();
            let done = s.execute("motion.apply", json!({"layers": [layer], "preset": id}));
            if id == "counter" && !words.chars().any(|c| c.is_ascii_digit()) {
                assert!(done.unwrap_err().to_string().contains("keine Zahl"));
                continue;
            }
            done.unwrap_or_else(|error| panic!("{id} auf {words:.12}: {error}"));
            s.execute("edit.undo", json!({})).unwrap();
        }
    }
    let mut s = session(640, 360, 30.0, 4.0);
    let empty = text(&mut s, "");
    let error = s.execute("motion.apply", json!({"layers": [empty], "preset": "maskIn"})).unwrap_err().to_string();
    assert!(error.contains("leer"), "{error}");
}

#[test]
fn a_very_long_loop_stays_editable_and_says_where_it_ends() {
    let mut s = session(640, 360, 30.0, 3600.0);
    let layer = solid(&mut s);
    let done = apply(&mut s, layer, "jitter", json!({}));
    assert!(keys(&s, layer, "transform/position").len() <= 720);
    assert!(done["notes"][0].as_str().unwrap().contains("sehr lang"));
}

#[test]
fn bad_input_is_refused_with_a_clear_message() {
    let mut s = session(640, 360, 30.0, 4.0);
    let layer = solid(&mut s);
    let camera = s.execute("layer.newCamera", json!({})).unwrap()["layer"].as_u64().unwrap();
    let light = s.execute("layer.newLight", json!({})).unwrap()["layer"].as_u64().unwrap();
    let clean = s.project.clone();
    let mut refused = |params: Value, part: &str| {
        let error = s.execute("motion.apply", params.clone()).unwrap_err().to_string();
        assert!(error.contains(part), "{params}: {error}");
        assert!(s.project.same_content(&clean));
    };
    refused(json!({"layers": [layer], "preset": "slideInn"}), "gibt es nicht");
    refused(json!({"layers": [layer], "preset": "slideIn", "direction": "diagonal"}), "nicht möglich");
    refused(json!({"layers": [layer], "preset": "slideIn", "duration": -1}), "zwischen");
    refused(json!({"layers": [layer], "preset": "slideIn", "strength": 99}), "zwischen");
    refused(json!({"layers": [layer], "preset": "typewriter"}), "nur bei Text");
    refused(json!({"layers": [layer], "preset": "drawIn"}), "nur bei Formen");
    refused(json!({"layers": [light], "preset": "popIn"}), "nur bei Ebenen mit Bild");
    refused(json!({"layers": [camera], "preset": "softIn"}), "nicht bei Kameras");
    refused(json!({"layers": []}), "preset");
    s.execute("layer.setSwitch", json!({"layers": [layer], "switch": "locked", "value": true})).unwrap();
    let error = s.execute("motion.apply", json!({"layers": [layer], "preset": "popIn"})).unwrap_err().to_string();
    assert!(error.contains("gesperrt"), "{error}");
}

#[test]
fn cameras_take_camera_presets() {
    let mut s = session(1920, 1080, 30.0, 4.0);
    let camera = s.execute("layer.newCamera", json!({})).unwrap()["layer"].as_u64().unwrap();
    let zoom = at(&s, camera, "cameraOptions/zoom", 0.0)[0];
    apply(&mut s, camera, "kenBurnsIn", json!({}));
    assert!((at(&s, camera, "cameraOptions/zoom", 3.95)[0] / zoom - 1.2).abs() < 0.01);
    assert_eq!(keys(&s, camera, "transform/position").len(), keys(&s, camera, "transform/poi").len());
    let turn = |s: &mut Session, extra: Value| {
        apply(s, camera, "roll", extra);
        let angle = at(s, camera, "transform/rotation", 0.0)[0];
        s.execute("edit.undo", json!({})).unwrap();
        angle
    };
    let left = turn(&mut s, json!({"direction": "left"}));
    assert!(left.abs() > 0.5 && (turn(&mut s, json!({"direction": "right"})) + left).abs() < 1e-6);
    assert!((turn(&mut s, json!({"direction": "left", "strength": 2.0})) - 2.0 * left).abs() < 1e-6);
}

#[test]
fn search_understands_german_and_english() {
    let mut s = session(640, 360, 30.0, 4.0);
    for (query, id) in [
        ("fliegen drehen", "spinFlyIn"),
        ("bounce", "dropIn"),
        ("Schreibmaschine", "typewriter"),
        ("typewriter", "typewriter"),
        ("ken burns", "kenBurnsIn"),
        ("Zähler", "counter"),
        ("zaehler", "counter"),
        ("RGB split", "lookRgb"),
        ("halftone", "lookHalftone"),
        ("Titel soll reinfliegen und sich drehen", "spinFlyIn"),
    ] {
        let found = presets(&mut s, json!({"search": query}));
        assert!(found.iter().take(6).any(|p| p["id"] == id), "{query}: {:?}", found.iter().take(6).map(|p| p["id"].clone()).collect::<Vec<_>>());
    }
    assert!(presets(&mut s, json!({"search": "xyzzy"})).is_empty());
    assert!(presets(&mut s, json!({"category": "Kamera"})).iter().all(|p| p["category"] == "Kamera"));
    assert_eq!(presets(&mut s, json!({"limit": 3})).len(), 3);
    let looks = presets(&mut s, json!({"category": "Look"}));
    assert!(looks.len() >= 25 && looks.iter().all(|p| p["mode"] == "look" && p["category"] != "Hintergrund"));
    let layer = solid(&mut s);
    assert!(presets(&mut s, json!({"layers": [layer]})).iter().all(|p| p["applies"] != "text"));
}

#[test]
fn the_result_survives_saving_and_loading() {
    let mut s = session(640, 360, 30.0, 4.0);
    let layer = text(&mut s, "Umsatz 1.250 €");
    for preset in ["maskIn", "wordsUp", "blurOut", "float", "lookSticker"] {
        apply(&mut s, layer, preset, json!({}));
    }
    let stored = serde_json::to_string(&*s.project).unwrap();
    let loaded: l8engine_project::Project = serde_json::from_str(&stored).unwrap();
    assert!(loaded.same_content(&s.project));
}
