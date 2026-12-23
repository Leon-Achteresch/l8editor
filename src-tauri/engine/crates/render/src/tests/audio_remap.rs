use std::sync::Arc;

use l8engine_color::Label;
use l8engine_keyframe::{Keyframe, Value};
use l8engine_project::build::{self, Ids};
use l8engine_project::{Comp, Footage, FootageKind, ItemId, ItemKind, LayerSource, Node, Project};
use l8engine_time::{FrameRate, Tick};

use crate::audio::mix_comp;
use crate::{FootageSource, Image};

const RATE: u32 = 8000;

struct Clock;

impl FootageSource for Clock {
    fn frame(&self, _: ItemId, _: &Footage, _: Tick) -> Option<Arc<Image>> {
        None
    }

    fn audio(&self, _: ItemId, _: &Footage, start: Tick, frames: usize, rate: u32) -> Option<Vec<f32>> {
        Some((0..frames).flat_map(|i| [(start.seconds() + i as f64 / f64::from(rate)) as f32 * 0.1; 2]).collect())
    }
}

fn s(seconds: f64) -> Tick {
    Tick::from_seconds_f64(seconds)
}

fn remapped(keys: &[(f64, f64)]) -> (Project, ItemId) {
    let mut p = Project::default();
    let comp = Comp::new(64, 64, FrameRate::new(25, 1), s(4.0));
    let sound = Footage { path: "x.wav".into(), kind: FootageKind::Audio, has_audio: true, duration: s(8.0), ..Default::default() };
    let item = p.add_item("x.wav", Label::SeaFoam, None, ItemKind::Footage(sound));
    let mut layer = build::layer(&mut p, &comp, "Sound", LayerSource::Footage { item }, (0, 0), None);
    layer.out_point = s(4.0);
    let mut next = p.next_id;
    let mut remap = Ids(&mut next).prop("timeRemap", "Time Remap", Value::Scalar(0.0));
    p.next_id = next;
    remap.keys = keys.iter().map(|(at, value)| Keyframe::new(s(*at), Value::Scalar(*value))).collect();
    layer.props.children.push(Node::Prop(remap));
    let mut comp = comp;
    comp.layers = vec![layer].into();
    let cid = p.add_item("C", Label::Sandstone, None, ItemKind::Comp(comp.into()));
    (p, cid)
}

fn heard(p: &Project, cid: ItemId, from: f64, frames: usize) -> Vec<f32> {
    mix_comp(p, &Clock, None, cid, s(from), frames, RATE).as_chunks::<2>().0.iter().map(|frame| frame[0]).collect()
}

#[test]
fn sound_follows_the_remapped_time_and_stops_with_it() {
    let (p, cid) = remapped(&[(0.0, 0.0), (1.0, 2.0), (2.0, 2.5), (3.0, 2.5), (4.0, 1.5)]);
    for (at, source) in [(0.25, 0.5), (0.75, 1.5), (1.5, 2.25), (3.5, 2.0)] {
        let sample = heard(&p, cid, at, 1)[0];
        assert!((f64::from(sample) - source * 0.1).abs() < 1e-3, "{at}: {sample}");
    }
    assert!(heard(&p, cid, 2.5, 100).iter().all(|sample| *sample == 0.0));
}

#[test]
fn remapped_sound_is_the_same_in_any_block_size() {
    let (p, cid) = remapped(&[(0.0, 0.0), (1.5, 3.0), (4.0, 3.5)]);
    let whole = heard(&p, cid, 0.0, 16_000);
    let mut pieces = vec![];
    while pieces.len() < whole.len() {
        let frames = 777.min(whole.len() - pieces.len());
        pieces.extend(heard(&p, cid, pieces.len() as f64 / f64::from(RATE), frames));
    }
    let widest = whole.iter().zip(&pieces).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max);
    assert!(widest < 1e-5, "{widest}");
}

#[test]
fn a_jump_in_time_stays_silent_for_its_moment_only() {
    let (p, cid) = remapped(&[(0.0, 0.0), (1.0, 1.0), (1.0005, 7.0), (2.0, 8.0)]);
    let sample = heard(&p, cid, 1.5, 1)[0];
    assert!((f64::from(sample) - 0.75).abs() < 1e-2, "{sample}");
}
