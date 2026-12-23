use super::analysis::{self, Job, Range};
use super::command::cached;
use super::footage::Clip;
use super::measures::Measures;
use super::{profile, sheet};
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

#[test]
#[ignore = "braucht L8_REFERENCE_MEDIA und merkt sich die Vorlagen in L8_REFERENCE_HOST für compare_style"]
fn remembers_every_video_for_a_model() {
    let host = PathBuf::from(std::env::var("L8_REFERENCE_HOST").unwrap());
    let only = std::env::var("L8_REFERENCE_ONLY").unwrap_or_default();
    let cancel = Arc::new(AtomicBool::new(false));
    for video in std::fs::read_dir(std::env::var("L8_REFERENCE_MEDIA").unwrap()).unwrap().map(|entry| entry.unwrap().path()) {
        let name = video.file_stem().unwrap().to_string_lossy().into_owned();
        if name.contains(&only) {
            let reference = cached(&host, &video, None, &Job { cancel: &cancel, progress: &|_| {}, budget: LAB_BUDGET }).unwrap();
            std::fs::write(host.join(format!("{name}.json")), serde_json::to_vec(&reference).unwrap()).unwrap();
        }
    }
}

fn measure(path: &Path) -> Result<Measures, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    let clip = Clip::open(path)?;
    let result = analysis::run(&clip, Range { start: 0.0, end: analysis::MAX_SECONDS }, &Job { cancel: &cancel, progress: &|_| {}, budget: LAB_BUDGET })?;
    Ok(Measures::of(&result))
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
        let checks = wanted.compare(&found);
        println!("## {name}: {} von {} bestanden", checks.iter().filter(|check| check.passed).count(), checks.len());
        for check in &checks {
            println!("{} {}: {} → {}", if check.passed { "ok  " } else { "FEHL" }, check.name, check.wanted, check.found);
        }
    }
}
