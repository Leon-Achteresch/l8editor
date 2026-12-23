use super::*;
use crate::{Image, RenderOpts, Renderer, StackItem};
use l8engine_project::{ClipEdge, ClipTransition, FadeCurve, Layer, LayerId, TransitionDirection, TransitionKind};

const RED: [f32; 3] = [1.0, 0.0, 0.0];
const BLUE: [f32; 3] = [0.0, 0.0, 1.0];
const KINDS: [TransitionKind; 8] = [
    TransitionKind::Dissolve,
    TransitionKind::DipBlack,
    TransitionKind::DipWhite,
    TransitionKind::Wipe,
    TransitionKind::Push,
    TransitionKind::Slide,
    TransitionKind::Zoom,
    TransitionKind::Blur,
];

fn frame(i: i64) -> Tick {
    FrameRate::FPS_30.tick_of(i)
}

fn transition(kind: TransitionKind, frames: i64, joined: bool) -> ClipTransition {
    ClipTransition { kind, direction: TransitionDirection::Right, duration: frame(frames), curve: FadeCurve::Linear, joined }
}

fn edit(p: &mut Project, cid: ItemId, id: LayerId, f: impl FnOnce(&mut Layer)) {
    f(p.comp_mut(cid).unwrap().layer_mut(id).unwrap());
}

fn near(a: [f32; 4], b: [f32; 4], tolerance: f32) -> bool {
    a.iter().zip(b).all(|(x, y)| (x - y).abs() <= tolerance)
}

fn single(kind: TransitionKind) -> (Project, ItemId, LayerId) {
    let (mut p, cid, comp) = setup();
    let mut l = solid(&mut p, &comp, RED, 200, 100);
    (l.in_point, l.out_point) = (frame(10), frame(50));
    l.transitions.set(ClipEdge::Start, Some(transition(kind, 10, false)));
    l.transitions.set(ClipEdge::End, Some(transition(kind, 10, false)));
    let id = l.id;
    p.comp_mut(cid).unwrap().layers.push(l);
    (p, cid, id)
}

fn pair(kind: TransitionKind, incoming_above: bool) -> (Project, ItemId, [LayerId; 2]) {
    let (mut p, cid, comp) = setup();
    let mut a = solid(&mut p, &comp, RED, 200, 100);
    let mut b = solid(&mut p, &comp, BLUE, 200, 100);
    (a.in_point, a.out_point) = (frame(0), frame(30));
    (b.in_point, b.out_point) = (frame(30), frame(60));
    a.transitions.end = Some(transition(kind, 5, true));
    b.transitions.start = Some(transition(kind, 5, true));
    let ids = [a.id, b.id];
    let layers = if incoming_above { vec![b, a] } else { vec![a, b] };
    p.comp_mut(cid).unwrap().layers = layers.into();
    (p, cid, ids)
}

fn shot(p: &Project, cid: ItemId, i: i64) -> Image {
    render_frame(p, cid, frame(i), 1.0)
}

#[test]
fn a_fade_multiplies_the_keyframed_opacity_and_leaves_the_keyframes_alone() {
    let (mut p, cid, id) = single(TransitionKind::Dissolve);
    edit(&mut p, cid, id, |l| {
        l.props.prop_mut("transform/opacity").unwrap().keys =
            vec![Keyframe::new(Tick::ZERO, Value::Scalar(50.0)), Keyframe::new(frame(60), Value::Scalar(50.0))];
    });
    for (i, alpha) in [(9, 0.0), (10, 0.0), (15, 0.25), (20, 0.5), (39, 0.5), (45, 0.25), (49, 0.05), (50, 0.0)] {
        assert!((shot(&p, cid, i).get(100, 50)[3] - alpha).abs() < 1e-4, "frame {i}");
    }
    let keys = &p.comp(cid).unwrap().layer(id).unwrap().props.prop("transform/opacity").unwrap().keys;
    assert_eq!(keys.len(), 2);
}

