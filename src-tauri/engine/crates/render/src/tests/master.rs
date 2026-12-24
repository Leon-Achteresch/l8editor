use std::f64::consts::TAU;
use std::sync::Arc;

use l8engine_project::{Comp, Footage, FootageKind, ItemId, ItemKind, LayerSource, Project, build};
use l8engine_time::{FrameRate, Tick};

use crate::audio::{AudioSources, CEILING_DB, MasterMix, db_to_gain, mix_comp};
use crate::{FootageSource, Image};

const RATE: u32 = 48_000;

struct Signal<F>(F);

impl<F: Fn(i64, f64) -> [f32; 2] + Send + Sync> FootageSource for Signal<F> {
    fn frame(&self, _: ItemId, _: &Footage, _: Tick) -> Option<Arc<Image>> {
        None
    }

    fn audio(&self, _: ItemId, _: &Footage, start: Tick, frames: usize, rate: u32) -> Option<Vec<f32>> {
        let first = start.to_units_floor(i64::from(rate));
        Some((0..frames as i64).flat_map(|i| (self.0)(first + i, (first + i) as f64 / f64::from(rate))).collect())
    }
}

fn tone(time: f64, hertz: f64, peak: f64) -> f32 {
    ((time * hertz * TAU).sin() * peak) as f32
}

fn comp(clips: usize) -> (Project, ItemId) {
    let mut project = Project::default();
    let duration = Tick::from_seconds_f64(4.0);
    let footage = Footage { path: "x.wav".into(), kind: FootageKind::Audio, duration, has_audio: true, ..Default::default() };
    let item = project.add_item("x.wav", l8engine_color::Label::SeaFoam, None, ItemKind::Footage(footage));
    let mut comp = Comp::new(64, 64, FrameRate::new(25, 1), duration);
    comp.layers = (0..clips).map(|_| build::layer(&mut project, &comp, "a", LayerSource::Footage { item }, (64, 64), None)).collect();
    let comp = project.add_item("C", l8engine_color::Label::Sandstone, None, ItemKind::Comp(comp.into()));
    (project, comp)
}

fn at(sample: i64) -> Tick {
    let tick = Tick::from_units(sample, i64::from(RATE));
    if tick.to_units_floor(i64::from(RATE)) < sample { Tick(tick.0 + 1) } else { tick }
}

fn mastered(master: &MasterMix, (project, comp): &(Project, ItemId), footage: &dyn FootageSource, from: i64, frames: usize) -> Vec<f32> {
    master.mix(&AudioSources { project, footage, expr: None, rate: RATE }, *comp, at(from), frames)
}

fn raw((project, comp): &(Project, ItemId), footage: &dyn FootageSource, from: i64, frames: usize) -> Vec<f32> {
    mix_comp(project, footage, None, *comp, at(from), frames, RATE)
}

fn peak(samples: &[f32]) -> f32 {
    samples.iter().fold(0.0, |most, sample| most.max(sample.abs()))
}

#[test]
fn two_clips_that_add_up_too_loud_stay_below_the_ceiling() {
    let scene = comp(2);
    let voice = Signal(|_, time| [tone(time, 220.0, 0.73), tone(time, 330.0, 0.5)]);
    assert!(peak(&raw(&scene, &voice, 0, 48_000)) > 1.45);
    let limited = mastered(&MasterMix::default(), &scene, &voice, 0, 48_000);
    let ceiling = db_to_gain(CEILING_DB);
    assert!(peak(&limited) <= ceiling && peak(&limited) > ceiling * 0.97, "{}", peak(&limited));
}

#[test]
fn sound_up_to_the_ceiling_stays_untouched_to_the_last_bit() {
    let mut scene = comp(1);
    let music = Signal(|_, time| [tone(time, 220.0, 0.89), tone(time, 3_100.0, 0.7)]);
    for stretch in [100.0, 87.0] {
        scene.0.comp_mut(scene.1).unwrap().layers[0].stretch = stretch;
        for (from, frames) in [(0, 48_000), (31_234, 801)] {
            assert_eq!(mastered(&MasterMix::default(), &scene, &music, from, frames), raw(&scene, &music, from, frames));
        }
    }
}

