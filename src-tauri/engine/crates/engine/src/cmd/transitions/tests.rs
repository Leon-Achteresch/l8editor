use super::*;
use l8engine_project::{Footage, FootageKind};
use l8engine_time::FrameRate;
use std::sync::Arc;

struct Scene {
    s: Session,
    comp: u64,
}

impl Scene {
    fn new(rate: f64) -> Scene {
        let mut s = Session::new();
        let comp =
            s.execute("comp.new", json!({"name": "Main", "width": 320, "height": 180, "duration": 20, "frameRate": rate})).unwrap()["comp"].as_u64().unwrap();
        Scene { s, comp }
    }

    fn run(&mut self, command: &str, params: Value) -> Value {
        self.s.execute_checked(command, params).unwrap()
    }

    fn fails(&mut self, command: &str, params: Value) -> String {
        let before = (self.s.project.to_json(), self.s.history.undo.len());
        let error = self.s.execute_checked(command, params).unwrap_err().to_string();
        assert_eq!(before, (self.s.project.to_json(), self.s.history.undo.len()), "a refused command must change nothing");
        error
    }

    fn solid(&mut self, start: f64, end: f64) -> u64 {
        let id = self.run("layer.newSolid", json!({"color": "#ff0000"}))["layer"].as_u64().unwrap();
        self.run("layer.timing", json!({"layers": [id], "in": start, "out": end}));
        id
    }

    fn media(&mut self, kind: FootageKind, sound: bool, seconds: f64, start: f64, from: f64, to: f64) -> u64 {
        let f = Footage {
            path: "clip".into(),
            kind,
            width: 320,
            height: 180,
            has_video: kind != FootageKind::Audio,
            has_audio: sound,
            frame_rate: FrameRate::new(25, 1),
            duration: Tick::from_seconds_f64(seconds),
            ..Default::default()
        };
        let item = Arc::make_mut(&mut self.s.project).add_item("Clip", l8engine_color::Label::SeaFoam, None, ItemKind::Footage(f));
        self.run("layer.addItem", json!({"item": item.0, "time": start, "in": from, "out": to}))["layer"].as_u64().unwrap()
    }

    fn layer(&self, id: u64) -> &Layer {
        self.s.project.comp(ItemId(self.comp)).unwrap().layer(LayerId(id)).unwrap()
    }

    fn info(&mut self, id: u64) -> Value {
        let comp = self.run("comp.info", json!({}));
        comp["layers"].as_array().unwrap().iter().find(|l| l["id"] == json!(id)).unwrap().clone()
    }

    fn track(&mut self, rows: &[&[u64]]) {
        let tracks: Vec<Value> =
            rows.iter().enumerate().map(|(i, layers)| json!({"id": format!("t{i}"), "name": "Video", "kind": "video", "layers": layers})).collect();
        let comp = ItemId(self.comp);
        Arc::make_mut(&mut self.s.project).comp_mut(comp).unwrap().timeline_tracks = serde_json::from_value(json!(tracks)).unwrap();
    }

    fn undo_steps(&self) -> usize {
        self.s.history.undo.len()
    }
}

fn close(value: &Value, expected: f64) {
    assert!((value.as_f64().unwrap() - expected).abs() < 1e-9, "{value} != {expected}");
}

#[test]
fn a_fade_is_one_undo_step_and_keeps_opacity_keyframes() {
    let mut t = Scene::new(25.0);
    let id = t.solid(1.0, 5.0);
    for (time, value) in [(1, 20), (4, 80)] {
        t.run("prop.addKey", json!({"layer": id, "path": "transform/opacity", "time": time, "timeBase": "comp", "value": value}));
    }
    let opacity = t.layer(id).props.prop("transform/opacity").unwrap().clone();
    let steps = t.undo_steps();
    t.run("layer.fade", json!({"layers": [id], "in": 1, "out": 0.4, "curve": "smooth"}));
    assert_eq!(t.undo_steps(), steps + 1);
    let info = t.info(id);
    assert_eq!(info["transitions"]["start"]["kind"], "dissolve");
    assert_eq!(info["transitions"]["start"]["curve"], "smooth");
    close(&info["transitions"]["start"]["duration"], 1.0);
    close(&info["transitions"]["end"]["duration"], 0.4);
    assert_eq!(t.layer(id).props.prop("transform/opacity").unwrap(), &opacity);
    t.run("layer.fade", json!({"layers": [id], "in": 0}));
    assert!(t.info(id)["transitions"].get("start").is_none());
    close(&t.info(id)["transitions"]["end"]["duration"], 0.4);
    assert!(t.s.undo() && t.s.undo());
    assert!(t.layer(id).transitions.is_empty());
}