#[test]
fn curves_shape_the_fade() {
    let alpha = |curve| {
        let (mut p, cid, id) = single(TransitionKind::Dissolve);
        edit(&mut p, cid, id, |l| l.transitions.start.as_mut().unwrap().curve = curve);
        shot(&p, cid, 12).get(100, 50)[3]
    };
    assert!((alpha(FadeCurve::Linear) - 0.2).abs() < 1e-4);
    assert!((alpha(FadeCurve::Smooth) - 0.104).abs() < 1e-4);
    assert!(alpha(FadeCurve::Exponential) < 0.03);
}

#[test]
fn a_clip_shorter_than_both_fades_peaks_once_and_never_overlaps() {
    let (mut p, cid, id) = single(TransitionKind::Dissolve);
    edit(&mut p, cid, id, |l| l.out_point = frame(18));
    let alpha: Vec<f32> = (10..18).map(|i| shot(&p, cid, i).get(100, 50)[3]).collect();
    assert_eq!(alpha[0], 0.0);
    assert!((alpha[4] - 1.0).abs() < 1e-4 && (alpha[6] - 0.5).abs() < 1e-4, "{alpha:?}");
}

#[test]
fn a_crossfade_of_opaque_clips_stays_opaque_in_either_stack_order() {
    for above in [true, false] {
        let (p, cid, _) = pair(TransitionKind::Dissolve, above);
        for (i, blue) in [(24, 0.0), (25, 0.0), (27, 0.2), (30, 0.5), (33, 0.8), (35, 1.0)] {
            let px = shot(&p, cid, i).get(100, 50);
            assert!(near(px, [1.0 - blue, 0.0, blue, 1.0], 1e-4), "above {above}, frame {i}: {px:?}");
        }
    }
}

#[test]
fn a_crossfade_keeps_the_background_out_even_when_clips_have_different_sizes() {
    let (mut p, cid, _) = pair(TransitionKind::Dissolve, true);
    let comp = p.comp(cid).unwrap().clone();
    let green = solid(&mut p, &comp, [0.0, 1.0, 0.0], 200, 100);
    p.comp_mut(cid).unwrap().layers.push(green);
    assert!(near(shot(&p, cid, 30).get(100, 50), [0.5, 0.0, 0.5, 1.0], 1e-4));
    let small = {
        let mut l = solid(&mut p, &comp, BLUE, 40, 40);
        (l.in_point, l.out_point) = (frame(30), frame(60));
        l.transitions.start = Some(transition(TransitionKind::Dissolve, 5, true));
        l
    };
    p.comp_mut(cid).unwrap().layers.remove(0);
    p.comp_mut(cid).unwrap().layers.insert(0, small);
    let img = shot(&p, cid, 30);
    assert!(near(img.get(100, 50), [0.5, 0.0, 0.5, 1.0], 1e-4));
    assert!(near(img.get(5, 5), [0.5, 0.5, 0.0, 1.0], 1e-4));
}

#[test]
fn every_joined_transition_starts_on_the_first_clip_and_ends_on_the_second() {
    for kind in KINDS {
        for above in [true, false] {
            for direction in [TransitionDirection::Right, TransitionDirection::Left, TransitionDirection::Up, TransitionDirection::Down] {
                let (mut p, cid, ids) = pair(kind, above);
                edit(&mut p, cid, ids[0], |l| l.transitions.end.as_mut().unwrap().direction = direction);
                edit(&mut p, cid, ids[1], |l| l.transitions.start.as_mut().unwrap().direction = direction);
                for (x, y) in [(3, 3), (100, 50), (196, 96)] {
                    assert!(near(shot(&p, cid, 25).get(x, y), [1.0, 0.0, 0.0, 1.0], 2e-3), "{kind:?} {direction:?} start");
                    assert!(near(shot(&p, cid, 35).get(x, y), [0.0, 0.0, 1.0, 1.0], 2e-3), "{kind:?} {direction:?} end");
                    assert!((shot(&p, cid, 30).get(x, y)[3] - 1.0).abs() < 2e-3, "{kind:?} {direction:?} has a hole in the middle");
                }
            }
        }
    }
}

