use serde_json::{Value, json};

use crate::Session;

fn comp(rate: f64, seconds: f64) -> Session {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"duration": seconds, "frameRate": rate})).unwrap();
    s
}

fn clip(s: &mut Session, name: &str, start: f64, end: f64) -> u64 {
    let id = s.execute_checked("layer.newText", json!({"text": name})).unwrap()["layer"].as_u64().unwrap();
    s.execute_checked("layer.timing", json!({"layers": [id], "in": start, "out": end})).unwrap();
    id
}

fn put(s: &mut Session, tracks: &[&[u64]]) {
    let tracks: Vec<Value> =
        tracks.iter().enumerate().map(|(i, layers)| json!({"id": format!("t{i}"), "name": format!("T{i}"), "kind": "video", "layers": layers})).collect();
    s.execute_checked("comp.setTimelineTracks", json!({"tracks": tracks})).unwrap();
}

fn span(s: &mut Session, id: u64) -> (f64, f64) {
    let info = s.execute_checked("comp.info", json!({})).unwrap();
    let layer = info["layers"].as_array().unwrap().iter().find(|layer| layer["id"] == id).unwrap_or_else(|| panic!("no layer {id}")).clone();
    (layer["in"].as_f64().unwrap(), layer["out"].as_f64().unwrap())
}

fn near(actual: (f64, f64), expected: (f64, f64)) {
    assert!((actual.0 - expected.0).abs() < 1e-6 && (actual.1 - expected.1).abs() < 1e-6, "{actual:?} instead of {expected:?}");
}

fn frame(rate: f64, frames: i64) -> f64 {
    frames as f64 / rate
}

#[test]
fn ripple_delete_moves_every_track_and_the_markers() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 4.0);
    let b = clip(&mut s, "B", 4.0, 6.0);
    let c = clip(&mut s, "C", 6.0, 9.0);
    let title = clip(&mut s, "Title", 7.0, 8.0);
    let music = clip(&mut s, "Music", 0.0, 20.0);
    put(&mut s, &[&[title], &[a, b, c], &[music]]);
    s.execute_checked("comp.addMarker", json!({"time": 7.0, "comment": "Chapter"})).unwrap();
    let before = s.project.clone();

    let result = s.execute_checked("clip.rippleDelete", json!({"layers": [b]})).unwrap();
    assert_eq!(result["tracks"], "all");
    near(span(&mut s, a), (0.0, 4.0));
    near(span(&mut s, c), (4.0, 7.0));
    near(span(&mut s, title), (5.0, 6.0));
    near(span(&mut s, music), (0.0, 20.0));
    assert_eq!(s.execute_checked("markers.list", json!({})).unwrap()[0]["time"], json!(5.0));
    assert!(s.undo());
    assert!(s.project.same_content(&before));
    assert!(s.redo());
    near(span(&mut s, c), (4.0, 7.0));
}

#[test]
fn ripple_delete_stays_on_its_track_when_another_track_blocks() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 4.0);
    let b = clip(&mut s, "B", 4.0, 6.0);
    let over = clip(&mut s, "Over", 3.0, 6.0);
    let next = clip(&mut s, "Next", 6.0, 8.0);
    put(&mut s, &[&[over, next], &[a, b]]);
    s.execute_checked("clip.rippleDelete", json!({"layers": [a]})).unwrap();
    near(span(&mut s, b), (0.0, 2.0));
    near(span(&mut s, over), (3.0, 6.0));
    near(span(&mut s, next), (6.0, 8.0));
}

#[test]
fn ripple_never_moves_locked_clips_or_overlaps_them() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 4.0);
    let b = clip(&mut s, "B", 5.0, 6.0);
    let locked = clip(&mut s, "Locked", 7.0, 8.0);
    let last = clip(&mut s, "Last", 9.0, 10.0);
    put(&mut s, &[&[a, b, locked, last]]);
    s.execute_checked("layer.setSwitch", json!({"layers": [locked], "switch": "lock", "value": true})).unwrap();
    s.execute_checked("clip.rippleDelete", json!({"layers": [a]})).unwrap();
    near(span(&mut s, locked), (7.0, 8.0));
    near(span(&mut s, last), (8.0, 9.0));
    near(span(&mut s, b), (4.0, 5.0));
    assert!(s.execute_checked("clip.rippleDelete", json!({"layers": [locked]})).is_err());
}

#[test]
fn close_gaps_packs_a_track_and_reports_when_there_is_nothing_to_close() {
    let mut s = comp(25.0, 20.0);
    let a = clip(&mut s, "A", 1.0, 3.0);
    let b = clip(&mut s, "B", 5.0, 6.0);
    let c = clip(&mut s, "C", 8.0, 9.0);
    let background = clip(&mut s, "Background", 0.0, 20.0);
    put(&mut s, &[&[a, b, c], &[background]]);
    assert!(s.execute_checked("clip.closeGaps", json!({})).is_err());
    let result = s.execute_checked("clip.closeGaps", json!({"track": "t0"})).unwrap();
    assert_eq!(result["gaps"], 3);
    near(span(&mut s, a), (0.0, 2.0));
    near(span(&mut s, b), (2.0, 3.0));
    near(span(&mut s, c), (3.0, 4.0));
    assert!(s.execute_checked("clip.closeGaps", json!({"layers": [b]})).is_err());
    assert!(s.execute_checked("clip.closeGaps", json!({"track": "missing"})).is_err());
}