#[test]
fn lengths_snap_to_whole_frames_at_every_frame_rate() {
    for rate in [23.976, 24.0, 25.0, 29.97, 30.0, 59.94, 60.0] {
        let mut t = Scene::new(rate);
        let (a, b) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0));
        t.run("layer.fade", json!({"layers": [a], "in": 0.777}));
        t.run("transition.apply", json!({"edges": [{"layer": a, "edge": "end"}], "kind": "wipe", "duration": 0.777, "align": "center"}));
        let frame_rate = t.s.project.comp(ItemId(t.comp)).unwrap().frame_rate;
        for ticks in [t.layer(a).transitions.start, t.layer(a).transitions.end, t.layer(b).transitions.start].into_iter().flatten().map(|x| x.duration) {
            assert_eq!(frame_rate.snap_nearest(ticks), ticks, "{rate}");
            assert!(ticks > Tick::ZERO);
        }
        assert!(t.info(a)["transitions"]["end"]["partner"] == json!(b), "{rate}");
    }
}

#[test]
fn a_transition_on_a_cut_joins_both_clips_without_moving_them() {
    let mut t = Scene::new(25.0);
    let (a, b) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0));
    let steps = t.undo_steps();
    let reply = t.run("transition.apply", json!({"layer": a, "edge": "end", "kind": "push", "direction": "left", "duration": 1}));
    assert_eq!(t.undo_steps(), steps + 1);
    assert_eq!(reply["transitions"].as_array().unwrap().len(), 2);
    let (out, into) = (t.info(a), t.info(b));
    assert_eq!((out["out"].as_f64(), into["in"].as_f64()), (Some(4.0), Some(4.0)));
    assert_eq!(out["transitions"]["end"]["partner"], json!(b));
    assert_eq!(into["transitions"]["start"]["partner"], json!(a));
    assert_eq!(out["transitions"]["end"]["direction"], "left");
    close(&out["transitions"]["end"]["window"][0], 3.52);
    close(&out["transitions"]["end"]["window"][1], 4.52);
    assert_eq!(out["transitions"]["end"]["repeatsFrames"], false);
}

#[test]
fn editing_and_removing_a_join_changes_both_sides_in_one_step() {
    let mut t = Scene::new(25.0);
    let (a, b) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0));
    t.run("transition.apply", json!({"layer": a, "edge": "end", "kind": "wipe", "duration": 1, "align": "center"}));
    let steps = t.undo_steps();
    t.run("transition.edit", json!({"layer": b, "edge": "start", "kind": "blur", "curve": "smooth", "duration": 2}));
    assert_eq!(t.undo_steps(), steps + 1);
    for (id, edge) in [(a, "end"), (b, "start")] {
        assert_eq!(t.info(id)["transitions"][edge]["kind"], "blur");
        assert_eq!(t.info(id)["transitions"][edge]["curve"], "smooth");
    }
    let window = t.info(a)["transitions"]["end"]["window"].clone();
    close(&json!(window[1].as_f64().unwrap() - window[0].as_f64().unwrap()), 2.0);
    t.run("transition.edit", json!({"layer": a, "edge": "end", "before": 0.2, "after": 0.6}));
    let window = t.info(b)["transitions"]["start"]["window"].clone();
    close(&window[0], 3.8);
    close(&window[1], 4.6);
    t.run("transition.edit", json!({"layer": a, "edge": "end", "align": "before"}));
    close(&t.info(a)["transitions"]["end"]["window"][1], 4.0);
    assert!(t.fails("transition.edit", json!({"layer": a, "edge": "end", "before": 0, "after": 0})).contains("one frame"));
    let steps = t.undo_steps();
    assert_eq!(t.run("transition.remove", json!({"layer": b, "edge": "start"}))["removed"], 1);
    assert_eq!(t.undo_steps(), steps + 1);
    assert!(t.layer(a).transitions.is_empty() && t.layer(b).transitions.is_empty());
    t.s.undo();
    assert_eq!(t.info(a)["transitions"]["end"]["partner"], json!(b));
}

