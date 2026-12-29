use super::super::scene_tests::{RATE, RED, WHITE, canvas, progress, rect, samples};
use super::*;
use l8engine_engine::raster::Image;

fn events(draw: impl Fn(f32) -> Image) -> Vec<Event> {
    let samples = samples(60, draw);
    let activity = activity(&samples, &[], RATE);
    find(&samples, &activity, &[], RATE)
}

fn sliding(ease: impl Fn(f32) -> f32) -> impl Fn(f32) -> Image {
    move |time| {
        let mut image = canvas(WHITE);
        rect(&mut image, 20.0 + 200.0 * ease(progress(time, 0.5, 0.8)), 60.0, 60.0, 60.0, RED);
        image
    }
}

#[test]
fn a_slide_that_brakes_is_one_ease_out_to_the_right() {
    let events = events(sliding(|at| 1.0 - (1.0 - at).powi(3)));
    assert_eq!(events.len(), 1, "{events:?}");
    assert_eq!((events[0].easing, events[0].direction, events[0].effect), (Easing::Out, Direction::Right, Effect::Transforms));
    assert!((events[0].start - 0.5).abs() < 0.12, "{events:?}");
}

#[test]
fn easing_kinds_are_told_apart() {
    assert_eq!(events(sliding(|at| at.powi(3)))[0].easing, Easing::In);
    assert_eq!(events(sliding(|at| at))[0].easing, Easing::Linear);
    assert_eq!(events(sliding(|at| at * at * at * (at * (at * 6.0 - 15.0) + 10.0)))[0].easing, Easing::InOut);
}

#[test]
fn a_growing_shape_builds_content_from_the_center() {
    let events = events(|time| {
        let mut image = canvas(WHITE);
        let half = 10.0 + 60.0 * progress(time, 0.5, 0.6);
        rect(&mut image, 160.0 - half, 90.0 - half, half * 2.0, half * 2.0, RED);
        image
    });
    assert_eq!((events[0].direction, events[0].effect), (Direction::ZoomIn, Effect::Builds), "{events:?}");
}

#[test]
fn two_moves_with_a_pause_are_two_events() {
    let events = events(|time| {
        let mut image = canvas(WHITE);
        rect(&mut image, 20.0 + 100.0 * progress(time, 0.2, 0.3) + 100.0 * progress(time, 1.2, 0.3), 60.0, 60.0, 60.0, RED);
        image
    });
    assert_eq!(events.len(), 2, "{events:?}");
}

#[test]
fn an_overshoot_counts_as_rebound() {
    let events = events(sliding(|at| if at < 0.6 { at / 0.6 * 1.25 } else { 1.25 - 0.25 * (at - 0.6) / 0.4 }));
    assert!(events[0].rebounds, "{events:?}");
}

#[test]
fn still_images_and_faint_noise_have_no_events() {
    assert!(events(|_| canvas(WHITE)).is_empty());
    assert!(events(|time| canvas([0.5 + (time * 97.0).sin() * 0.01; 4])).is_empty());
}

#[test]
fn quantile_of_nothing_is_zero() {
    assert_eq!(quantile(&[], 0.9), 0.0);
    assert_eq!(quantile(&[3.0, 1.0, 2.0], 0.5), 2.0);
}

#[test]
fn motion_right_after_a_cut_is_measured_inside_its_own_shot() {
    let samples = samples(60, |time| {
        if time < 1.0 {
            return canvas(WHITE);
        }
        let mut image = canvas([0.1, 0.1, 0.5, 1.0]);
        rect(&mut image, 20.0 + progress(time, 1.0, 0.5) * 150.0, 40.0, 120.0, 100.0, WHITE);
        image
    });
    let cuts = [30];
    let activity = activity(&samples, &cuts, RATE);
    assert!(activity[32] > activity[36] * 0.95, "{} {}", activity[32], activity[36]);
    let events = find(&samples, &activity, &cuts, RATE);
    assert_eq!(events.len(), 1, "{events:?}");
    assert_eq!((events[0].effect, events[0].direction), (Effect::Transforms, Direction::Right));
    assert!(events[0].start >= samples[30].time);
}