#[test]
fn close_gaps_without_a_track_removes_only_empty_time() {
    let mut s = comp(25.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 3.0);
    let b = clip(&mut s, "B", 2.0, 5.0);
    let c = clip(&mut s, "C", 7.0, 9.0);
    s.execute_checked("clip.closeGaps", json!({})).unwrap();
    near(span(&mut s, a), (0.0, 3.0));
    near(span(&mut s, b), (2.0, 5.0));
    near(span(&mut s, c), (5.0, 7.0));
}

#[test]
fn trimming_to_the_playhead_closes_the_gap_at_every_rate() {
    for rate in [24_000.0 / 1001.0, 30_000.0 / 1001.0, 60_000.0 / 1001.0, 30.0] {
        let mut s = comp(rate, 20.0);
        let a = clip(&mut s, "A", 0.0, frame(rate, 100));
        let b = clip(&mut s, "B", frame(rate, 100), frame(rate, 160));
        put(&mut s, &[&[a, b]]);
        s.execute_checked("layer.select", json!({"layers": []})).unwrap();
        s.execute_checked("time.set", json!({"frame": 40})).unwrap();
        s.execute_checked("clip.trimStart", json!({})).unwrap();
        near(span(&mut s, a), (0.0, frame(rate, 60)));
        near(span(&mut s, b), (frame(rate, 60), frame(rate, 120)));
        assert_eq!(s.time().seconds(), 0.0);
        s.execute_checked("time.set", json!({"frame": 80})).unwrap();
        s.execute_checked("clip.trimEnd", json!({})).unwrap();
        near(span(&mut s, b), (frame(rate, 60), frame(rate, 80)));
        assert!(s.undo());
        near(span(&mut s, b), (frame(rate, 60), frame(rate, 120)));
    }
}

#[test]
fn trimming_without_ripple_leaves_the_gap_and_needs_a_clip() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 4.0);
    let b = clip(&mut s, "B", 4.0, 6.0);
    put(&mut s, &[&[a, b]]);
    s.execute_checked("clip.trimEnd", json!({"layers": [a], "time": 3.0, "ripple": false})).unwrap();
    near(span(&mut s, a), (0.0, 3.0));
    near(span(&mut s, b), (4.0, 6.0));
    assert!(s.execute_checked("clip.trimEnd", json!({"time": 3.5})).is_err());
    assert!(s.execute_checked("clip.trimStart", json!({"layers": [a], "time": 5.0})).is_err());
}

#[test]
fn splitting_all_tracks_keeps_tracks_groups_and_parents() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 4.0);
    let b = clip(&mut s, "B", 0.0, 6.0);
    let locked = clip(&mut s, "Locked", 0.0, 6.0);
    put(&mut s, &[&[a], &[b], &[locked]]);
    s.execute_checked("layer.setParent", json!({"layers": [a], "parent": b})).unwrap();
    s.execute_checked("clip.group", json!({"layers": [a, b]})).unwrap();
    s.execute_checked("layer.setSwitch", json!({"layers": [locked], "switch": "lock", "value": true})).unwrap();
    let ids = s.execute_checked("clip.splitAll", json!({"time": 2.0})).unwrap()["layers"]
        .as_array()
        .unwrap()
        .iter()
        .map(|id| id.as_u64().unwrap())
        .collect::<Vec<_>>();
    assert_eq!(ids.len(), 2);
    let info = s.execute_checked("comp.info", json!({})).unwrap();
    assert_eq!(info["timelineTracks"][0]["layers"].as_array().unwrap().len(), 2);
    assert_eq!(info["timelineTracks"][2]["layers"], json!([locked]));
    assert_eq!(info["clipGroups"].as_array().unwrap().len(), 2);
    let copy = info["layers"].as_array().unwrap().iter().find(|layer| layer["name"] == "A" && layer["id"] != a).unwrap().clone();
    assert!(ids.contains(&copy["parent"].as_u64().unwrap()));
    near(span(&mut s, locked), (0.0, 6.0));
    assert!(s.execute_checked("clip.splitAll", json!({"time": 19.0})).is_err());
}

#[test]
fn groups_select_move_and_survive_saving() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 2.0);
    let b = clip(&mut s, "B", 1.0, 3.0);
    let c = clip(&mut s, "C", 5.0, 6.0);
    put(&mut s, &[&[a], &[b, c]]);
    assert!(s.execute_checked("clip.group", json!({"layers": [a]})).is_err());
    s.execute_checked("clip.group", json!({"layers": [a, b]})).unwrap();
    let cid = s.active_comp_id().unwrap();
    let text = serde_json::to_string(s.project.comp(cid).unwrap()).unwrap();
    let restored: l8engine_project::Comp = serde_json::from_str(&text).unwrap();
    assert_eq!(restored.clip_groups.len(), 1);
    assert_eq!(s.execute_checked("layer.select", json!({"layers": [a]})).unwrap().as_array().unwrap().len(), 2);
    assert_eq!(s.execute_checked("layer.select", json!({"layers": [a], "single": true})).unwrap(), json!([a]));
    s.execute_checked("layer.timing", json!({"layers": [a], "delta": 1.0})).unwrap();
    near(span(&mut s, b), (2.0, 4.0));
    let tracks = json!([{"id": "t0", "name": "T0", "kind": "video", "layers": [a]}, {"id": "t1", "name": "T1", "kind": "video", "layers": [b, c]}]);
    s.execute_checked("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": a, "time": 2.0}})).unwrap();
    near(span(&mut s, a), (2.0, 4.0));
    near(span(&mut s, b), (3.0, 5.0));
    near(span(&mut s, c), (5.0, 6.0));
    s.execute_checked("clip.ungroup", json!({"layers": [b]})).unwrap();
    assert!(s.execute_checked("clip.ungroup", json!({"layers": [b]})).is_err());
    assert_eq!(s.execute_checked("layer.select", json!({"layers": [a]})).unwrap(), json!([a]));
}