#[test]
fn dips_reach_full_black_and_white_at_the_middle() {
    for (kind, shade) in [(TransitionKind::DipBlack, 0.0), (TransitionKind::DipWhite, 1.0)] {
        let (p, cid, _) = pair(kind, true);
        assert!(near(shot(&p, cid, 30).get(100, 50), [shade, shade, shade, 1.0], 1e-3));
        let on_the_way = [0.6 + 0.4 * shade, 0.4 * shade, 0.4 * shade, 1.0];
        assert!(near(shot(&p, cid, 27).get(100, 50), on_the_way, 1e-3), "{kind:?}: {:?}", shot(&p, cid, 27).get(100, 50));
        let (p, cid, _) = single(kind);
        assert!(near(shot(&p, cid, 10).get(100, 50), [shade, shade, shade, 1.0], 1e-3), "{kind:?} at the clip start");
        assert!(near(shot(&p, cid, 30).get(100, 50), [1.0, 0.0, 0.0, 1.0], 1e-3), "{kind:?} inside the clip");
    }
}

#[test]
fn wipe_push_and_slide_move_in_the_chosen_direction() {
    let at = |kind, direction| {
        let (mut p, cid, ids) = pair(kind, true);
        edit(&mut p, cid, ids[0], |l| l.transitions.end.as_mut().unwrap().direction = direction);
        edit(&mut p, cid, ids[1], |l| l.transitions.start.as_mut().unwrap().direction = direction);
        shot(&p, cid, 30)
    };
    for kind in [TransitionKind::Wipe, TransitionKind::Push, TransitionKind::Slide] {
        let blue = |img: &Image, x, y| img.get(x, y)[2] > 0.99 && img.get(x, y)[0] < 0.01;
        let right = at(kind, TransitionDirection::Right);
        assert!(blue(&right, 20, 50) && !blue(&right, 180, 50), "{kind:?} right");
        let left = at(kind, TransitionDirection::Left);
        assert!(!blue(&left, 20, 50) && blue(&left, 180, 50), "{kind:?} left");
        let down = at(kind, TransitionDirection::Down);
        assert!(blue(&down, 100, 10) && !blue(&down, 100, 90), "{kind:?} down");
        let up = at(kind, TransitionDirection::Up);
        assert!(!blue(&up, 100, 10) && blue(&up, 100, 90), "{kind:?} up");
    }
}

#[test]
fn a_single_edge_starts_and_ends_empty_for_every_moving_kind() {
    for kind in KINDS.into_iter().filter(|k| !matches!(k, TransitionKind::DipBlack | TransitionKind::DipWhite)) {
        let (p, cid, _) = single(kind);
        let empty = |i| shot(&p, cid, i).data.iter().all(|px| px[3] < 2e-3);
        assert!(empty(10), "{kind:?} start");
        assert!(near(shot(&p, cid, 20).get(100, 50), [1.0, 0.0, 0.0, 1.0], 1e-4), "{kind:?} middle");
        assert!(shot(&p, cid, 45).get(100, 50)[3] > 0.0 || kind == TransitionKind::Wipe, "{kind:?} end");
        assert!(empty(50), "{kind:?} after");
    }
}

#[test]
fn a_wipe_on_a_small_layer_runs_across_the_layer_and_not_the_empty_frame() {
    let (mut p, cid, comp) = setup();
    let mut l = solid(&mut p, &comp, RED, 40, 40);
    (l.in_point, l.out_point) = (frame(0), frame(60));
    l.transitions.start = Some(transition(TransitionKind::Wipe, 10, false));
    p.comp_mut(cid).unwrap().layers.push(l);
    let img = shot(&p, cid, 5);
    assert!(img.get(85, 50)[3] > 0.99 && img.get(115, 50)[3] < 0.01);
}

