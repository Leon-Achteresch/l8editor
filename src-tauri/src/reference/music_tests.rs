use super::*;

fn clicks(bpm: f32, seconds: f32, offset: f32) -> Vec<f32> {
    let period = 60.0 / bpm;
    (0..(seconds * RATE as f32) as usize)
        .map(|index| {
            let time = index as f32 / RATE as f32 - offset;
            let since = time.rem_euclid(period);
            if time < 0.0 { 0.0 } else { (-since * 40.0).exp() * (since * 900.0).sin() * 0.6 }
        })
        .collect()
}

#[test]
fn finds_the_tempo_of_a_click_track() {
    for bpm in [72.0, 90.0, 120.0, 150.0, 174.0] {
        let beat = beat(&clicks(bpm, 12.0, 0.2)).unwrap();
        assert!((beat.bpm - bpm).abs() < 2.0, "{bpm}: {beat:?}");
    }
}

#[test]
fn cuts_on_the_beat_are_counted() {
    let beat = beat(&clicks(120.0, 12.0, 0.2)).unwrap();
    assert_eq!(on_beat(beat, &[0.2, 1.2, 2.7, 5.2]), 1.0);
    assert_eq!(on_beat(beat, &[0.45, 1.45]), 0.0);
}

#[test]
fn silence_short_clips_and_steady_tones_have_no_beat() {
    let tone = |step: f32| -> Vec<f32> { (0..RATE as usize * 10).map(|index| (index as f32 * step).sin() * 0.5).collect() };
    assert_eq!(beat(&vec![0.0; RATE as usize * 10]), None);
    assert_eq!(beat(&clicks(120.0, 2.0, 0.0)), None);
    assert_eq!(beat(&[]), None);
    for step in [0.05, 0.2, 0.7] {
        assert_eq!(beat(&tone(step)), None, "{step}");
    }
}
