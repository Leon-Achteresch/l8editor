use super::*;
use l8engine_project::{Project, Value as KV};
use l8engine_render::{EvalCtx, text::char_transforms};
use l8engine_time::FrameRate;

const CUES: &str =
    "1\n00:00:01,000 --> 00:00:01,080\n$1.layer\nZweite 🌿\n\n2\n00:00:02,000 --> 00:00:02,400\nABCDEFGHIJ\n\n3\n00:00:03,000 --> 00:00:09,000\nLangcue";

fn request(s: &mut Session, text: &str, animation: &str) -> Value {
    let comp = s.state.active_comp.unwrap().0;
    let params = json!({"comp":comp,"text":text,"animation":animation});
    let preview = s.execute_checked("text.srtPreview", params.clone()).unwrap();
    json!({"comp":comp,"text":text,"animation":animation,"expectedPreview":preview,"confirmImport":true})
}

#[test]
fn animated_cues_evaluate_real_selectors_with_exact_frame_limits_and_one_history_step() {
    for animation in ["typewriter", "fadeUpCharacters"] {
        let (mut s, comp) = super::tests::setup();
        s.execute_checked("comp.settings", json!({"duration":12,"startTime":3600})).unwrap();
        s.execute_checked("time.set", json!({"time":5.44})).unwrap();
        let old = s.active_comp().unwrap().layers[0].clone();
        let (before, revision, history, time) = (s.project.to_json(), s.revision, s.history.undo.len(), s.time());
        let params = request(&mut s, CUES, animation);
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.revision, revision);
        let cues = params["expectedPreview"]["cues"].as_array().unwrap().clone();
        s.execute_checked("text.importSrt", params).unwrap();
        assert_eq!(s.history.undo.len(), history + 1);
        assert_eq!(s.time(), time);
        assert_eq!(s.active_comp().unwrap().layer(old.id).unwrap(), &old);
        let target = s.active_comp().unwrap();
        for cue in cues {
            let name = format!("Untertitel {}", cue["number"]);
            let layer = target.layers.iter().find(|l| l.name == name).unwrap();
            let start = Tick::from_seconds_f64(cue["start"].as_f64().unwrap());
            let end = Tick::from_seconds_f64(cue["animationEnd"].as_f64().unwrap());
            let out = Tick::from_seconds_f64(cue["end"].as_f64().unwrap());
            assert_eq!((layer.start_time, layer.in_point, layer.out_point), (start, start, out));
            let prop = layer.props.prop("text/sourceText").unwrap();
            let KV::Text(doc) = &prop.value else { panic!("text doc") };
            assert_eq!(doc.text, cue["text"].as_str().unwrap());
            assert!(prop.keys.is_empty());
            let animator = layer.props.group("text/animators").unwrap().groups().next().unwrap();
            let path = if animation == "typewriter" { "selectors/#1/start" } else { "selectors/#1/offset" };
            let selector = animator.prop(path).unwrap();
            assert_eq!(selector.keys.iter().map(|k| k.time).collect::<Vec<_>>(), vec![Tick::ZERO, end - start]);
            assert!(end <= out - target.frame_rate.frame_duration());
            let layout = l8engine_text::layout_doc(doc);
            assert!(!layout.glyphs.is_empty());
            let evaluate = |at| char_transforms(&EvalCtx::new(&s.project, ItemId(comp), target, at), layer, layer.props.sub("text").unwrap(), &layout);
            let hidden = evaluate(start);
            let visible = evaluate(end);
            assert!(hidden.iter().all(|xf| xf.opacity.abs() < 0.00001), "{animation}: first frame must be hidden");
            assert!(visible.iter().all(|xf| (xf.opacity - 100.0).abs() < 0.00001), "{animation}: fully visible before out");
            assert!(visible.iter().all(|xf| xf.offset.iter().all(|v| v.abs() < 0.00001)), "{animation}: final position");
            let last = evaluate(target.frame_rate.tick_of(target.frame_rate.frame_at(out) - 1));
            assert!(last.iter().all(|xf| (xf.opacity - 100.0).abs() < 0.00001));
            if out - start > Tick(target.frame_rate.frame_duration().0 * 2) {
                let mid = evaluate(start + Tick((end - start).0 / 2));
                let sum: f64 = mid.iter().map(|xf| xf.opacity).sum();
                assert!(sum > 0.0 && sum < 100.0 * mid.len() as f64, "{animation}: actual per-character progress {sum}");
            }
        }
        let after = s.project.to_json();
        assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
        s.undo();
        assert_eq!(s.project.to_json(), before);
        s.redo();
        assert_eq!(s.project.to_json(), after);
    }
}