#[test]
fn missing_material_moves_the_join_to_the_side_that_has_frames() {
    let video = FootageKind::Video;
    let mut t = Scene::new(25.0);
    let a = t.media(video, false, 4.0, 0.0, 0.0, 4.0);
    let b = t.media(video, false, 10.0, 2.0, 4.0, 8.0);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 1}));
    let edge = t.info(a)["transitions"]["end"].clone();
    close(&edge["window"][0], 3.0);
    close(&edge["window"][1], 4.0);
    assert_eq!(edge["repeatsFrames"], false);
    assert_eq!(edge["partner"], json!(b));
    t.run("transition.edit", json!({"layer": a, "edge": "end", "align": "center"}));
    assert_eq!(t.info(a)["transitions"]["end"]["repeatsFrames"], true);
    let mut t = Scene::new(25.0);
    let a = t.media(video, false, 10.0, 0.0, 0.0, 4.0);
    t.media(video, false, 10.0, 4.0, 4.0, 8.0);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 1}));
    close(&t.info(a)["transitions"]["end"]["window"][0], 4.0);
    let mut t = Scene::new(25.0);
    let a = t.media(video, false, 4.0, 0.0, 0.0, 4.0);
    t.media(video, false, 10.0, 4.0, 4.0, 8.0);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 1}));
    let edge = t.info(a)["transitions"]["end"].clone();
    close(&edge["window"][0], 3.52);
    assert_eq!(edge["repeatsFrames"], true);
}

#[test]
fn several_selected_clips_get_the_default_on_every_edge_and_joins_where_they_meet() {
    let mut t = Scene::new(25.0);
    let ids = [t.solid(0.0, 4.0), t.solid(4.0, 8.0), t.solid(9.0, 12.0)];
    t.run(
        "prefs.set",
        json!({"values": {"general.defaultTransition": "slide", "general.defaultTransitionDirection": "up", "general.defaultTransitionSeconds": 0.4}}),
    );
    t.run("layer.select", json!({"layers": ids}));
    let steps = t.undo_steps();
    t.run("transition.applyDefault", json!({}));
    assert_eq!(t.undo_steps(), steps + 1);
    assert_eq!(t.info(ids[0])["transitions"]["end"]["partner"], json!(ids[1]));
    assert_eq!(t.info(ids[1])["transitions"]["end"]["partner"], Value::Null);
    for id in ids {
        for edge in ["start", "end"] {
            assert_eq!(t.info(id)["transitions"][edge]["kind"], "slide");
            assert_eq!(t.info(id)["transitions"][edge]["direction"], "up");
        }
    }
    close(&t.info(ids[2])["transitions"]["start"]["duration"], 0.4);
    t.run("transition.remove", json!({"layers": ids}));
    assert!(ids.iter().all(|id| t.layer(*id).transitions.is_empty()));
    t.run("transition.apply", json!({"layers": ids, "edge": "cuts", "kind": "dissolve"}));
    assert!(t.layer(ids[0]).transitions.start.is_none() && t.layer(ids[2]).transitions.is_empty());
    assert!(t.layer(ids[1]).transitions.start.is_some());
    assert!(t.fails("transition.apply", json!({"layers": [ids[2]], "edge": "cuts", "kind": "dissolve"})).contains("cut"));
}

#[test]
fn sound_follows_picture_only_when_asked_and_crossfades_with_constant_power() {
    let mut t = Scene::new(25.0);
    let a = t.media(FootageKind::Video, true, 10.0, 0.0, 0.0, 4.0);
    let b = t.media(FootageKind::Video, true, 10.0, 0.0, 4.0, 8.0);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "kind": "wipe"}));
    assert!(t.layer(a).audio_fades.is_empty());
    t.run("transition.apply", json!({"layer": a, "edge": "end", "media": "audio", "duration": 1}));
    let (out, into) = (t.info(a), t.info(b));
    assert_eq!(out["audioTransitions"]["end"]["curve"], "smooth");
    assert_eq!(out["audioTransitions"]["end"]["partner"], json!(b));
    assert_eq!(into["audioTransitions"]["start"]["partner"], json!(a));
    t.run("transition.edit", json!({"layer": b, "edge": "start", "media": "audio", "curve": "exponential", "duration": 2}));
    assert_eq!(t.info(a)["audioTransitions"]["end"]["curve"], "exponential");
    t.run("layer.fade", json!({"layer": a, "out": 0.5, "media": "audio"}));
    assert_eq!(t.info(a)["audioTransitions"]["end"]["partner"], Value::Null);
    assert!(t.layer(b).audio_fades.is_empty());
    assert!(t.layer(a).transitions.end.is_some());
    t.run("transition.remove", json!({"layer": a, "media": "audio"}));
    assert!(t.layer(a).audio_fades.is_empty() && t.layer(a).transitions.end.is_some());
}

