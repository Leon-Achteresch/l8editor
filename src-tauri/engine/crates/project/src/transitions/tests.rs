use super::*;
use crate::{FrameRate, Label, Solid, build};

fn at(rate: FrameRate, frame: i64) -> Tick {
    rate.tick_of(frame)
}

fn transition(rate: FrameRate, frames: i64, joined: bool) -> ClipTransition {
    ClipTransition { kind: TransitionKind::Dissolve, direction: TransitionDirection::Right, duration: at(rate, frames), curve: FadeCurve::Linear, joined }
}

fn comp_with(rate: FrameRate, spans: &[(i64, i64)]) -> (Project, Comp) {
    let mut project = Project::default();
    let mut comp = Comp::new(64, 36, rate, at(rate, 300));
    for (i, (a, b)) in spans.iter().enumerate() {
        let item = project.add_item("Solid", Label::Red, None, ItemKind::Solid(Solid { color: [1.0, 0.0, 0.0], width: 64, height: 36, pixel_aspect: 1.0 }));
        let mut layer = build::layer(&mut project, &comp, &format!("L{i}"), LayerSource::Solid { item }, (64, 36), None);
        layer.in_point = at(rate, *a);
        layer.out_point = at(rate, *b);
        comp.layers.push(layer);
    }
    (project, comp)
}

fn layer(comp: &mut Comp, i: usize) -> &mut Layer {
    let id = comp.layers[i].id;
    comp.layer_mut(id).unwrap()
}

#[test]
fn curves_start_at_zero_end_at_one_and_never_fall() {
    for curve in [FadeCurve::Linear, FadeCurve::Smooth, FadeCurve::Exponential] {
        for f in [FadeCurve::progress, FadeCurve::audio_gain] {
            assert!(f(curve, -1.0).abs() < 1e-12 && (f(curve, 2.0) - 1.0).abs() < 1e-12);
            let steps: Vec<f64> = (0..=100).map(|i| f(curve, f64::from(i) / 100.0)).collect();
            assert!(steps.windows(2).all(|w| w[1] >= w[0]));
        }
    }
}

#[test]
fn smooth_audio_keeps_the_power_constant() {
    for i in 0..=100 {
        let p = f64::from(i) / 100.0;
        let power = FadeCurve::Smooth.audio_gain(p).powi(2) + FadeCurve::Smooth.audio_gain(1.0 - p).powi(2);
        assert!((power - 1.0).abs() < 1e-12);
    }
}

#[test]
fn ramps_longer_than_the_clip_shrink_in_proportion_without_overlap() {
    let rate = FrameRate::FPS_29_97;
    let mut edges = ClipTransitions { start: Some(transition(rate, 30, false)), end: Some(transition(rate, 10, false)) };
    assert_eq!(edges.effective(at(rate, 60)), [at(rate, 30), at(rate, 10)]);
    assert_eq!(edges.effective(at(rate, 20)), [at(rate, 15), at(rate, 5)]);
    for span in [Tick(1), at(rate, 1), Tick::ZERO, Tick(-5)] {
        let [a, b] = edges.effective(span);
        assert_eq!(a + b, span.max(Tick::ZERO));
        assert!(a >= Tick::ZERO && b >= Tick::ZERO);
    }
    edges.start = None;
    assert_eq!(edges.effective(at(rate, 4)), [Tick::ZERO, at(rate, 4)]);
}

#[test]
fn a_join_pairs_the_clips_that_meet_at_the_cut_at_every_frame_rate() {
    for rate in [FrameRate::new(24000, 1001), FrameRate::FPS_29_97, FrameRate::new(60000, 1001), FrameRate::new(25, 1)] {
        let (_, mut comp) = comp_with(rate, &[(0, 50), (50, 100)]);
        layer(&mut comp, 0).transitions.end = Some(transition(rate, 6, true));
        layer(&mut comp, 1).transitions.start = Some(transition(rate, 4, true));
        let window = comp.transition_window(&comp.layers[0], ClipEdge::End).unwrap();
        assert_eq!(window, JoinWindow { start: at(rate, 44), cut: at(rate, 50), end: at(rate, 54) });
        assert_eq!(comp.transition_window(&comp.layers[1], ClipEdge::Start), Some(window));
        assert!(window.contains(at(rate, 44)) && !window.contains(at(rate, 54)));
        assert!((window.progress(at(rate, 49)) - 0.5).abs() < 1e-9);
    }
}

#[test]
fn moving_a_clip_away_ends_the_join_and_moving_it_back_restores_it() {
    let rate = FrameRate::new(25, 1);
    let (_, mut comp) = comp_with(rate, &[(0, 50), (50, 100)]);
    layer(&mut comp, 0).transitions.end = Some(transition(rate, 5, true));
    layer(&mut comp, 1).transitions.start = Some(transition(rate, 5, true));
    layer(&mut comp, 1).in_point = at(rate, 51);
    assert!(comp.transition_partner(&comp.layers[0], ClipEdge::End).is_none());
    layer(&mut comp, 1).in_point = at(rate, 50);
    assert!(comp.transition_partner(&comp.layers[0], ClipEdge::End).is_some());
    layer(&mut comp, 1).transitions.start = Some(ClipTransition { kind: TransitionKind::Wipe, ..transition(rate, 5, true) });
    assert!(comp.transition_partner(&comp.layers[0], ClipEdge::End).is_none());
}

