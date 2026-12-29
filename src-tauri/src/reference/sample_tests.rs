use super::super::scene_tests::{RED, WHITE, canvas, rect, samples};
use super::*;

#[test]
fn a_shape_on_a_ground_is_measured_as_content() {
    let mut image = canvas(WHITE);
    rect(&mut image, 0.0, 0.0, 107.0, 60.0, RED);
    let sample = Look::of(0.0, &image).sample;
    assert_eq!(super::palette::hex(sample.background), "#FFFFFF");
    assert!((sample.content - 1.0 / 9.0).abs() < 0.02, "{}", sample.content);
    assert!(sample.cells[0] > 0.9, "{:?}", sample.cells);
}

#[test]
fn a_scene_change_scores_as_a_break_and_a_repeat_does_not() {
    let samples = samples(3, |time| if time < 0.05 { canvas(WHITE) } else { canvas([0.1, 0.1, 0.5, 1.0]) });
    assert_eq!((samples[1].change, samples[1].break_score), (0.0, 0.0));
    assert!(samples[2].break_score > 0.25, "{}", samples[2].break_score);
}

#[test]
fn motion_points_where_the_shape_goes() {
    let samples = samples(4, |time| {
        let mut image = canvas(WHITE);
        rect(&mut image, 100.0, 40.0 + time * 300.0, 60.0, 60.0, RED);
        image
    });
    let [x, y] = samples[2].shift;
    assert!(y > 0.0 && y > x.abs() * 2.0, "{x} {y}");
}