#[test]
fn select_from_the_playhead_skips_locked_clips_and_other_tracks() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 2.0);
    let b = clip(&mut s, "B", 2.0, 4.0);
    let c = clip(&mut s, "C", 3.0, 6.0);
    put(&mut s, &[&[a, b], &[c]]);
    assert_eq!(s.execute_checked("clip.selectFrom", json!({"time": 2.0, "track": "t0"})).unwrap()["layers"], json!([b]));
    assert_eq!(s.execute_checked("clip.selectFrom", json!({"time": 2.0, "direction": "before"})).unwrap()["layers"], json!([a]));
    s.execute_checked("layer.setSwitch", json!({"layers": [c], "switch": "lock", "value": true})).unwrap();
    assert_eq!(s.execute_checked("clip.selectFrom", json!({"time": 2.0})).unwrap()["layers"], json!([b]));
    assert!(s.execute_checked("clip.selectFrom", json!({"direction": "sideways"})).is_err());
}

fn value(s: &mut Session, layer: u64, path: &str) -> Value {
    s.execute_checked("prop.get", json!({"layer": layer, "path": path})).unwrap()
}

#[test]
fn attributes_follow_the_clip_start_and_leave_the_text_alone() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 4.0);
    let b = clip(&mut s, "B", 5.0, 9.0);
    s.execute_checked("prop.addKey", json!({"layer": a, "path": "transform/opacity", "time": 0.0, "value": 0})).unwrap();
    s.execute_checked("prop.addKey", json!({"layer": a, "path": "transform/opacity", "time": 1.0, "value": 80})).unwrap();
    s.execute_checked("prop.set", json!({"layer": a, "path": "transform/rotation", "value": 30})).unwrap();
    s.execute_checked("effect.apply", json!({"layers": [a], "effect": "ec.color.lumetri"})).unwrap();
    assert!(s.execute_checked("clip.pasteAttributes", json!({"layers": [b]})).is_err());
    s.execute_checked("layer.select", json!({"layers": [a]})).unwrap();
    s.execute_checked("edit.copy", json!({"layers": [a]})).unwrap();
    s.execute_checked("clip.pasteAttributes", json!({"layers": [b], "attributes": ["opacity"]})).unwrap();
    assert_eq!(value(&mut s, b, "transform/rotation")["value"], json!(0.0));
    s.execute_checked("clip.pasteAttributes", json!({"layers": [b]})).unwrap();
    assert_eq!(value(&mut s, b, "transform/rotation")["value"], json!(30.0));
    let cid = s.active_comp_id().unwrap();
    let layer = s.project.comp(cid).unwrap().layers.iter().find(|layer| layer.id.0 == b).unwrap().clone();
    let keys: Vec<f64> = layer.transform().unwrap().get("opacity").unwrap().keys.iter().map(|key| layer.comp_time(key.time).seconds()).collect();
    assert_eq!(keys, vec![5.0, 6.0]);
    assert_eq!(layer.effects().unwrap().groups().count(), 1);
    assert_eq!(layer.name, "B");
    assert!(s.execute_checked("clip.pasteAttributes", json!({"layers": [b], "attributes": ["color"]})).is_err());
}

fn nested(s: &mut Session, start: f64, end: f64) -> u64 {
    let id = clip(s, "Source", 0.0, 10.0);
    let result = s.execute_checked("layer.precompose", json!({"layers": [id], "name": "Nested"})).unwrap();
    let layer = result["layer"].as_u64().unwrap();
    s.execute_checked("layer.timing", json!({"layers": [layer], "in": start, "out": end})).unwrap();
    layer
}