#[test]
fn fractional_and_exotic_rates_keep_animation_on_native_frames_at_composition_zero() {
    for rate in [25.0, 30000.0 / 1001.0, 102.3] {
        let mut s = Session::default();
        s.execute_checked("comp.new", json!({"duration":12,"frameRate":rate,"startTime":3600})).unwrap();
        s.execute_checked("time.set", json!({"time":7})).unwrap();
        let params = request(&mut s, CUES, "typewriter");
        let cues = params["expectedPreview"]["cues"].as_array().unwrap().clone();
        s.execute_checked("text.importSrt", params).unwrap();
        let comp = s.active_comp().unwrap();
        for cue in cues {
            let layer = comp.layers.iter().find(|l| l.name == format!("Untertitel {}", cue["number"])).unwrap();
            let start = comp.frame_rate.frame_at(layer.in_point);
            let frames = comp.frame_rate.frame_at(layer.out_point) - start;
            let complete = comp.frame_rate.tick_of(start + frames / 2);
            let selector = layer.props.prop("text/animators/#1/selectors/#1/start").unwrap();
            assert_eq!(selector.keys[1].time, complete - layer.in_point);
            assert_eq!(json!(complete.seconds()), cue["animationEnd"]);
        }
    }
}

#[test]
fn one_frame_none_is_unchanged_while_animated_degenerate_and_unknown_requests_are_refused() {
    let (mut s, comp) = super::tests::setup();
    let one = "1\n00:00:00,000 --> 00:00:00,040\nX";
    let before = s.project.to_json();
    for animation in ["typewriter", "fadeUpCharacters", "bounceInWords", "Typewriter", ""] {
        assert!(s.execute_checked("text.srtPreview", json!({"comp":comp,"text":one,"animation":animation})).is_err());
        assert_eq!(s.project.to_json(), before);
    }
    let without = s.execute_checked("text.srtPreview", json!({"comp":comp,"text":one})).unwrap();
    let explicit = s.execute_checked("text.srtPreview", json!({"comp":comp,"text":one,"animation":"none"})).unwrap();
    assert_eq!(without, explicit);
    assert!(explicit.get("animation").is_none());
    let params = request(&mut s, one, "none");
    s.execute_checked("text.importSrt", params).unwrap();
    let new = s.active_comp().unwrap().layers.iter().find(|l| l.name == "Untertitel 1").unwrap();
    assert!(new.props.group("text/animators").unwrap().children.is_empty());
    for (start, end) in [(0, 0), (40, 40), (80, 40), (1, 2), (0, 40)] {
        assert!(reveal_end(FrameRate::FPS_25, Tick::from_seconds_f64(f64::from(start) / 1000.0), Tick::from_seconds_f64(f64::from(end) / 1000.0)).is_err());
    }
}