#[test]
fn audio_clips_take_a_transition_without_naming_the_medium_and_silent_layers_refuse_sound() {
    let mut t = Scene::new(25.0);
    let a = t.media(FootageKind::Audio, true, 10.0, 0.0, 0.0, 4.0);
    let b = t.media(FootageKind::Audio, true, 10.0, 0.0, 4.0, 8.0);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "kind": "dissolve"}));
    assert_eq!(t.info(a)["audioTransitions"]["end"]["partner"], json!(b));
    assert!(t.layer(a).transitions.is_empty());
    let silent = t.solid(0.0, 4.0);
    t.fails("layer.fade", json!({"layer": silent, "in": 1, "media": "audio"}));
    t.run("layer.fade", json!({"layer": silent, "in": 1}));
    assert!(t.layer(silent).audio_fades.is_empty() && t.layer(silent).transitions.start.is_some());
    let camera = t.run("layer.newCamera", json!({}))["layer"].clone();
    t.fails("layer.fade", json!({"layer": camera, "in": 1}));
}

#[test]
fn locked_layers_and_wrong_values_are_refused_with_a_reason() {
    let mut t = Scene::new(25.0);
    let (a, b) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0));
    assert!(t.fails("transition.apply", json!({"layer": a, "edge": "end", "kind": "star"})).contains("dissolve"));
    assert!(t.fails("transition.apply", json!({"layer": a, "edge": "end", "direction": "north"})).contains("left"));
    assert!(t.fails("transition.apply", json!({"layer": a, "kind": "wipe"})).contains("edge"));
    t.fails("transition.apply", json!({"layer": a, "edge": "end", "duration": 0}));
    t.fails("transition.apply", json!({"layer": a, "edge": "end", "duration": 61}));
    t.fails("transition.edit", json!({"layer": a, "edge": "end", "duration": 1}));
    t.fails("layer.fade", json!({"layer": a}));
    t.run("layer.setSwitch", json!({"layers": [a], "switch": "locked", "value": true}));
    assert!(t.fails("layer.fade", json!({"layer": a, "in": 1})).contains("locked"));
    t.run("transition.apply", json!({"layer": b, "edge": "start", "kind": "wipe"}));
    assert!(t.layer(a).transitions.is_empty(), "a locked neighbour is left alone");
    assert_eq!(t.info(b)["transitions"]["start"]["partner"], Value::Null);
}

#[test]
fn splitting_moving_and_duplicating_keep_transitions_where_they_belong() {
    let mut t = Scene::new(25.0);
    let (a, b) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0));
    t.run("layer.fade", json!({"layer": a, "in": 1}));
    t.run("transition.apply", json!({"layer": a, "edge": "end", "kind": "wipe", "duration": 1}));
    t.run("time.set", json!({"time": 2}));
    let tail = t.run("edit.splitLayer", json!({"layers": [a]}))[0].as_u64().unwrap();
    assert!(t.layer(a).transitions.start.is_some() && t.layer(a).transitions.end.is_none());
    assert!(t.layer(tail).transitions.start.is_none());
    assert_eq!(t.info(tail)["transitions"]["end"]["partner"], json!(b));
    let copy = t.run("edit.duplicate", json!({"layers": [b]}))[0].as_u64().unwrap();
    assert!(t.layer(copy).transitions.is_empty(), "a copy without its partner has no join");
    assert_eq!(t.info(tail)["transitions"]["end"]["partner"], json!(b));
    t.run("edit.clear", json!({"layers": [copy]}));
    let copies = t.run("edit.duplicate", json!({"layers": [tail, b]}));
    t.run("layer.timing", json!({"layers": copies, "delta": 8}));
    let (x, y) = (copies[0].as_u64().unwrap(), copies[1].as_u64().unwrap());
    assert_eq!(t.info(x)["transitions"]["end"]["partner"], json!(y));
    assert_eq!(t.info(tail)["transitions"]["end"]["partner"], json!(b));
    t.run("layer.timing", json!({"layers": [b], "delta": 1}));
    assert_eq!(t.info(tail)["transitions"]["end"]["partner"], Value::Null);
    t.run("layer.timing", json!({"layers": [b], "delta": -1}));
    assert_eq!(t.info(tail)["transitions"]["end"]["partner"], json!(b));
    t.run("layer.timing", json!({"layers": [a], "in": 1}));
    close(&t.info(a)["transitions"]["start"]["duration"], 1.0);
}