#[test]
fn a_transition_past_the_end_of_the_material_holds_the_last_picture() {
    let (mut p, cid, comp) = setup();
    let mut nested = Comp::new(200, 100, FrameRate::FPS_30, frame(30));
    let content = solid(&mut p, &nested, RED, 200, 100);
    nested.layers.push(content);
    let item = p.add_item("Nested", Label::Red, None, ItemKind::Comp(nested.into()));
    let mut a = build::layer(&mut p, &comp, "A", LayerSource::Comp { item }, (200, 100), None);
    let mut b = build::layer(&mut p, &comp, "B", LayerSource::Comp { item }, (200, 100), None);
    (a.in_point, a.out_point) = (frame(0), frame(30));
    b.start_time = frame(30);
    (b.in_point, b.out_point) = (frame(30), frame(60));
    a.transitions.end = Some(transition(TransitionKind::Dissolve, 10, true));
    b.transitions.start = Some(transition(TransitionKind::Dissolve, 10, true));
    p.comp_mut(cid).unwrap().layers = vec![b, a].into();
    for i in 18..42 {
        assert!(near(shot(&p, cid, i).get(100, 50), [1.0, 0.0, 0.0, 1.0], 1e-4), "frame {i}");
    }
}

#[test]
fn a_gap_turns_a_join_into_two_separate_fades() {
    let (mut p, cid, ids) = pair(TransitionKind::Dissolve, true);
    edit(&mut p, cid, ids[1], |l| (l.in_point, l.out_point) = (frame(40), frame(60)));
    assert!((shot(&p, cid, 28).get(100, 50)[3] - 0.4).abs() < 1e-4);
    assert_eq!(shot(&p, cid, 35).get(100, 50)[3], 0.0);
    assert!((shot(&p, cid, 43).get(100, 50)[3] - 0.6).abs() < 1e-4);
}

#[test]
fn hidden_partners_adjustments_and_blend_modes_do_not_break_the_frame() {
    let (mut p, cid, ids) = pair(TransitionKind::Dissolve, true);
    edit(&mut p, cid, ids[0], |l| l.switches.video = false);
    assert!((shot(&p, cid, 30).get(100, 50)[3] - 0.5).abs() < 1e-4);
    edit(&mut p, cid, ids[0], |l| l.switches.video = true);
    edit(&mut p, cid, ids[1], |l| l.blend_mode = BlendMode::Screen);
    let mixed = shot(&p, cid, 30).get(100, 50);
    assert!(near(mixed, [1.0, 0.0, 0.5, 1.0], 1e-3), "{mixed:?}");
    for kind in KINDS {
        let (mut p, cid, id) = single(kind);
        edit(&mut p, cid, id, |l| l.switches.adjustment = true);
        shot(&p, cid, 15);
        edit(&mut p, cid, id, |l| {
            l.switches.adjustment = false;
            l.blend_mode = BlendMode::SilhouetteAlpha;
        });
        shot(&p, cid, 15);
    }
}

#[test]
fn three_d_layers_and_collapsed_precomps_run_their_transitions() {
    for kind in KINDS {
        let (mut p, cid, ids) = pair(kind, true);
        for id in ids {
            edit(&mut p, cid, id, |l| l.switches.three_d = true);
        }
        assert!(near(shot(&p, cid, 25).get(100, 50), [1.0, 0.0, 0.0, 1.0], 4e-3), "{kind:?} 3D");
        assert!(near(shot(&p, cid, 35).get(100, 50), [0.0, 0.0, 1.0, 1.0], 4e-3), "{kind:?} 3D");
        let (mut p, inner, _) = pair(kind, true);
        let outer = Comp::new(200, 100, FrameRate::FPS_30, Tick::from_seconds_f64(2.0));
        let mut l = build::layer(&mut p, &outer, "Inner", LayerSource::Comp { item: inner }, (200, 100), None);
        l.switches.collapse = true;
        let mut outer = outer;
        outer.layers.push(l);
        let oid = p.add_item("Outer", Label::Red, None, ItemKind::Comp(outer.into()));
        for i in [25, 28, 30, 33, 35] {
            assert_same(&shot(&p, oid, i), &shot(&p, inner, i), &format!("{kind:?} collapsed frame {i}"));
        }
    }
}