#[test]
fn speed_ramps_keep_the_source_range_and_ripple() {
    let mut s = comp(30.0, 20.0);
    let ramped = nested(&mut s, 2.0, 6.0);
    let after = clip(&mut s, "After", 6.0, 8.0);
    put(&mut s, &[&[ramped, after]]);
    s.execute_checked("clip.speedRamp", json!({"layers": [ramped], "points": [{"at": 0, "speed": 200}, {"at": 1, "speed": 200}]})).unwrap();
    near(span(&mut s, ramped), (2.0, 4.0));
    near(span(&mut s, after), (4.0, 6.0));
    let cid = s.active_comp_id().unwrap();
    let at = |s: &Session, seconds: f64| {
        let comp = s.project.comp(cid).unwrap();
        let layer = comp.layers.iter().find(|layer| layer.id.0 == ramped).unwrap();
        l8engine_render::EvalCtx::new(&s.project, cid, comp, l8engine_time::Tick::from_seconds_f64(seconds)).source_time(layer).seconds()
    };
    assert!((at(&s, 2.0) - 2.0).abs() < 1e-3 && (at(&s, 3.0) - 4.0).abs() < 1e-3 && (at(&s, 4.0) - 6.0).abs() < 1e-3);

    s.execute_checked("clip.speedRamp", json!({"layers": [ramped], "points": [{"at": 0, "speed": 100}, {"at": 1, "speed": 300}]})).unwrap();
    near(span(&mut s, ramped), (2.0, 4.0));
    assert!((at(&s, 3.0) - 3.5).abs() < 1e-3, "{}", at(&s, 3.0));

    s.execute_checked("clip.speedRamp", json!({"layers": [ramped], "points": [{"at": 0.5, "speed": 50}]})).unwrap();
    near(span(&mut s, ramped), (2.0, 10.0));
    near(span(&mut s, after), (10.0, 12.0));
    assert!(s.undo() && s.undo() && s.undo());
    near(span(&mut s, ramped), (2.0, 6.0));
    for bad in [json!({"preset": "warp"}), json!({"points": [{"at": 2, "speed": 100}]}), json!({"points": [{"at": 0, "speed": 0}]}), json!({"points": []})] {
        let mut params = bad;
        params["layers"] = json!([ramped]);
        assert!(s.execute_checked("clip.speedRamp", params).is_err());
    }
    assert!(s.execute_checked("clip.speedRamp", json!({"layers": [after]})).is_err());
}

#[test]
fn every_speed_preset_covers_the_whole_clip() {
    for preset in ["slowMiddle", "fastMiddle", "fastStart", "fastEnd", "accelerate", "decelerate", "pulse"] {
        let mut s = comp(24_000.0 / 1001.0, 60.0);
        let id = nested(&mut s, 0.0, 8.0);
        s.execute_checked("clip.speedRamp", json!({"layers": [id], "preset": preset})).unwrap();
        let cid = s.active_comp_id().unwrap();
        let layer = s.project.comp(cid).unwrap().layers.iter().find(|layer| layer.id.0 == id).unwrap().clone();
        let values: Vec<f64> = layer.props.get("timeRemap").unwrap().keys.iter().map(|key| key.value.as_f64()).collect();
        assert!(values.windows(2).all(|pair| pair[1] > pair[0]), "{preset}: {values:?}");
        assert!((values[values.len() - 1] - values[0] - 8.0).abs() < 0.05, "{preset}: {values:?}");
    }
}

#[test]
fn hundreds_of_cuts_in_a_large_project_stay_fast() {
    let mut s = comp(25.0, 3600.0);
    let long = clip(&mut s, "Long", 0.0, 3600.0);
    for index in 0..100 {
        clip(&mut s, "Title", f64::from(index) * 30.0, f64::from(index) * 30.0 + 2.0);
    }
    put(&mut s, &[&[long]]);
    let cid = s.active_comp_id().unwrap();
    let mut comp = s.project.comp(cid).unwrap().clone();
    let mut next = s.project.next_id;
    let second = l8engine_time::Tick::from_seconds_f64;
    let ranges: Vec<_> = (0..800).map(|index| (second(f64::from(index) * 4.0 + 1.0), second(f64::from(index) * 4.0 + 2.0))).collect();
    let started = std::time::Instant::now();
    super::cut_ranges(&mut comp, &mut next, l8engine_project::LayerId(long), &ranges, &mut Default::default());
    assert!(started.elapsed().as_secs() < 10, "{:?}", started.elapsed());
    assert_eq!(comp.timeline_tracks[0].layers.len(), 801);
    let mut spans: Vec<_> = comp.timeline_tracks[0].layers.iter().filter_map(|id| comp.layer(*id)).map(|layer| (layer.in_point, layer.out_point)).collect();
    spans.sort_unstable();
    assert!(spans.windows(2).all(|pair| pair[0].1 == pair[1].0));
    assert_eq!(spans.last().unwrap().1, second(2800.0));
}

fn faster(layers: &[u64]) -> Value {
    json!({"layers": layers, "points": [{"at": 0, "speed": 200}, {"at": 1, "speed": 200}]})
}

fn slower(layers: &[u64]) -> Value {
    json!({"layers": layers, "points": [{"at": 0, "speed": 50}, {"at": 1, "speed": 50}]})
}

#[test]
fn clips_that_run_together_shift_the_rest_only_once() {
    let mut s = comp(30.0, 40.0);
    let picture = nested(&mut s, 0.0, 4.0);
    let sound = nested(&mut s, 0.0, 4.0);
    let after = clip(&mut s, "After", 4.0, 6.0);
    put(&mut s, &[&[picture, after], &[sound]]);
    s.execute_checked("clip.speedRamp", slower(&[picture, sound])).unwrap();
    near(span(&mut s, picture), (0.0, 8.0));
    near(span(&mut s, after), (8.0, 10.0));
    s.execute_checked("clip.speedRamp", faster(&[picture, sound])).unwrap();
    near(span(&mut s, after), (2.0, 4.0));
}

