use super::super::analysis::Range;
use super::super::events;
use super::super::music::Beat;
use super::super::palette::Swatch;
use super::super::scene_tests::{RATE, RED, WHITE, canvas, progress, rect, samples};
use super::*;

fn analysis(cuts: Vec<f64>, still: bool) -> Analysis {
    let samples = samples(60, |time| {
        let mut image = canvas(WHITE);
        rect(&mut image, 20.0 + 200.0 * (1.0 - (1.0 - progress(time, 0.5, 0.8)).powi(3)), 60.0, 60.0, 60.0, RED);
        image
    });
    let activity = events::activity(&samples, &[], RATE);
    Analysis {
        size: (1920, 1080),
        frame_rate: 30_000.0 / 1001.0,
        duration: 2.0,
        range: Range { start: 0.0, end: 2.0 },
        rate: RATE,
        still,
        complete: true,
        limit: events::threshold(&activity),
        events: events::find(&samples, &activity, &[], RATE),
        samples,
        activity,
        cuts,
        swatches: vec![Swatch { hex: "#FFFFFF".into(), share: 0.9, chroma: 0.0 }],
        tones: 2,
        silent: false,
        beat: Some(Beat { bpm: 120.0, offset: 0.0 }),
    }
}

fn written(analysis: &Analysis) -> String {
    let keys = KeyImages { overview: vec![0.1, 1.9], sequence: vec![0.6, 0.8, 1.0] };
    format!("{}\n{}", text(analysis), caption(analysis, &keys))
}

#[test]
fn the_profile_names_format_tempo_easing_color_and_images() {
    let text = written(&analysis(vec![], false));
    for part in [
        "1920×1080 quer, 29,97 Bilder/s, ausgewertet 0,0–2,00 s von 2,00 s",
        "keine harten Schnitte",
        "schnell los und weich abgebremst (easyEaseIn) 100 %",
        "nach rechts 100 %",
        "#FFFFFF 90 %",
        "Takt etwa 120 BPM",
        "Zielwerte: 0,50 Phasen je Sekunde, typisch 0,63 s lang, 32 % der Zeit in Bewegung, kein harter Schnitt",
        "Phasen (Anfang+Dauer in s): 0,4+0,6",
        "Passende Bewegungen (motion.apply): add_keyframe auf transform/position; ease snappy und duration etwa 1,58 s, Beginn",
        "Bilder 1–2 bei 0,1 · 1,9 s; eine typische Bewegung im Ablauf, Bilder 3–5 bei 0,60 · 0,80 · 1,00 s",
    ] {
        assert!(text.contains(part), "{part} fehlt in\n{text}");
    }
}

#[test]
fn many_cuts_are_listed_shortened() {
    let text = written(&analysis((1..40).map(|cut| f64::from(cut) * 0.05).collect(), false));
    assert!(text.contains("39 harte Schnitte") && text.contains("und 15 weitere") && text.contains("Rhythmus gleichmäßig"), "{text}");
}

#[test]
fn a_still_image_claims_no_motion_or_sound() {
    let text = written(&analysis(vec![], true));
    assert!(text.contains("Standbild") && !text.contains("Schnitt") && !text.contains("Ton:"), "{text}");
}

#[test]
fn one_long_phase_is_not_called_a_switch() {
    let mut flowing = analysis(vec![], false);
    flowing.events[0].end = flowing.events[0].start + 4.0;
    let text = written(&flowing);
    assert!(text.contains("alle lang und durchgehend") && !text.contains("0,00 s") && !text.contains("Umschaltungen"), "{text}");
}

#[test]
fn a_slow_drift_is_not_called_still() {
    let mut drifting = analysis(vec![], false);
    drifting.activity = vec![0.006; drifting.activity.len()];
    drifting.limit = 0.012;
    drifting.events.clear();
    let text = written(&drifting);
    assert!(text.contains("keine abgegrenzten Phasen; dazu verändert sich das Bild 100 % der Zeit langsam"), "{text}");
}
