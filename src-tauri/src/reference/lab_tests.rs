use super::analysis::{self, Job, Range};
use super::events::Easing;
use super::footage::Clip;
use super::{profile, sheet};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::AtomicBool;
use std::time::{Duration, Instant};

const LAB_BUDGET: Duration = Duration::from_secs(600);

fn setting(name: &str, fallback: u32) -> u32 {
    std::env::var(name).ok().and_then(|value| value.parse().ok()).unwrap_or(fallback)
}

#[test]
#[ignore = "braucht L8_REFERENCE_MEDIA und schreibt nach L8_REFERENCE_OUT"]
fn profiles_every_video_in_the_media_folder() {
    let media = PathBuf::from(std::env::var("L8_REFERENCE_MEDIA").unwrap());
    let out = PathBuf::from(std::env::var("L8_REFERENCE_OUT").unwrap());
    let only = std::env::var("L8_REFERENCE_ONLY").unwrap_or_default();
    let (count, side) = (setting("L8_REFERENCE_IMAGES", 9) as usize, setting("L8_REFERENCE_SIDE", 256));
    std::fs::create_dir_all(&out).unwrap();
    let mut videos: Vec<PathBuf> = std::fs::read_dir(media).unwrap().map(|entry| entry.unwrap().path()).collect();
    videos.sort();
    let cancel = Arc::new(AtomicBool::new(false));
    for video in videos.iter().filter(|video| video.to_string_lossy().contains(&only)) {
        let name = video.file_stem().unwrap().to_string_lossy().into_owned();
        let began = Instant::now();
        let clip = match Clip::open(video) {
            Ok(clip) => clip,
            Err(error) => {
                println!("## {name}: {error} ({:?})", began.elapsed());
                continue;
            }
        };
        let opened = began.elapsed();
        let result = match analysis::run(&clip, Range { start: 0.0, end: analysis::MAX_SECONDS }, &Job { cancel: &cancel, progress: &|_| {}, budget: LAB_BUDGET }) {
            Ok(result) => result,
            Err(error) => {
                println!("## {name}: {error} ({:?})", began.elapsed());
                continue;
            }
        };
        let analysed = began.elapsed();
        let keys = analysis::key_images(&result, count);
        let (keys, frames) = analysis::images(&clip, &keys, side, &cancel).unwrap();
        let sheet = sheet::compose(&frames, side);
        let (width, height) = (sheet.width, sheet.height);
        let jpeg = sheet.jpeg().unwrap();
        let text = format!("{}\n{}", profile::text(&result), profile::caption(&result, &keys));
        println!(
            "## {name}: {} Bilder, öffnen {opened:.1?}, Analyse {analysed:.1?}, gesamt {:.1?}, Bogen {width}x{height} {} KB, Text {} Zeichen\n{text}\n",
            result.samples.len(),
            began.elapsed(),
            jpeg.len() / 1024,
            text.chars().count()
        );
        std::fs::write(out.join(format!("{name}-{count}x{side}.jpg")), jpeg).unwrap();
        std::fs::write(out.join(format!("{name}.txt")), text).unwrap();
        if std::env::var_os("L8_REFERENCE_EVENTS").is_some() {
            for event in &result.events {
                println!("{event:?}");
            }
        }
    }
}

struct Measures {
    size: (u32, u32),
    seconds: f64,
    per_second: f64,
    typical: f64,
    moving: f64,
    shot: Option<f64>,
    easings: Vec<Easing>,
    brightness: f64,
    saturation: f64,
    ground: f64,
}