#[test]
fn ramps_one_after_the_other_move_up_together() {
    let mut s = comp(30.0, 40.0);
    let first = nested(&mut s, 0.0, 4.0);
    let second = nested(&mut s, 4.0, 8.0);
    let after = clip(&mut s, "After", 8.0, 9.0);
    put(&mut s, &[&[first, second, after]]);
    let result = s.execute_checked("clip.speedRamp", faster(&[first, second])).unwrap();
    near(span(&mut s, second), (2.0, 4.0));
    near(span(&mut s, after), (4.0, 5.0));
    assert_eq!(result["layers"][1]["in"], json!(2.0));
}

#[test]
fn a_ramp_never_runs_into_a_clip_that_stays() {
    let mut s = comp(30.0, 40.0);
    let ramped = nested(&mut s, 0.0, 4.0);
    let after = clip(&mut s, "After", 4.0, 6.0);
    put(&mut s, &[&[ramped, after]]);
    let before = s.project.clone();
    let mut alone = slower(&[ramped]);
    alone["ripple"] = json!(false);
    assert!(s.execute_checked("clip.speedRamp", alone).is_err());
    s.execute_checked("layer.setSwitch", json!({"layers": [after], "switch": "lock", "value": true})).unwrap();
    assert!(s.execute_checked("clip.speedRamp", slower(&[ramped])).is_err());
    s.execute_checked("layer.setSwitch", json!({"layers": [after], "switch": "lock", "value": false})).unwrap();
    assert!(s.project.same_content(&before));
}

#[test]
fn a_locked_member_of_a_group_stays_where_it_is() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 0.0, 2.0);
    let b = clip(&mut s, "B", 2.0, 4.0);
    s.execute_checked("clip.group", json!({"layers": [a, b]})).unwrap();
    s.execute_checked("layer.setSwitch", json!({"layers": [b], "switch": "lock", "value": true})).unwrap();
    s.execute_checked("layer.timing", json!({"layers": [a, b], "delta": 3})).unwrap();
    near(span(&mut s, a), (3.0, 5.0));
    near(span(&mut s, b), (2.0, 4.0));
}

#[test]
fn dragging_a_group_stops_at_the_start_and_the_end() {
    let mut s = comp(30.0, 20.0);
    let early = clip(&mut s, "Early", 1.0, 3.0);
    let late = clip(&mut s, "Late", 3.0, 5.0);
    put(&mut s, &[&[early], &[late]]);
    s.execute_checked("clip.group", json!({"layers": [early, late]})).unwrap();
    let tracks = json!([{"id": "t0", "name": "T0", "kind": "video", "layers": [early]}, {"id": "t1", "name": "T1", "kind": "video", "layers": [late]}]);
    s.execute_checked("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": late, "time": 0}})).unwrap();
    near(span(&mut s, early), (0.0, 2.0));
    near(span(&mut s, late), (2.0, 4.0));
    s.execute_checked("comp.setTimelineTracks", json!({"tracks": tracks, "clip": {"layer": early, "time": 17}})).unwrap();
    near(span(&mut s, early), (16.0, 18.0));
    near(span(&mut s, late), (18.0, 20.0));
}

#[test]
fn tracks_that_were_never_saved_can_be_named() {
    let mut s = comp(30.0, 20.0);
    let a = clip(&mut s, "A", 2.0, 4.0);
    let track = format!("layer-{a}");
    assert_eq!(s.execute_checked("clip.selectFrom", json!({"track": track, "time": 0})).unwrap()["layers"], json!([a]));
    s.execute_checked("clip.closeGaps", json!({"track": track})).unwrap();
    near(span(&mut s, a), (0.0, 2.0));
    assert!(s.execute_checked("clip.closeGaps", json!({"track": "layer-999"})).is_err());
}

#[test]
fn trimming_stays_on_the_selected_track() {
    let mut s = comp(30.0, 20.0);
    let title = clip(&mut s, "Title", 0.0, 10.0);
    let first = clip(&mut s, "First", 0.0, 4.0);
    let second = clip(&mut s, "Second", 4.0, 8.0);
    put(&mut s, &[&[title], &[first, second]]);
    s.execute_checked("layer.select", json!({"layers": [first]})).unwrap();
    assert_eq!(s.execute_checked("clip.trimEnd", json!({"time": 6})).unwrap()["layers"], json!([second]));
    near(span(&mut s, title), (0.0, 10.0));
    assert!(s.execute_checked("clip.trimEnd", json!({"time": 9})).is_err());
    s.execute_checked("layer.select", json!({"layers": []})).unwrap();
    assert_eq!(s.execute_checked("clip.trimEnd", json!({"time": 9})).unwrap()["layers"], json!([title]));
}

#[test]
fn cutting_keeps_attached_clips_and_fades_at_the_outer_edges() {
    let mut s = comp(25.0, 20.0);
    let voice = clip(&mut s, "Voice", 0.0, 10.0);
    let title = clip(&mut s, "Title", 6.0, 8.0);
    s.execute_checked("layer.setParent", json!({"layers": [title], "parent": voice})).unwrap();
    let cid = s.active_comp_id().unwrap();
    let mut comp = s.project.comp(cid).unwrap().clone();
    let id = l8engine_project::LayerId(voice);
    let layer = comp.layers.find_mut(|layer| layer.id == id).unwrap();
    layer.audio_fades = l8engine_project::AudioFades { fade_in_ms: 500, fade_out_ms: 500, ..Default::default() };
    let second = l8engine_time::Tick::from_seconds_f64;
    let mut next = s.project.next_id;
    super::cut_ranges(&mut comp, &mut next, id, &[(second(0.0), second(1.0)), (second(4.0), second(5.0))], &mut Default::default());
    let mut pieces: Vec<_> = comp.layers.iter().filter(|layer| layer.name == "Voice").collect();
    pieces.sort_by_key(|layer| layer.in_point);
    assert_eq!(pieces.len(), 2);
    assert_eq!((pieces[0].audio_fades.fade_out_ms, pieces[1].audio_fades.fade_in_ms, pieces[1].audio_fades.fade_out_ms), (0, 0, 500));
    let parent = comp.layer(l8engine_project::LayerId(title)).unwrap().parent.unwrap();
    assert!(comp.layer(parent).is_some_and(|layer| layer.name == "Voice"));
}