#[test]
fn preset_switch_tampering_stale_context_and_failures_cannot_partially_import() {
    let (mut s, comp) = super::tests::setup();
    let valid = request(&mut s, super::tests::SRT, "typewriter");
    let mut cases = vec![];
    for key in ["animation", "confirmImport", "expectedPreview"] {
        let mut p = valid.clone();
        p[key] = match key {
            "animation" => json!("fadeUpCharacters"),
            "confirmImport" => json!(false),
            _ => json!({}),
        };
        cases.push(p);
    }
    let mut modified = valid.clone();
    modified["expectedPreview"]["cues"][0]["animationEnd"] = json!(999);
    cases.push(modified);
    for p in cases {
        let before = s.project.to_json();
        let history = s.history.undo.len();
        assert!(s.execute_checked("text.importSrt", p).is_err());
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.history.undo.len(), history);
    }
    let before = s.project.to_json();
    let history = s.history.undo.len();
    let mut commands = steps(comp, &valid["expectedPreview"]);
    // Failure after the first animated cue: the existing batch must roll back
    // both the new layer and its animator, not just reject a plan before editing.
    commands[5]["params"]["preset"] = json!("missing-preset");
    assert!(s.execute_checked("engine.batch", json!({"steps":commands,"atomic":true})).is_err());
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.history.undo.len(), history);
    s.execute_checked("layer.newNull", json!({})).unwrap();
    assert!(s.execute_checked("text.importSrt", valid.clone()).is_err());
    let fresh = request(&mut s, super::tests::SRT, "fadeUpCharacters");
    let original = (*s.project).clone();
    s.replace_project(original, None);
    let before = s.project.to_json();
    assert!(s.execute_checked("text.importSrt", fresh).is_err());
    assert_eq!(s.project.to_json(), before);
}

#[test]
fn bounded_preset_mode_rejects_existing_animations_invalid_shapes_and_wrong_flags() {
    let (mut s, _) = super::tests::setup();
    let old = s.state.selected_layers[0];
    let before = s.project.to_json();
    assert!(s.execute_checked("layer.applyTextPreset", json!({"layer":old,"preset":"typewriter","fitToCue":true})).is_err());
    assert_eq!(s.project.to_json(), before);
    let layer = s.execute_checked("layer.newText", json!({"text":"New","edit":false})).unwrap()["layer"].clone();
    for (preset, flag) in [("typewriter", json!(false)), ("typewriter", json!("true")), ("bounceInWords", json!(true))] {
        let before = s.project.to_json();
        assert!(s.execute_checked("layer.applyTextPreset", json!({"layer":layer,"preset":preset,"fitToCue":flag})).is_err());
        assert_eq!(s.project.to_json(), before);
    }
}

#[test]
fn cancellation_and_active_comp_switch_reject_without_partial_layers_or_animators() {
    use std::sync::{Arc, atomic::AtomicBool};
    let (mut s, comp) = super::tests::setup();
    let params = request(&mut s, super::tests::SRT, "typewriter");
    let (before, history) = (s.project.to_json(), s.history.undo.len());
    s.tracking_abort = Some(Arc::new(AtomicBool::new(true)));
    assert!(matches!(s.execute_checked("text.importSrt", params), Err(crate::EngineError::Cancelled)));
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.history.undo.len(), history);
    s.tracking_abort = None;
    let other = s.execute_checked("comp.new", json!({"name":"Other"})).unwrap()["comp"].clone();
    s.execute_checked("comp.open", json!({"comp":comp})).unwrap();
    let params = request(&mut s, super::tests::SRT, "fadeUpCharacters");
    let (before, revision) = (s.project.to_json(), s.revision);
    s.execute_checked("comp.open", json!({"comp":other})).unwrap();
    assert_eq!(s.revision, revision);
    assert!(s.execute_checked("text.importSrt", params).is_err());
    assert_eq!(s.project.to_json(), before);
}

#[test]
fn animated_preview_matches_the_shared_frontend_contract() {
    let (mut s, comp) = super::tests::setup();
    let params = request(&mut s, super::tests::SRT, "typewriter");
    let mut expected: Value =
        serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../../src/editor/composition/subtitles/test/srt-animated-preview.json")))
            .unwrap();
    expected["comp"] = json!(comp);
    expected["revision"] = json!(s.revision);
    expected["selectedLayers"] = json!(s.state.selected_layers.iter().map(|id| id.0).collect::<Vec<_>>());
    assert_eq!(params["expectedPreview"], expected);
    for rate in [FrameRate::new(0, 1), FrameRate::new(25, 0), FrameRate::new(-25, 1)] {
        assert!(reveal_end(rate, Tick::ZERO, Tick::from_seconds_f64(1.0)).is_err());
    }
    assert!(reveal_end(FrameRate::FPS_25, Tick(i64::MIN), Tick(i64::MAX)).is_err());
}