#[test]
fn trimming_below_both_fades_shrinks_them_and_extending_restores_them() {
    let mut t = Scene::new(25.0);
    let a = t.solid(0.0, 4.0);
    t.run("layer.fade", json!({"layer": a, "in": 1, "out": 1}));
    t.run("layer.timing", json!({"layers": [a], "out": 0.4}));
    close(&t.info(a)["transitions"]["start"]["effective"], 0.2);
    close(&t.info(a)["transitions"]["start"]["duration"], 1.0);
    t.run("layer.timing", json!({"layers": [a], "out": 4}));
    close(&t.info(a)["transitions"]["start"]["effective"], 1.0);
}

#[test]
fn a_fade_out_on_a_clip_past_the_end_of_the_comp_ends_with_the_comp() {
    let mut t = Scene::new(25.0);
    let a = t.media(FootageKind::Video, false, 60.0, 0.0, 0.0, 60.0);
    let steps = t.undo_steps();
    t.run("layer.fade", json!({"layer": a, "out": 1}));
    assert_eq!(t.undo_steps(), steps + 1);
    close(&t.info(a)["out"], 20.0);
    t.run("layer.fade", json!({"layer": a, "out": 0}));
    close(&t.info(a)["out"], 20.0);
}

#[test]
fn stretching_and_reversing_keep_the_fade_at_the_clip_edge() {
    let mut t = Scene::new(25.0);
    let a = t.media(FootageKind::Video, true, 4.0, 0.0, 0.0, 4.0);
    t.run("layer.fade", json!({"layer": a, "in": 1, "out": 0.4}));
    t.run("layer.select", json!({"layers": [a]}));
    t.run("layer.timeStretch", json!({"percent": 200}));
    close(&t.info(a)["transitions"]["start"]["duration"], 1.0);
    t.run("layer.timeReverse", json!({}));
    let info = t.info(a);
    close(&info["transitions"]["start"]["duration"], 1.0);
    close(&info["transitions"]["end"]["duration"], 0.4);
}

#[test]
fn precomposing_one_side_hands_the_join_to_the_precomp() {
    let mut t = Scene::new(25.0);
    let (a, b) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0));
    t.run("transition.apply", json!({"layer": a, "edge": "end", "kind": "wipe", "duration": 1}));
    let made = t.run("layer.precompose", json!({"layers": [a], "name": "Nest", "mode": "move", "adjustDuration": true}));
    let nest = made["layer"].as_u64().unwrap();
    assert_eq!(t.info(nest)["transitions"]["end"]["partner"], json!(b));
    let inner = t.s.project.comp(ItemId(made["comp"].as_u64().unwrap())).unwrap();
    assert!(inner.layers.iter().all(|l| l.transitions.is_empty()));
}

#[test]
fn projects_keep_transitions_through_save_and_open() {
    let mut t = Scene::new(29.97);
    let (a, b) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0));
    t.run("transition.apply", json!({"layer": a, "edge": "end", "kind": "slide", "direction": "down", "curve": "exponential"}));
    t.run("layer.fade", json!({"layer": b, "out": 1}));
    let before = [t.info(a), t.info(b)];
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("fades.ecproj");
    t.run("file.saveAs", json!({"path": path}));
    t.run("file.open", json!({"path": path}));
    assert_eq!([t.info(a), t.info(b)], before);
}