#[test]
fn trimming_cuts_picture_and_sound_on_all_selected_tracks() {
    let mut s = comp(30.0, 20.0);
    let ids: Vec<u64> =
        [("V1", 0.0, 4.0), ("V2", 4.0, 8.0), ("A1", 0.0, 4.0), ("A2", 4.0, 8.0)].into_iter().map(|(name, start, end)| clip(&mut s, name, start, end)).collect();
    put(&mut s, &[&ids[..2], &ids[2..]]);
    s.execute_checked("layer.select", json!({"layers": [ids[0], ids[2]]})).unwrap();
    s.execute_checked("clip.trimEnd", json!({"time": 6})).unwrap();
    near(span(&mut s, ids[1]), (4.0, 6.0));
    near(span(&mut s, ids[3]), (4.0, 6.0));
}

#[test]
fn ramps_on_staggered_clips_are_refused_instead_of_leaving_gaps() {
    let mut s = comp(30.0, 40.0);
    let ids: Vec<u64> = [(0.0, 10.0), (10.0, 20.0), (0.0, 12.0), (12.0, 20.0)].into_iter().map(|(start, end)| nested(&mut s, start, end)).collect();
    put(&mut s, &[&ids[..2], &ids[2..]]);
    let before = s.project.clone();
    let refused = s.execute_checked("clip.speedRamp", faster(&ids)).unwrap_err().to_string();
    assert!(refused.contains("overlap each other"), "{refused}");
    assert!(s.project.same_content(&before));
}

#[test]
fn arranging_keeps_the_clips_of_a_track_together() {
    let mut s = comp(30.0, 20.0);
    let video = clip(&mut s, "Video", 0.0, 9.0);
    let logo = clip(&mut s, "Logo", 0.0, 9.0);
    let (one, two) = (clip(&mut s, "One", 1.0, 3.0), clip(&mut s, "Two", 3.0, 5.0));
    let layers = |s: &mut Session| -> Vec<(String, Value)> {
        let info = s.execute_checked("comp.info", json!({})).unwrap();
        info["timelineTracks"].as_array().unwrap().iter().map(|track| (track["name"].as_str().unwrap().to_string(), track["layers"].clone())).collect()
    };
    put(&mut s, &[&[video], &[logo], &[one, two]]);
    s.execute_checked("layer.arrange", json!({"layers": [one, two], "to": "front"})).unwrap();
    assert_eq!(layers(&mut s), [("T2".to_string(), json!([one, two])), ("T0".into(), json!([video])), ("T1".into(), json!([logo]))]);
    s.execute_checked("layer.arrange", json!({"layers": [two], "to": "back"})).unwrap();
    assert_eq!(layers(&mut s)[0], ("T2".to_string(), json!([one])));
    assert_eq!(layers(&mut s)[3], ("Two".to_string(), json!([two])));
    let info = s.execute_checked("comp.info", json!({})).unwrap();
    s.execute_checked("comp.setTimelineTracks", json!({"tracks": info["timelineTracks"]})).unwrap();
    let after = s.execute_checked("comp.info", json!({})).unwrap();
    assert_eq!(after["layers"], info["layers"]);
}

#[test]
fn a_filled_composition_ends_with_its_last_picture_after_closing_gaps() {
    let cuts: [(&str, fn(u64, u64) -> Value, f64); 4] = [
        ("clip.rippleDelete", |first, _| json!({"layers": [first]}), 6.0),
        ("clip.rippleDelete", |_, last| json!({"layers": [last]}), 4.0),
        ("clip.trimStart", |first, _| json!({"layers": [first], "time": 1.0}), 9.0),
        ("clip.trimEnd", |_, last| json!({"layers": [last], "time": 7.0}), 7.0),
    ];
    for longer in [0.0, 5.0] {
        for (command, params, expected) in cuts {
            let mut s = comp(30.0, 60.0);
            let (first, last) = (clip(&mut s, "A", 0.0, 4.0), clip(&mut s, "B", 4.0, 10.0));
            s.execute_checked("comp.settings", json!({"duration": 10.0 + longer})).unwrap();
            s.execute_checked("time.set", json!({"time": 9.5})).unwrap();
            let before = s.project.clone();
            s.execute_checked(command, params(first, last)).unwrap();
            let now = s.active_comp().unwrap();
            let expected = if longer > 0.0 { 15.0 } else { expected };
            assert_eq!((now.duration.seconds(), now.work_area.1.seconds()), (expected, expected), "{command}");
            assert!(s.time() < s.active_comp().unwrap().duration, "{command}: the playhead stays inside");
            assert!(s.undo());
            assert!(s.project.same_content(&before), "{command}: one undo");
        }
    }
}

