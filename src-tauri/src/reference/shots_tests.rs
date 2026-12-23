use super::super::scene_tests::{WHITE, canvas, progress, rect, samples};
use super::*;

const CORAL: [f32; 4] = [0.92, 0.33, 0.31, 1.0];
const GREEN: [f32; 4] = [0.09, 0.6, 0.24, 1.0];

#[test]
fn grounds_of_the_same_brightness_still_make_a_cut() {
    let samples = samples(60, |time| {
        let mut image = canvas(if time < 1.0 { CORAL } else { GREEN });
        rect(&mut image, 140.0, 70.0, 40.0, 40.0, WHITE);
        image
    });
    assert_eq!(cuts(&samples), [30]);
}

#[test]
fn a_ground_that_fades_or_slides_is_no_cut() {
    let fading = samples(60, |time| {
        let share = progress(time, 0.5, 0.6);
        canvas(std::array::from_fn(|channel| CORAL[channel] + (GREEN[channel] - CORAL[channel]) * share))
    });
    let sliding = samples(60, |time| {
        let mut image = canvas(CORAL);
        rect(&mut image, 0.0, 0.0, 320.0 * progress(time, 0.5, 0.6), 180.0, GREEN);
        image
    });
    assert_eq!((cuts(&fading).len(), cuts(&sliding).len()), (0, 0));
}

#[test]
fn a_change_in_the_last_frame_opens_no_shot() {
    let samples = samples(60, |time| canvas(if time < 59.0 / 30.0 - 0.01 { CORAL } else { GREEN }));
    assert_eq!(cuts(&samples), [] as [usize; 0]);
}