#[test]
fn blocks_of_any_size_join_to_the_same_sound() {
    let scene = comp(1);
    let beats = Signal(|sample: i64, time: f64| {
        let hit = if sample.rem_euclid(9_600) < 700 { 4.4 } else { 0.8 };
        [tone(time, 180.0, hit), tone(time, 90.0, 0.6)]
    });
    let whole = mastered(&MasterMix::default(), &scene, &beats, 0, 96_000);
    assert!(peak(&whole) <= db_to_gain(CEILING_DB));
    for (block, shared) in [(801, true), (1_024, true), (24_000, true), (9_601, false)] {
        let master = MasterMix::default();
        let mut joined = vec![];
        while joined.len() < whole.len() {
            let from = joined.len() / 2;
            let frames = block.min(96_000 - from);
            let fresh = MasterMix::default();
            joined.extend(mastered(if shared { &master } else { &fresh }, &scene, &beats, from as i64, frames));
        }
        assert!(joined == whole, "blocks of {block}");
    }
}

#[test]
fn a_short_peak_ducks_smoothly_and_recovers() {
    let scene = comp(1);
    let click = Signal(|sample, _| if sample == 48_000 { [2.0, -2.0] } else { [0.5, 0.25] });
    let limited = mastered(&MasterMix::default(), &scene, &click, 0, 96_000);
    let left: Vec<f32> = limited.as_chunks::<2>().0.iter().map(|frame| frame[0]).collect();
    let right: Vec<f32> = limited.as_chunks::<2>().0.iter().map(|frame| frame[1]).collect();
    assert!((left[48_000] - db_to_gain(CEILING_DB)).abs() < 1e-3);
    assert!(left[..47_500].iter().chain(&left[62_400..]).all(|&sample| sample == 0.5));
    let quiet: Vec<f32> = left.iter().enumerate().filter_map(|(index, &sample)| (index != 48_000).then_some(sample)).collect();
    assert!(quiet.windows(2).all(|pair| (pair[0] - pair[1]).abs() < 0.004));
    assert!(left.iter().zip(&right).all(|(left, right)| (left.abs() - right.abs() * if left.abs() > 0.8 { 1.0 } else { 2.0 }).abs() < 1e-6));
}

#[test]
fn broken_and_empty_requests_stay_harmless() {
    let scene = comp(1);
    let broken = Signal(|sample, _| if sample == 10 { [f32::MAX, f32::MIN] } else { [0.1, 9.0e9] });
    let limited = mastered(&MasterMix::default(), &scene, &broken, 0, 100);
    assert!(limited.iter().all(|sample| sample.abs() <= db_to_gain(CEILING_DB)));
    assert!(mastered(&MasterMix::default(), &scene, &broken, 0, 0).is_empty());
}

#[test]
fn a_block_that_is_louder_than_its_neighbours_know_is_turned_down_instead_of_cut() {
    let (project, comp) = comp(1);
    struct Louder;
    impl FootageSource for Louder {
        fn frame(&self, _: ItemId, _: &Footage, _: Tick) -> Option<Arc<Image>> {
            None
        }
        fn audio(&self, _: ItemId, _: &Footage, _: Tick, frames: usize, _: u32) -> Option<Vec<f32>> {
            Some(if frames == 801 { [1.6, 0.8] } else { [0.4, 0.2] }.repeat(frames))
        }
    }
    let limited = mastered(&MasterMix::default(), &(project, comp), &Louder, 5_000, 801);
    for [left, right] in limited.as_chunks::<2>().0 {
        assert!((left - db_to_gain(CEILING_DB)).abs() < 1e-3 && (right * 2.0 - left).abs() < 1e-3, "{left} {right}");
    }
}

#[test]
fn every_sample_rate_stays_below_the_ceiling_without_seams() {
    let (project, comp) = comp(1);
    let loud = Signal(|_, time| [tone(time, 220.0, 1.4), tone(time, 700.0, 0.5)]);
    for rate in [8_000, 22_050, 44_117, 96_000, 192_000] {
        let sources = AudioSources { project: &project, footage: &loud, expr: None, rate };
        let start = |sample: usize| {
            let tick = Tick::from_units(sample as i64, i64::from(rate));
            if tick.to_units_floor(i64::from(rate)) < sample as i64 { Tick(tick.0 + 1) } else { tick }
        };
        let frames = rate as usize * 3 / 4;
        let whole = MasterMix::default().mix(&sources, comp, start(0), frames);
        let master = MasterMix::default();
        let parts = [0, frames / 3, frames / 2].map(|from| {
            master.mix(
                &sources,
                comp,
                start(from),
                if from == 0 {
                    frames / 3
                } else if from == frames / 2 {
                    frames - from
                } else {
                    frames / 2 - frames / 3
                },
            )
        });
        assert!(peak(&whole) <= db_to_gain(CEILING_DB) && peak(&whole) > 0.85, "{rate}: {}", peak(&whole));
        assert!(parts.concat() == whole, "{rate}");
    }
}