#[test]
fn closing_gaps_shortens_a_filled_composition_and_keeps_an_empty_one() {
    let mut s = comp(30.0, 12.0);
    let (first, last) = (clip(&mut s, "A", 0.0, 4.0), clip(&mut s, "B", 8.0, 12.0));
    put(&mut s, &[&[first, last]]);
    s.execute_checked("clip.closeGaps", json!({"layers": [first, last]})).unwrap();
    assert_eq!(s.active_comp().unwrap().duration.seconds(), 8.0);
    s.execute_checked("clip.rippleDelete", json!({"layers": [first, last]})).unwrap();
    assert_eq!(s.active_comp().unwrap().duration.seconds(), 8.0);
}

#[test]
fn a_logo_over_everything_holds_the_length_only_without_video_clips() {
    let mut s = comp(30.0, 10.0);
    let mut video = |start: f64, end: f64| {
        let seconds = l8engine_time::Tick::from_seconds_f64;
        let footage = l8engine_project::Footage {
            kind: l8engine_project::FootageKind::Video,
            width: 64,
            height: 64,
            duration: seconds(end - start),
            has_video: true,
            ..Default::default()
        };
        let item = std::sync::Arc::make_mut(&mut s.project).add_item("V", l8engine_color::Label::Aqua, None, l8engine_project::ItemKind::Footage(footage));
        s.execute_checked("layer.addItem", json!({"item": item.0, "time": start})).unwrap();
        s.state.selected_layers[0].0
    };
    let (first, _) = (video(0.0, 4.0), video(4.0, 10.0));
    clip(&mut s, "Logo", 0.0, 10.0);
    s.execute_checked("clip.rippleDelete", json!({"layers": [first]})).unwrap();
    assert_eq!(s.active_comp().unwrap().duration.seconds(), 6.0);

    let mut s = comp(30.0, 10.0);
    let photo = clip(&mut s, "Photo", 0.0, 10.0);
    let (_, late) = (clip(&mut s, "One", 1.0, 3.0), clip(&mut s, "Two", 8.0, 10.0));
    s.execute_checked("clip.rippleDelete", json!({"layers": [late]})).unwrap();
    assert_eq!(s.active_comp().unwrap().duration.seconds(), 10.0);
    s.execute_checked("clip.trimEnd", json!({"layers": [photo], "time": 7.0})).unwrap();
    assert_eq!(s.active_comp().unwrap().duration.seconds(), 7.0);
}

#[test]
fn an_overrunning_clip_counts_as_filled() {
    let mut s = comp(30.0, 10.0);
    let (first, _) = (clip(&mut s, "A", 0.0, 8.0), clip(&mut s, "B", 8.0, 14.0));
    s.execute_checked("clip.rippleDelete", json!({"layers": [first]})).unwrap();
    assert_eq!(s.active_comp().unwrap().duration.seconds(), 6.0);
}

#[test]
fn pulling_the_last_clip_beyond_the_end_makes_the_composition_longer() {
    let ways: [(&str, fn(u64, u64) -> Value); 2] = [
        ("layer.timing", |_, last| json!({"layers": [last], "out": 12.0, "extend": true})),
        (
            "comp.setTimelineTracks",
            |first, last| json!({"tracks": [{"id": "t0", "name": "T0", "kind": "video", "layers": [first, last]}], "clip": {"layer": last, "out": 12.0, "extend": true}}),
        ),
    ];
    for (command, params) in ways {
        let mut s = comp(30.0, 10.0);
        let ground = clip(&mut s, "Ground", 0.0, 10.0);
        let (first, last) = (clip(&mut s, "A", 0.0, 6.0), clip(&mut s, "B", 6.0, 10.0));
        put(&mut s, &[&[first, last], &[ground]]);
        let before = s.project.clone();
        s.execute_checked(command, params(first, last)).unwrap();
        near(span(&mut s, last), (6.0, 12.0));
        let now = s.active_comp().unwrap();
        assert_eq!((now.duration.seconds(), now.work_area.1.seconds()), (12.0, 12.0), "{command}");
        if command == "layer.timing" {
            near(span(&mut s, ground), (0.0, 12.0));
        }
        assert!(s.undo());
        assert!(s.project.same_content(&before), "{command}: one undo");
    }
}

#[test]
fn a_clip_tells_how_far_its_source_reaches() {
    let mut s = comp(30.0, 10.0);
    let text = clip(&mut s, "Text", 0.0, 10.0);
    let inner = nested(&mut s, 2.0, 4.0);
    s.execute_checked("layer.timing", json!({"layers": [inner], "out": 3.0})).unwrap();
    let info = s.execute_checked("comp.info", json!({})).unwrap();
    let end = |id: u64| info["layers"].as_array().unwrap().iter().find(|layer| layer["id"] == id).unwrap()["sourceEnd"].clone();
    assert_eq!(end(text), Value::Null);
    assert!(end(inner).as_f64().unwrap() >= 4.0);
}