#[test]
fn precomposing_without_a_new_duration_keeps_the_join_and_its_moving_picture() {
    let mut t = Scene::new(25.0);
    let (a, b, c) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0), t.solid(8.0, 12.0));
    t.track(&[&[a, b, c]]);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 1}));
    let steps = t.undo_steps();
    let made = t.run("layer.precompose", json!({"layers": [a], "name": "Nest", "mode": "move"}));
    assert_eq!(t.undo_steps(), steps + 1);
    let nest = made["layer"].as_u64().unwrap();
    let info = t.info(nest);
    assert_eq!(info["transitions"]["end"]["partner"], json!(b));
    assert_eq!(info["transitions"]["end"]["repeatsFrames"], false);
    close(&info["out"], 4.0);
    let inner = t.s.project.comp(ItemId(made["comp"].as_u64().unwrap())).unwrap();
    assert_eq!(inner.layers[0].out_point, inner.frame_rate.tick_of(113));
    let comp = t.s.project.comp(ItemId(t.comp)).unwrap();
    assert_eq!(comp.timeline_tracks[0].layers, [nest, b, c].map(LayerId));
}

#[test]
fn a_locked_neighbour_keeps_its_side_of_the_join() {
    let mut t = Scene::new(25.0);
    let (a, b) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0));
    t.run("transition.apply", json!({"layer": a, "edge": "end"}));
    t.run("layer.setSwitch", json!({"layers": [a], "switch": "locked", "value": true}));
    for (command, params) in [
        ("transition.apply", json!({"layer": b, "edge": "start", "kind": "zoom"})),
        ("transition.remove", json!({"layers": [b], "edge": "start"})),
        ("layer.fade", json!({"layer": b, "in": 1})),
        ("transition.edit", json!({"layer": b, "edge": "start", "duration": 2})),
    ] {
        assert!(t.fails(command, params).contains("locked"), "{command}");
    }
    t.run("layer.fade", json!({"layer": b, "out": 1}));
    assert_eq!(t.info(b)["transitions"]["start"]["partner"], json!(a));
}

#[test]
fn clips_only_join_within_their_own_track() {
    let mut t = Scene::new(25.0);
    let [b1, x, a1, b2, a2] = [(4.0, 8.0), (8.0, 9.0), (0.0, 4.0), (4.0, 8.0), (0.0, 4.0)].map(|(start, end)| t.solid(start, end));
    t.track(&[&[b1, x, a1], &[b2, a2]]);
    t.run("transition.apply", json!({"layers": [a1, a2], "edge": "end"}));
    assert_eq!(t.info(a1)["transitions"]["end"]["partner"], json!(b1));
    assert_eq!(t.info(a2)["transitions"]["end"]["partner"], json!(b2));
    t.run("transition.apply", json!({"layer": b2, "edge": "end"}));
    let title = t.run("layer.newText", json!({"text": "Titel"}))["layer"].as_u64().unwrap();
    t.run("layer.timing", json!({"layers": [title], "in": 9, "out": 12}));
    t.run("transition.apply", json!({"layer": x, "edge": "end"}));
    assert_eq!(t.info(x)["transitions"]["end"]["partner"], Value::Null);
}

#[test]
fn a_title_above_the_cut_does_not_take_the_place_of_the_next_clip() {
    let mut t = Scene::new(25.0);
    let (b, a) = (t.solid(4.0, 8.0), t.solid(0.0, 4.0));
    let title = t.run("layer.newText", json!({"text": "Titel"}))["layer"].as_u64().unwrap();
    t.run("layer.timing", json!({"layers": [title], "in": 4, "out": 8}));
    t.run("transition.apply", json!({"layer": a, "edge": "end"}));
    assert_eq!(t.info(a)["transitions"]["end"]["partner"], json!(b));
    assert_eq!(t.info(title)["transitions"], Value::Null);
}

#[test]
fn very_short_values_become_one_frame_and_only_zero_removes() {
    let mut t = Scene::new(25.0);
    let a = t.solid(0.0, 4.0);
    t.run("layer.fade", json!({"layer": a, "in": 0.01}));
    close(&t.info(a)["transitions"]["start"]["duration"], 0.04);
    t.run("layer.fade", json!({"layer": a, "in": 0}));
    assert_eq!(t.info(a)["transitions"], Value::Null);
}

#[test]
fn a_one_frame_sound_join_can_still_change_its_curve() {
    let mut t = Scene::new(30.0);
    let a = t.media(FootageKind::Audio, true, 10.0, 0.0, 0.0, 4.0);
    t.media(FootageKind::Audio, true, 10.0, 2.0, 4.0, 8.0);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 0.03, "media": "audio"}));
    t.run("transition.edit", json!({"layer": a, "edge": "end", "media": "audio", "curve": "exponential"}));
    assert_eq!(t.info(a)["audioTransitions"]["end"]["curve"], "exponential");
}

