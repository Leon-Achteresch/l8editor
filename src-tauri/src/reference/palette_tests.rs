use super::super::scene_tests::{RED, WHITE, canvas, rect};
use super::*;

fn colors(image: &Image) -> Histogram {
    let mut histogram = Histogram::default();
    histogram.add(image);
    histogram
}

#[test]
fn flat_colors_come_back_with_their_share() {
    let mut image = canvas(WHITE);
    rect(&mut image, 0.0, 0.0, 80.0, 180.0, RED);
    let swatches = colors(&image).swatches();
    assert_eq!(swatches.iter().map(|swatch| swatch.hex.as_str()).collect::<Vec<_>>(), ["#FFFFFF", "#E61A1A"]);
    assert!((swatches[1].share - 0.25).abs() < 0.01, "{swatches:?}");
}

#[test]
fn shares_and_colors_stay_exact_over_a_whole_minute() {
    let mut image = canvas([0.2, 0.4, 0.8, 1.0]);
    rect(&mut image, 0.0, 0.0, 80.0, 180.0, RED);
    let mut histogram = Histogram::default();
    for _ in 0..500 {
        histogram.add(&image);
    }
    let swatches = histogram.swatches();
    assert_eq!(swatches.iter().map(|swatch| swatch.hex.as_str()).collect::<Vec<_>>(), ["#3366CC", "#E61A1A"]);
    assert!((swatches[0].share - 0.75).abs() < 0.01, "{swatches:?}");
    assert_eq!(histogram.tones(), 2);
}

#[test]
fn close_tones_merge_into_one_color() {
    let mut image = canvas([0.2, 0.4, 0.8, 1.0]);
    rect(&mut image, 0.0, 0.0, 160.0, 180.0, [0.22, 0.42, 0.82, 1.0]);
    assert_eq!(colors(&image).swatches().len(), 1);
}

#[test]
fn a_small_accent_survives_many_greys() {
    let mut image = canvas(WHITE);
    for step in 0..10 {
        let grey = step as f32 / 10.0;
        rect(&mut image, step as f32 * 30.0, 0.0, 30.0, 180.0, [grey, grey, grey, 1.0]);
    }
    rect(&mut image, 0.0, 0.0, 40.0, 40.0, RED);
    assert!(colors(&image).swatches().iter().any(|swatch| swatch.chroma > 0.1));
}

#[test]
fn values_outside_the_range_stay_valid_hex() {
    assert_eq!(hex(opaque([1.7, -0.2, 0.5, 1.0])), "#FF0080");
}
