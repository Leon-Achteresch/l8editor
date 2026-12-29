use super::*;
use crate::render::{FootageSource, Image, audio::mix_comp};
use l8engine_project::{Footage, FootageKind, ItemKind};
use l8engine_time::Tick;
use std::sync::Arc;

struct Samples;

impl FootageSource for Samples {
    fn frame(&self, _: ItemId, _: &Footage, _: Tick) -> Option<Arc<Image>> {
        None
    }

    fn audio(&self, _: ItemId, _: &Footage, _: Tick, frames: usize, _: u32) -> Option<Vec<f32>> {
        Some((0..frames).flat_map(|_| [0.5, -0.25]).collect())
    }
}

fn run(s: &mut Session, command: &str, params: Value) -> Value {
    s.execute_checked(command, params).unwrap()
}

fn fixture() -> (Session, Target, tempfile::TempDir) {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("synthetic.wav");
    std::fs::write(&path, b"synthetic audio provided by Samples").unwrap();
    let mut s = Session::new();
    s.footage = Arc::new(Samples);
    s.expr = Some(Arc::new(l8engine_expr::Expressions));
    s.expr_check = Some(l8engine_expr::check_syntax);
    let comp = run(&mut s, "comp.new", json!({"name":"Audio","duration":8,"frameRate":25}))["comp"].as_u64().unwrap();
    let audio = Footage {
        kind: FootageKind::Audio,
        has_audio: true,
        duration: Tick::from_seconds_f64(6.0),
        path: path.to_string_lossy().into_owned(),
        ..Default::default()
    };
    let item = Arc::make_mut(&mut s.project).add_item("Audio", l8engine_color::Label::SeaFoam, None, ItemKind::Footage(audio));
    let layer = run(&mut s, "layer.addItem", json!({"item":item.0,"time":1,"out":4}))["layer"].as_u64().unwrap();
    (s, Target { comp, layer }, dir)
}

fn state(s: &mut Session, t: Target) -> Value {
    run(s, "audio.fadeState", json!({"target":{"comp":t.comp,"layer":t.layer}}))
}

fn edit(state: &Value, a: u32, b: u32) -> Value {
    json!({"target":state["target"],"revision":state["revision"],"projectEpoch":state["projectEpoch"],
        "fades":{"fadeInMs":a,"fadeOutMs":b}})
}

fn samples(s: &Session, t: Target, from: f64, count: usize) -> Vec<f32> {
    mix_comp(&s.project, s.footage.as_ref(), s.expr.as_deref(), ItemId(t.comp), Tick::from_seconds_f64(from), count, 1000)
}

fn layer(s: &Session, t: Target) -> &Layer {
    s.project.comp(ItemId(t.comp)).unwrap().layer(LayerId(t.layer)).unwrap()
}

fn ratio(before: &[f32], after: &[f32], gain: f32) {
    assert_eq!(before.len(), after.len());
    for (&a, &b) in before.iter().zip(after) {
        assert!((a * gain - b).abs() < 1e-6, "{a} × {gain} != {b}");
    }
}