#[test]
fn trimming_the_comp_drops_the_fades_it_cuts_off_and_keeps_the_others() {
    let mut t = Scene::new(25.0);
    let (whole, inside) = (t.solid(0.0, 10.0), t.solid(4.0, 7.0));
    t.run("layer.fade", json!({"layers": [whole, inside], "in": 1, "out": 1}));
    let comp = ItemId(t.comp);
    Arc::make_mut(&mut t.s.project).comp_mut(comp).unwrap().work_area = (Tick::from_seconds_f64(3.0), Tick::from_seconds_f64(8.0));
    t.run("comp.trimToWorkArea", json!({}));
    assert_eq!(t.info(whole)["transitions"], Value::Null);
    close(&t.info(inside)["transitions"]["start"]["duration"], 1.0);
    close(&t.info(inside)["transitions"]["end"]["duration"], 1.0);
}

#[test]
fn a_join_reports_how_far_each_side_can_grow() {
    let mut t = Scene::new(25.0);
    let (a, _) = (t.solid(0.0, 2.0), t.solid(2.0, 5.0));
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 0.4}));
    t.run("layer.fade", json!({"layer": a, "in": 0.52}));
    let limits = t.info(a)["transitions"]["end"]["limits"].clone();
    close(&limits[0], 1.48);
    close(&limits[1], 3.0);
}

#[test]
fn splitting_a_joined_clip_on_a_track_keeps_the_transition_at_the_cut() {
    let mut t = Scene::new(25.0);
    let (a, b, c) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0), t.solid(8.0, 12.0));
    t.track(&[&[a, b, c]]);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 1}));
    t.run("time.set", json!({"time": 2}));
    t.run("layer.select", json!({"layers": [a]}));
    t.run("edit.splitLayer", json!({}));
    let partner = t.info(b)["transitions"]["start"]["partner"].as_u64().unwrap();
    assert!(![a, b, c].contains(&partner));
    close(&t.info(partner)["in"], 2.0);
}

#[test]
fn precomposing_a_clip_with_its_title_takes_the_place_of_the_clip() {
    let mut t = Scene::new(25.0);
    let (a, b, c, title) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0), t.solid(8.0, 12.0), t.solid(1.0, 2.0));
    t.track(&[&[title], &[a, b, c]]);
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 1}));
    let nest = t.run("layer.precompose", json!({"layers": [title, a], "name": "Nest"}))["layer"].as_u64().unwrap();
    assert_eq!(t.info(nest)["transitions"]["end"]["partner"], json!(b));
    assert_eq!(t.s.project.comp(ItemId(t.comp)).unwrap().timeline_tracks[1].layers, [nest, b, c].map(LayerId));
}

#[test]
fn precomposing_around_a_joined_clip_does_not_stretch_it() {
    let mut t = Scene::new(25.0);
    let (a, b, c) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0), t.solid(8.0, 12.0));
    t.run("transition.apply", json!({"layer": a, "edge": "end", "duration": 1}));
    let made = t.run("layer.precompose", json!({"layers": [a, c], "name": "Nest"}));
    let inner = t.s.project.comp(ItemId(made["comp"].as_u64().unwrap())).unwrap();
    assert_eq!(inner.layer(LayerId(a)).unwrap().out_point, Tick::from_seconds_f64(4.0));
    assert_eq!(t.info(b)["transitions"]["start"]["partner"], Value::Null);
}

#[test]
fn a_new_transition_does_not_take_a_clip_away_from_its_locked_partner() {
    let mut t = Scene::new(25.0);
    let (a, b, c) = (t.solid(0.0, 4.0), t.solid(4.0, 8.0), t.solid(4.0, 8.0));
    t.run("transition.apply", json!({"layer": a, "edge": "end"}));
    assert_eq!(t.info(a)["transitions"]["end"]["partner"], json!(b));
    t.run("layer.setSwitch", json!({"layers": [b], "switch": "locked", "value": true}));
    assert_eq!(t.info(a)["transitions"]["end"]["partnerLocked"], true);
    t.run("transition.apply", json!({"layer": c, "edge": "start", "kind": "zoom"}));
    assert_eq!(t.info(c)["transitions"]["start"]["partner"], Value::Null);
    assert_eq!(t.info(a)["transitions"]["end"]["partner"], json!(b));
}