#[test]
fn a_region_of_interest_shows_the_same_pixels_as_the_whole_frame() {
    for kind in KINDS {
        let (p, cid, _) = pair(kind, true);
        let full = shot(&p, cid, 29);
        let opts = RenderOpts { roi: Some([60.0, 20.0, 50.0, 40.0]), ..Default::default() };
        let region = Renderer::new(&p, &crate::NoFootage, opts).comp_frame(cid, frame(29));
        for (x, y) in [(0, 0), (25, 20), (49, 39)] {
            assert!(near(region.get(x, y), full.get(x + 60, y + 20), 1e-5), "{kind:?}");
        }
    }
}

#[test]
fn comps_without_transitions_keep_a_single_plain_run() {
    let (mut p, cid, comp) = setup();
    let l = solid(&mut p, &comp, RED, 200, 100);
    p.comp_mut(cid).unwrap().layers.push(l);
    let r = Renderer::new(&p, &crate::NoFootage, RenderOpts::default());
    let ctx = r.eval_ctx(cid, Tick::ZERO).unwrap();
    assert!(matches!(r.stack(&ctx).as_slice(), [StackItem::Layers(v)] if v.len() == 1));
}

#[test]
fn a_slide_keeps_the_first_clip_still_even_with_a_layer_between_them() {
    let (mut p, cid, ids) = pair(TransitionKind::Slide, true);
    let comp = p.comp(cid).unwrap().clone();
    let mut between = solid(&mut p, &comp, [0.0, 1.0, 0.0], 10, 10);
    (between.in_point, between.out_point) = (frame(0), frame(60));
    p.comp_mut(cid).unwrap().layers.insert(1, between);
    let r = Renderer::new(&p, &crate::NoFootage, RenderOpts::default());
    let ctx = r.eval_ctx(cid, frame(28)).unwrap();
    let still = r.stack(&ctx).into_iter().find_map(|item| match item {
        StackItem::Transition(group) => group.parts.iter().find(|part| part.layer.id == ids[0]).map(|part| part.matrix(1.0)),
        StackItem::Layers(_) => None,
    });
    let m = still.unwrap();
    let origin = m.apply(l8engine_geom::vec2(0.0, 0.0));
    assert!(origin.x.abs() < 1e-9 && origin.y.abs() < 1e-9);
}

#[test]
fn a_reversed_precomp_shows_its_picture_before_the_cut() {
    let (mut p, cid, comp) = setup();
    let mut nested = Comp::new(200, 100, FrameRate::FPS_30, frame(30));
    let content = solid(&mut p, &nested, BLUE, 200, 100);
    nested.layers.push(content);
    let item = p.add_item("Nested", Label::Red, None, ItemKind::Comp(nested.into()));
    let mut b = build::layer(&mut p, &comp, "B", LayerSource::Comp { item }, (200, 100), None);
    b.stretch = -100.0;
    b.start_time = frame(60);
    (b.in_point, b.out_point) = (frame(30), frame(60));
    b.transitions.start = Some(transition(TransitionKind::Dissolve, 10, true));
    let mut a = solid(&mut p, &comp, RED, 200, 100);
    (a.in_point, a.out_point) = (frame(0), frame(30));
    a.transitions.end = Some(transition(TransitionKind::Dissolve, 10, true));
    p.comp_mut(cid).unwrap().layers = vec![b, a].into();
    for i in 21..40 {
        let blue = shot(&p, cid, i).get(100, 50)[2];
        assert!((blue - (i - 20) as f32 / 20.0).abs() < 1e-3, "frame {i}: {blue}");
    }
}