#[test]
fn a_duplicated_clip_does_not_steal_the_partner() {
    let rate = FrameRate::new(25, 1);
    let (_, mut comp) = comp_with(rate, &[(0, 50), (0, 50), (50, 100)]);
    for i in [0, 1] {
        layer(&mut comp, i).transitions.end = Some(transition(rate, 5, true));
    }
    layer(&mut comp, 2).transitions.start = Some(transition(rate, 5, true));
    let partners: Vec<_> = [0, 1].iter().filter_map(|i| comp.transition_partner(&comp.layers[*i], ClipEdge::End)).collect();
    assert_eq!(partners.len(), 1);
    let back = comp.transition_partner(&comp.layers[2], ClipEdge::Start).unwrap();
    assert!(comp.transition_partner(back, ClipEdge::End).is_some());
}

#[test]
fn material_ends_with_the_source_and_covers_reversed_clips() {
    let rate = FrameRate::new(25, 1);
    let (mut project, mut comp) = comp_with(rate, &[(0, 50)]);
    assert!(!project.missing_material(&comp, &comp.layers[0], ClipEdge::End, JoinWindow { start: Tick::ZERO, cut: Tick::ZERO, end: at(rate, 5000) }));
    let nested = project.add_item("Nested", Label::Red, None, ItemKind::Comp(Comp::new(64, 36, rate, at(rate, 60)).into()));
    let l = layer(&mut comp, 0);
    l.source = LayerSource::Comp { item: nested };
    assert_eq!(project.material_span(&comp, &comp.layers[0]), (Tick::ZERO, at(rate, 60)));
    let l = layer(&mut comp, 0);
    l.stretch = -100.0;
    l.start_time = at(rate, 60);
    assert_eq!(project.material_span(&comp, &comp.layers[0]), (Tick::ZERO, at(rate, 60)));
    let window = |end| JoinWindow { start: at(rate, 45), cut: at(rate, 50), end: at(rate, end) };
    assert!(!project.missing_material(&comp, &comp.layers[0], ClipEdge::End, window(60)));
    assert!(project.missing_material(&comp, &comp.layers[0], ClipEdge::End, window(61)));
}

#[test]
fn files_without_transitions_stay_unchanged_and_old_files_load() {
    let rate = FrameRate::FPS_29_97;
    let (_, mut comp) = comp_with(rate, &[(0, 50)]);
    let plain = serde_json::to_value(&comp.layers[0]).unwrap();
    assert!(plain.get("transitions").is_none() && plain.get("audio_fades").is_none());
    let mut old: Layer = serde_json::from_value(plain).unwrap();
    assert!(old.transitions.is_empty());
    old.audio_fades = serde_json::from_value(serde_json::json!({"fadeInMs": 5, "fadeOutMs": 0})).unwrap();
    assert_eq!(serde_json::to_value(old.audio_fades).unwrap(), serde_json::json!({"fadeInMs": 5, "fadeOutMs": 0}));
    let l = layer(&mut comp, 0);
    l.transitions.start =
        Some(ClipTransition { kind: TransitionKind::Push, direction: TransitionDirection::Up, curve: FadeCurve::Smooth, ..transition(rate, 7, true) });
    let saved = serde_json::to_string(&comp.layers[0]).unwrap();
    assert_eq!(serde_json::from_str::<Layer>(&saved).unwrap(), comp.layers[0]);
}

#[test]
fn a_changed_join_reaches_the_frames_its_partner_draws() {
    let rate = FrameRate::new(25, 1);
    let (_, comp) = comp_with(rate, &[(0, 50), (50, 100)]);
    let mut joined = comp.clone();
    layer(&mut joined, 0).transitions.end = Some(transition(rate, 5, true));
    layer(&mut joined, 1).transitions.start = Some(transition(rate, 5, true));
    let mut moved = joined.clone();
    layer(&mut moved, 1).name = "Renamed".into();
    let (start, _) = joined.changed_span(&moved).unwrap();
    assert!(start <= at(rate, 45));
}

#[test]
fn clips_of_one_track_pair_first_and_single_pairs_survive_another_track() {
    let rate = FrameRate::new(25, 1);
    let (_, mut comp) = comp_with(rate, &[(0, 50), (0, 50), (50, 100), (50, 100)]);
    let ids: Vec<LayerId> = comp.layers.iter().map(|l| l.id).collect();
    let track = |id: &str, layers: [LayerId; 2]| crate::TimelineTrack {
        id: id.into(),
        name: id.into(),
        kind: crate::TimelineTrackKind::Video,
        layers: layers.to_vec(),
    };
    comp.timeline_tracks = vec![track("a", [ids[0], ids[2]]), track("b", [ids[1], ids[3]])];
    let mut crossed = comp.clone();
    crossed.timeline_tracks = vec![track("a", [ids[0], ids[3]]), track("b", [ids[1], ids[2]])];
    assert!(comp.same_pixels_with(&crossed, true));
    for c in [&mut comp, &mut crossed] {
        for i in 0..4 {
            let edge = if i < 2 { ClipEdge::End } else { ClipEdge::Start };
            layer(c, i).transitions.set(edge, Some(transition(rate, 5, true)));
        }
    }
    let partners = |c: &Comp| [0, 1].map(|i| c.transition_partner(&c.layers[i], ClipEdge::End).map(|l| l.id));
    assert_eq!(partners(&comp), [Some(ids[2]), Some(ids[3])]);
    assert_eq!(partners(&crossed), [Some(ids[3]), Some(ids[2])]);
    assert!(!comp.same_pixels_with(&crossed, true));
    for i in [1, 3] {
        layer(&mut comp, i).transitions = ClipTransitions::default();
    }
    comp.timeline_tracks = vec![track("a", [ids[0], ids[1]]), track("b", [ids[2], ids[3]])];
    assert_eq!(partners(&comp), [Some(ids[2]), None]);
}