fn measure(path: &Path) -> Result<Measures, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    let clip = Clip::open(path)?;
    let result = analysis::run(&clip, Range { start: 0.0, end: analysis::MAX_SECONDS }, &Job { cancel: &cancel, progress: &|_| {}, budget: LAB_BUDGET })?;
    let seconds = result.range.seconds().max(0.1);
    let mut lengths: Vec<f64> = result.events.iter().filter(|event| !event.is_long()).map(|event| event.seconds()).collect();
    lengths.sort_by(f64::total_cmp);
    let mut counts: BTreeMap<Easing, usize> = BTreeMap::new();
    for event in &result.events {
        *counts.entry(event.easing).or_default() += 1;
    }
    let mut easings: Vec<(Easing, usize)> = counts.into_iter().collect();
    easings.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
    let frames = result.samples.len().max(1) as f64;
    let mean = |values: &mut dyn Iterator<Item = f32>| f64::from(values.sum::<f32>()) / frames;
    Ok(Measures {
        size: result.size,
        seconds,
        per_second: result.events.len() as f64 / seconds,
        typical: lengths.get(lengths.len() / 2).copied().unwrap_or(0.0),
        moving: result.activity.iter().filter(|activity| **activity >= result.limit).count() as f64 / frames,
        shot: (!result.cuts.is_empty()).then(|| seconds / (result.cuts.len() + 1) as f64),
        easings: easings.into_iter().map(|(easing, _)| easing).collect(),
        brightness: mean(&mut result.samples.iter().map(|sample| sample.brightness)),
        saturation: mean(&mut result.samples.iter().map(|sample| sample.saturation)),
        ground: result.swatches.first().map_or(0.0, |swatch| f64::from(swatch.share)),
    })
}

fn near(wanted: f64, found: f64, share: f64) -> bool {
    (found - wanted).abs() <= wanted.abs() * share
}

fn level(value: f64, limits: [f64; 2]) -> usize {
    limits.iter().filter(|limit| value >= **limit).count()
}

#[test]
#[ignore = "braucht L8_REFERENCE_MEDIA und gleichnamige Ergebnisse in L8_REFERENCE_RESULTS"]
fn compares_every_result_with_its_reference() {
    let media = PathBuf::from(std::env::var("L8_REFERENCE_MEDIA").unwrap());
    let results = PathBuf::from(std::env::var("L8_REFERENCE_RESULTS").unwrap());
    let only = std::env::var("L8_REFERENCE_ONLY").unwrap_or_default();
    let mut references: Vec<PathBuf> = std::fs::read_dir(media).unwrap().map(|entry| entry.unwrap().path()).collect();
    references.sort();
    for reference in references {
        let name = reference.file_stem().unwrap().to_string_lossy().into_owned();
        let result = results.join(format!("{name}.mp4"));
        if !result.is_file() || !name.contains(&only) {
            continue;
        }
        let (wanted, found) = (measure(&reference).unwrap(), measure(&result).unwrap());
        let ratio = |size: (u32, u32)| f64::from(size.0) / f64::from(size.1);
        let checks = [
            ("Format", near(ratio(wanted.size), ratio(found.size), 0.02) && found.seconds <= wanted.seconds + 0.1, format!("{:?} {:.1}s → {:?} {:.1}s", wanted.size, wanted.seconds, found.size, found.seconds)),
            ("Animationen je Sekunde", near(wanted.per_second, found.per_second, 0.4), format!("{:.2} → {:.2}", wanted.per_second, found.per_second)),
            ("Typische Dauer", near(wanted.typical, found.typical, 0.4), format!("{:.2} → {:.2}", wanted.typical, found.typical)),
            ("Ruhe", (wanted.moving - found.moving).abs() <= 0.25, format!("{:.2} → {:.2}", wanted.moving, found.moving)),
            (
                "Schnitt",
                match (wanted.shot, found.shot) {
                    (Some(wanted), Some(found)) => near(wanted, found, 0.4),
                    (None, None) => true,
                    _ => false,
                },
                format!("{:?} → {:?}", wanted.shot, found.shot),
            ),
            ("Beschleunigung", wanted.easings.first().is_none_or(|easing| found.easings.iter().take(2).any(|other| other == easing)), format!("{:?} → {:?}", wanted.easings, found.easings)),
            ("Helligkeit", level(wanted.brightness, [0.25, 0.6]) == level(found.brightness, [0.25, 0.6]), format!("{:.2} → {:.2}", wanted.brightness, found.brightness)),
            ("Sättigung", level(wanted.saturation, [0.06, 0.3]) == level(found.saturation, [0.06, 0.3]), format!("{:.2} → {:.2}", wanted.saturation, found.saturation)),
            ("Grundfläche", (wanted.ground - found.ground).abs() <= 0.25, format!("{:.2} → {:.2}", wanted.ground, found.ground)),
        ];
        println!("## {name}: {} von {} bestanden", checks.iter().filter(|(_, passed, _)| *passed).count(), checks.len());
        for (label, passed, detail) in &checks {
            println!("{} {label}: {detail}", if *passed { "ok  " } else { "FEHL" });
        }
    }
}