#[test]
fn a_clip_that_runs_over_can_be_shortened_step_by_step_on_its_track() {
    let mut s = comp(30.0, 10.0);
    let long = clip(&mut s, "Long", 0.0, 14.0);
    let set = |out: f64| json!({"tracks": [{"id": "t0", "name": "T0", "kind": "video", "layers": [long]}], "clip": {"layer": long, "out": out}});
    s.execute_checked("comp.setTimelineTracks", set(12.0)).unwrap();
    near(span(&mut s, long), (0.0, 12.0));
    assert_eq!(s.active_comp().unwrap().duration.seconds(), 10.0);
    assert!(s.execute_checked("comp.setTimelineTracks", set(13.0)).is_err());
}

#[test]
fn pieces_of_a_clip_without_a_saved_track_stay_on_its_track() {
    for command in ["edit.splitLayer", "clip.splitAll"] {
        let mut s = comp(25.0, 20.0);
        let below = clip(&mut s, "Below", 18.0, 20.0);
        let a = clip(&mut s, "A", 0.0, 9.0);
        clip(&mut s, "Above", 19.0, 20.0);
        for time in [6.0, 3.0] {
            s.execute_checked("time.set", json!({"time": time})).unwrap();
            s.execute_checked(command, json!({"layers": [a]})).unwrap();
        }
        let tracks = s.execute_checked("comp.info", json!({})).unwrap()["timelineTracks"].clone();
        assert_eq!(tracks.as_array().unwrap().len(), 1, "{command}");
        assert_eq!(tracks[0]["id"], format!("layer-{a}"));
        let pieces: Vec<u64> = tracks[0]["layers"].as_array().unwrap().iter().map(|id| id.as_u64().unwrap()).collect();
        assert_eq!(pieces.len(), 3);
        s.execute_checked("comp.setTimelineTracks", json!({"tracks": tracks})).unwrap();
        let middle = *pieces.iter().find(|id| span(&mut s, **id).0 == 3.0).unwrap();
        let last = *pieces.iter().find(|id| span(&mut s, **id).0 == 6.0).unwrap();
        s.execute_checked("edit.clear", json!({"layers": [middle]})).unwrap();
        s.execute_checked("clip.closeGaps", json!({"track": format!("layer-{a}")})).unwrap();
        near(span(&mut s, a), (0.0, 3.0));
        near(span(&mut s, last), (3.0, 6.0));
        near(span(&mut s, below), (15.0, 17.0));
    }
}

#[test]
fn new_tracks_keep_the_order_of_the_layers() {
    let mut s = comp(25.0, 20.0);
    let low = clip(&mut s, "Low", 0.0, 4.0);
    let high = clip(&mut s, "High", 0.0, 4.0);
    s.execute_checked("time.set", json!({"time": 2.0})).unwrap();
    s.execute_checked("clip.splitAll", json!({})).unwrap();
    let tracks = saved_tracks(&mut s);
    let ids: Vec<&str> = tracks.as_array().unwrap().iter().map(|track| track["id"].as_str().unwrap()).collect();
    assert_eq!(ids, [format!("layer-{high}"), format!("layer-{low}")]);
    assert!(s.undo());
    assert_eq!(saved_tracks(&mut s), json!([]));
}

#[test]
fn a_clip_that_overlaps_its_neighbour_gets_its_own_track_again() {
    for (command, params) in
        [("layer.timing", json!({"out": 5.0})), ("layer.timing", json!({"delta": 1.0})), ("layer.timeStretch", json!({"percent": 200, "hold": "in"}))]
    {
        let mut s = comp(25.0, 20.0);
        let a = clip(&mut s, "A", 0.0, 9.0);
        s.execute_checked("time.set", json!({"time": 4.0})).unwrap();
        let right = s.execute_checked("edit.splitLayer", json!({"layers": [a]})).unwrap()[0].as_u64().unwrap();
        let mut params = params;
        params["layers"] = json!([a]);
        s.execute_checked(command, params).unwrap();
        assert!(span(&mut s, a).1 > 4.0, "{command}");
        let tracks = saved_tracks(&mut s);
        assert_eq!(tracks[0]["layers"], json!([right]), "{command}");
        s.execute_checked("comp.setTimelineTracks", json!({"tracks": tracks})).unwrap();
        s.execute_checked("layer.timing", json!({"layers": [right], "in": 6.0, "out": 9.0})).unwrap();
        assert_eq!(saved_tracks(&mut s)[0]["layers"], json!([right]));
    }
}

#[test]
fn freezing_and_sequencing_over_a_neighbour_leave_the_track_too() {
    for command in ["layer.freezeOnLastFrame", "layer.sequence"] {
        let mut s = comp(25.0, 20.0);
        let a = nested(&mut s, 0.0, 9.0);
        s.execute_checked("time.set", json!({"time": 4.0})).unwrap();
        let right = s.execute_checked("edit.splitLayer", json!({"layers": [a]})).unwrap()[0].as_u64().unwrap();
        let params = if command == "layer.sequence" { json!({"layers": [a, right], "overlap": true, "duration": 1.0}) } else { json!({"layers": [a]}) };
        s.execute_checked(command, params).unwrap();
        assert!(span(&mut s, a).1 > span(&mut s, right).0, "{command}");
        let tracks = saved_tracks(&mut s);
        assert_eq!(tracks[0]["layers"], json!([right]), "{command}");
        s.execute_checked("comp.setTimelineTracks", json!({"tracks": tracks})).unwrap();
    }
}

fn saved_tracks(s: &mut Session) -> Value {
    s.execute_checked("comp.info", json!({})).unwrap()["timelineTracks"].clone()
}
