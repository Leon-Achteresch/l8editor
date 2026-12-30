use super::*;
use std::time::Instant;

fn wav(seconds: f64) -> Vec<u8> {
    let samples = (seconds * RATE as f64) as usize;
    let mut bytes = b"RIFF".to_vec();
    bytes.extend((36 + samples as u32 * 2).to_le_bytes());
    bytes.extend(b"WAVEfmt ");
    bytes.extend(16u32.to_le_bytes());
    bytes.extend([1u16, 1].map(u16::to_le_bytes).concat());
    bytes.extend([RATE as u32, RATE as u32 * 2].map(u32::to_le_bytes).concat());
    bytes.extend([2u16, 16].map(u16::to_le_bytes).concat());
    bytes.extend(b"data");
    bytes.extend((samples as u32 * 2).to_le_bytes());
    bytes.extend((0..samples).flat_map(|at| (((at as f64 * 0.2).sin() * 9_000.0) as i16).to_le_bytes()));
    bytes
}

fn ears(models: &Path) -> Ears {
    Ears { models: Some(models.to_path_buf()), model: "whisper-small".into() }
}

fn files(folder: &Path) -> usize {
    std::fs::read_dir(folder).map_or(0, |entries| entries.count())
}

fn speech(language: Option<&str>, duration: f64) -> Speech {
    Speech { language: language.map(Into::into), duration, ..Speech::default() }
}

#[test]
fn a_missing_model_is_named_and_leaves_no_recording_behind() {
    let place = tempfile::tempdir().unwrap();
    let folder = place.path().join(FOLDER);
    let error = recognise(&folder, &wav(1.0), ears(&place.path().join("models")), Some("de"), &AtomicBool::new(false)).unwrap_err();
    assert_eq!(error, NO_MODEL);
    assert_eq!(files(&folder), 0);
}

#[test]
fn an_unreadable_recording_is_deleted_as_well() {
    let place = tempfile::tempdir().unwrap();
    let folder = place.path().join(FOLDER);
    let mut broken = wav(0.1);
    broken[12..].fill(0);
    assert!(recognise(&folder, &broken, ears(place.path()), None, &AtomicBool::new(false)).is_err());
    assert_eq!(files(&folder), 0);
}

#[test]
fn the_recording_exists_only_as_long_as_it_is_needed() {
    let place = tempfile::tempdir().unwrap();
    let file = keep(place.path(), &wav(0.1)).unwrap();
    assert!(file.exists() && files(place.path()) == 1);
    drop(file);
    assert_eq!(files(place.path()), 0);
}

#[test]
fn leftovers_of_a_crash_are_removed_at_the_next_start() {
    let place = tempfile::tempdir().unwrap();
    let folder = place.path().join(FOLDER);
    std::fs::create_dir_all(&folder).unwrap();
    std::fs::write(folder.join("alt.wav"), wav(0.1)).unwrap();
    remove_leftovers(&folder);
    assert!(!folder.exists());
    remove_leftovers(&folder);
}

#[test]
fn only_short_wave_recordings_are_accepted() {
    assert!(check(&wav(1.0)).is_ok());
    assert!(check(&wav(300.0)).is_ok());
    assert_eq!(check(&wav(306.0)).unwrap_err(), TOO_LONG);
    assert_eq!(check(b"RIFF").unwrap_err(), INVALID);
    assert_eq!(check(&[0; 100]).unwrap_err(), INVALID);
}

#[test]
fn the_language_of_the_app_decides_only_for_short_unclear_recordings() {
    assert!(is_sure(&speech(Some("de"), 2.0), "de"));
    assert!(is_sure(&speech(Some("en"), 2.0), "de"));
    assert!(is_sure(&speech(None, 2.0), "de"));
    assert!(is_sure(&speech(Some("tr"), 20.0), "de"));
    assert!(!is_sure(&speech(Some("nl"), 2.0), "de"));
    assert_eq!(language("de-DE").as_deref(), Some("de"));
    assert_eq!(language("../x"), None);
}

fn real_speech() -> Option<(PathBuf, Vec<u8>)> {
    let (models, sample) = (std::env::var_os("L8EDITOR_SPEECH_MODELS")?, std::env::var_os("L8EDITOR_SPEECH_WAV")?);
    Some((models.into(), std::fs::read(sample).unwrap()))
}

fn timed(folder: &Path, bytes: &[u8], models: &Path) -> String {
    let started = Instant::now();
    let heard = recognise(folder, bytes, ears(models), Some("de"), &AtomicBool::new(false)).unwrap();
    println!("{:.2} s for {:.1} s: {heard}", started.elapsed().as_secs_f64(), (bytes.len() - HEADER_BYTES) as f64 / (RATE * 2) as f64);
    assert!(heard.split_whitespace().count() > 5);
    assert_eq!(files(folder), 0);
    heard
}

#[test]
fn german_speech_becomes_the_same_text_with_a_model_that_is_already_loaded() {
    let Some((models, bytes)) = real_speech() else { return };
    let place = tempfile::tempdir().unwrap();
    let first = timed(place.path(), &bytes, &models);
    assert_eq!(timed(place.path(), &bytes, &models), first);
}

#[test]
fn a_model_loaded_while_the_user_speaks_is_ready_at_the_end() {
    let Some((models, bytes)) = real_speech() else { return };
    let place = tempfile::tempdir().unwrap();
    let mut session = l8engine_host::session();
    session.models_dir = Some(models.clone());
    let started = Instant::now();
    session.speech_preparation().unwrap()();
    println!("prepared in {:.2} s", started.elapsed().as_secs_f64());
    timed(place.path(), &bytes, &models);
}

#[test]
fn a_running_recognition_stops_when_asked() {
    let Some((models, bytes)) = real_speech() else { return };
    let place = tempfile::tempdir().unwrap();
    let stopped = Arc::new(AtomicBool::new(false));
    let (flag, folder) = (stopped.clone(), place.path().to_path_buf());
    let run = std::thread::spawn(move || recognise(&folder, &bytes, ears(&models), None, &flag));
    std::thread::sleep(Duration::from_millis(300));
    let asked = Instant::now();
    stopped.store(true, Ordering::Relaxed);
    assert_eq!(run.join().unwrap().unwrap_err(), STOPPED);
    println!("stopped after {:.1} s", asked.elapsed().as_secs_f64());
    assert_eq!(files(place.path()), 0);
}