#[test]
fn mixes_on_top_of_existing_stereo_keys_and_expression_and_round_trips() {
    let (mut s, t, dir) = fixture();
    let path = "audio/levels";
    for (time, value) in [(1, [-6.0, -2.0]), (3, [-3.0, -8.0])] {
        run(&mut s, "prop.addKey", json!({"layer":t.layer,"path":path,"time":time,"timeBase":"comp","value":value}));
    }
    let without_expression = samples(&s, t, 2.0, 1);
    run(&mut s, "prop.setExpression", json!({"layer":t.layer,"path":path,"expression":"[value[0] - 6, value[1]]"}));
    let with_expression = samples(&s, t, 2.0, 1);
    assert!(with_expression[0] < without_expression[0]);
    let original = layer(&s, t).clone();
    let times = [1.0, 1.5, 2.0, 3.25, 4.0];
    let baseline = times.map(|time| samples(&s, t, time, 1));
    assert!(baseline[1][0] > 0.0 && baseline[1][1] < 0.0);
    let initial = state(&mut s, t);
    assert!(layer(&s, t).audio_fades.is_empty());
    assert!(!serde_json::to_value(&original).unwrap().as_object().unwrap().contains_key("audio_fades"));
    let history = s.history.undo.len();
    assert_eq!(run(&mut s, "audio.setFades", edit(&initial, 1000, 1500))["changed"], true);
    assert_eq!(s.history.undo.len(), history + 1);
    let mut expected = original.clone();
    expected.audio_fades = AudioFades { fade_in_ms: 1000, fade_out_ms: 1500, ..Default::default() };
    assert_eq!(layer(&s, t), &expected);
    assert!(layer(&s, t).same_pixels(&original));
    for ((time, expected_gain), before) in times.into_iter().zip([0.0, 0.5, 1.0, 0.5, 0.0]).zip(&baseline) {
        ratio(before, &samples(&s, t, time, 1), expected_gain);
    }
    let full = samples(&s, t, 1.0, 3000);
    let mut blocks = samples(&s, t, 1.0, 1113);
    blocks.extend(samples(&s, t, 2.113, 1887));
    ratio(&full, &blocks, 1.0);
    assert!(s.undo());
    assert_eq!(layer(&s, t), &original);
    assert!(s.redo());
    assert_eq!(layer(&s, t), &expected);
    let project = dir.path().join("fade.ecproj");
    run(&mut s, "file.saveAs", json!({"path":project}));
    run(&mut s, "file.open", json!({"path":project}));
    assert_eq!(layer(&s, t).audio_fades, expected.audio_fades);
    assert_eq!(layer(&s, t).props.prop(path), original.props.prop(path));
    ratio(&full, &samples(&s, t, 1.0, 3000), 1.0);
}

#[test]
fn scales_fades_to_one_frame_and_restores_requested_lengths_after_extension() {
    let (mut s, t, _dir) = fixture();
    let initial = state(&mut s, t);
    run(&mut s, "audio.setFades", edit(&initial, 1000, 1000));
    run(
        &mut s,
        "comp.setTimelineTracks",
        json!({"comp":t.comp,
        "tracks":[{"id":"audio","name":"Audio","kind":"audio","layers":[t.layer]}],
        "clip":{"layer":t.layer,"in":2,"out":2.04}}),
    );
    let short = state(&mut s, t);
    assert_eq!(short["effectiveIn"], json!(0.02));
    assert_eq!(short["effectiveOut"], json!(0.02));
    assert_eq!(short["fades"], json!({"fadeInMs":1000,"fadeOutMs":1000}));
    let stereo = [0.5, -0.25];
    for (time, gain) in [(1.999, 0.0), (2.0, 0.0), (2.01, 0.5), (2.02, 1.0), (2.03, 0.5), (2.04, 0.0)] {
        ratio(&stereo, &samples(&s, t, time, 1), gain);
    }
    run(&mut s, "layer.timing", json!({"layer":t.layer,"out":4}));
    let longer = state(&mut s, t);
    assert_eq!(longer["effectiveIn"], 1.0);
    assert_eq!(longer["effectiveOut"], 1.0);
    assert_eq!(run(&mut s, "audio.setFades", edit(&longer, 1000, 1000))["changed"], false);
    assert_eq!(run(&mut s, "audio.setFades", edit(&longer, 0, 0))["changed"], true);
    ratio(&stereo, &samples(&s, t, 2.0, 1), 1.0);
}

#[test]
fn protects_changed_selection_stale_plans_locks_and_invalid_lengths() {
    let (mut s, t, _dir) = fixture();
    let initial = state(&mut s, t);
    let rejects = |s: &mut Session, request: Value| {
        let before = (s.project.to_json(), s.revision, s.history.undo.len());
        assert!(s.execute_checked("audio.setFades", request).is_err());
        assert_eq!(before, (s.project.to_json(), s.revision, s.history.undo.len()));
    };
    rejects(&mut s, edit(&initial, 60_001, 0));
    s.state.selected_layers.clear();
    rejects(&mut s, edit(&initial, 300, 0));
    s.state.selected_layers = vec![LayerId(t.layer)];
    run(&mut s, "layer.timing", json!({"layer":t.layer,"out":3}));
    rejects(&mut s, edit(&initial, 300, 0));
    let mut wrong_epoch = edit(&state(&mut s, t), 300, 0);
    wrong_epoch["projectEpoch"] = json!(99);
    rejects(&mut s, wrong_epoch);
    run(&mut s, "layer.setSwitch", json!({"layer":t.layer,"switch":"lock","value":true}));
    let locked = state(&mut s, t);
    assert_eq!(locked["locked"], true);
    rejects(&mut s, edit(&locked, 300, 0));
}
