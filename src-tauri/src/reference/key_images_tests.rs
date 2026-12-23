use super::super::events::{activity, find, threshold};
use super::super::scene_tests::{RATE, RED, WHITE, canvas, progress, rect, samples};
use super::*;
use l8engine_engine::raster::Image;

fn keys(count: usize, frames: usize, draw: impl Fn(f32) -> Image) -> KeyImages {
    let samples = samples(frames, draw);
    let activity = activity(&samples, &[], RATE);
    let events = find(&samples, &activity, &[], RATE);
    choose(&samples, &activity, threshold(&activity), &events, count)
}

#[test]
fn an_unchanging_clip_needs_one_image() {
    assert_eq!(keys(9, 60, |_| canvas(WHITE)).times().len(), 1);
    assert_eq!(keys(9, 1, |_| canvas(RED)).times().len(), 1);
}

#[test]
fn a_move_adds_its_course_as_three_images_in_order() {
    let keys = keys(9, 60, |time| {
        let mut image = canvas(WHITE);
        rect(&mut image, 20.0 + 200.0 * progress(time, 0.5, 0.6), 60.0, 80.0, 80.0, RED);
        image
    });
    assert_eq!(keys.sequence.len(), 3);
    assert!(keys.sequence.is_sorted() && keys.overview.is_sorted());
    assert!(keys.sequence[0] >= 0.4 && keys.sequence[2] <= 1.3, "{keys:?}");
    assert!(keys.times().len() <= 9);
}

#[test]
fn different_scenes_each_get_an_image() {
    let tones = [0.1, 0.3, 0.5, 0.7, 0.9];
    let keys = keys(9, 100, |time| canvas([tones[((time * 1.5) as usize).min(4)]; 4]));
    let scenes: std::collections::BTreeSet<usize> = keys.overview.iter().map(|time| ((time * 1.5) as usize).min(4)).collect();
    assert_eq!(scenes.len(), 5, "{keys:?}");
}

#[test]
fn a_closing_fade_is_not_the_typical_motion() {
    let keys = keys(9, 90, |time| {
        let fade = progress(time, 2.5, 0.4);
        let mut image = canvas([1.0, 1.0 - fade * 0.9, 1.0 - fade * 0.9, 1.0]);
        rect(&mut image, 20.0 + 200.0 * progress(time, 0.5, 0.6), 60.0, 40.0, 40.0, RED);
        image
    });
    assert!(keys.sequence.iter().all(|time| *time <= 1.3), "{keys:?}");
    assert_eq!(keys.sequence.len(), 3);
}
