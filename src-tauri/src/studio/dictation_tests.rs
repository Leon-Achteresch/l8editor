use super::*;
use l8engine_engine::Session;
use std::path::PathBuf;
use std::time::{Duration, Instant};

fn wav(seconds: usize) -> Vec<u8> {
    let bytes = seconds * RATE * 2;
    let size = |bytes: usize| (bytes as u32).to_le_bytes();
    [b"RIFF".as_slice(), &size(36 + bytes), &HEADER.concat(), &size(bytes), &1_000i16.to_le_bytes().repeat(seconds * RATE)].concat()
}

#[test]
fn only_short_recordings_in_the_agreed_format_are_accepted() {
    assert_eq!(samples(&wav(1)).unwrap(), vec![1_000; RATE]);
    assert!(samples(&wav(300)).is_ok());
    assert_eq!(samples(&wav(306)).unwrap_err(), TOO_LONG);
    let mut fast = wav(1);
    fast[24..28].copy_from_slice(&48_000u32.to_le_bytes());
    for broken in [&b"RIFF"[..], &[0; 100], &wav(1)[..HEADER_BYTES], &fast] {
        assert_eq!(samples(broken).unwrap_err(), INVALID);
    }
}

#[test]
fn the_language_of_the_app_decides_only_for_short_unclear_recordings() {
    assert!(is_sure(Some("de"), 2.0, "de"));
    assert!(is_sure(Some("en"), 2.0, "de"));
    assert!(is_sure(None, 2.0, "de"));
    assert!(is_sure(Some("tr"), 20.0, "de"));
    assert!(!is_sure(Some("nl"), 2.0, "de"));
    assert_eq!(language("de-DE").as_deref(), Some("de"));
    assert_eq!(language("../x"), None);
}

#[test]
fn a_missing_model_is_noticed_before_anything_is_recognised() {
    let place = tempfile::tempdir().unwrap();
    let session = Session { models_dir: Some(place.path().into()), ..Session::new() };
    assert!(session.speech().is_none());
}

fn real_speech() -> Option<(SpeechModel, Vec<i16>)> {
    let (models, sample) = (std::env::var_os("L8EDITOR_SPEECH_MODELS")?, std::env::var_os("L8EDITOR_SPEECH_WAV")?);
    crate::system_limits::use_in_engine();
    let session = Session { models_dir: Some(PathBuf::from(models)), ..Session::new() };
    Some((session.speech().unwrap(), samples(&std::fs::read(sample).unwrap()).unwrap()))
}

#[test]
fn german_speech_becomes_the_same_text_with_a_model_that_is_already_loaded() {
    let Some((model, sound)) = real_speech() else { return };
    let timed = |work: &dyn Fn() -> String| {
        let started = Instant::now();
        let result = work();
        println!("{:.2} s: {result}", started.elapsed().as_secs_f64());
        result
    };
    let hear = || recognise(&model, &sound, Some("de"), &AtomicBool::new(false)).unwrap();
    timed(&|| model.prepare().map(|()| "prepared".into()).unwrap());
    let first = timed(&hear);
    assert_eq!(timed(&hear), first);
    assert!(first.split_whitespace().count() > 5);
}

#[test]
fn a_running_recognition_stops_when_asked() {
    let Some((model, sound)) = real_speech() else { return };
    let stopped = Arc::new(AtomicBool::new(false));
    let flag = stopped.clone();
    let run = std::thread::spawn(move || recognise(&model, &sound, None, &flag));
    std::thread::sleep(Duration::from_millis(300));
    let asked = Instant::now();
    stopped.store(true, Ordering::Relaxed);
    assert!(run.join().unwrap().is_err());
    println!("stopped after {:.1} s", asked.elapsed().as_secs_f64());
}
