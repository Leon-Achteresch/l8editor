use super::native::cache_key;
use crate::Session;
use crate::config::{ConfigStore, DirConfig};
use crate::render::{FootageSource, Image};
use l8engine_project::{Footage, FootageKind, ItemId, ItemKind};
use l8engine_segment::{Task, companions, models};
use l8engine_time::Tick;
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::sync::Arc;

struct Sound(Vec<f32>);

impl FootageSource for Sound {
    fn frame(&self, _: ItemId, _: &Footage, _: Tick) -> Option<Arc<Image>> {
        None
    }

    fn audio(&self, _: ItemId, _: &Footage, start: Tick, frames: usize, rate: u32) -> Option<Vec<f32>> {
        let first = start.to_units_floor(i64::from(rate)) as usize;
        Some((first..first + frames).flat_map(|i| [self.0.get(i).copied().unwrap_or(0.0); 2]).collect())
    }
}

fn session(folder: &Path, sound: Vec<f32>, has_audio: bool) -> (Session, u64) {
    let store: Arc<dyn ConfigStore> = Arc::new(DirConfig::new(folder.join("config")));
    let mut s = Session { config: Some(store), models_dir: Some(folder.join("models")), ..Session::new() };
    s.prefs.disk.media_cache_folder = folder.join("cache").to_string_lossy().into_owned();
    let duration = Tick::from_seconds_f64(sound.len() as f64 / 16_000.0);
    s.footage = Arc::new(Sound(sound));
    let file = folder.join("talk.wav");
    std::fs::write(&file, "RIFF").unwrap();
    let media = Footage { kind: FootageKind::Audio, has_audio, duration, path: file.to_string_lossy().into_owned(), ..Default::default() };
    let item = Arc::make_mut(&mut s.project).add_item("Talk", l8engine_color::Label::SeaFoam, None, ItemKind::Footage(media));
    (s, item.0)
}

fn failure(s: &mut Session, params: Value) -> String {
    s.execute_checked("speech.transcribe", params).unwrap_err().to_string()
}

#[test]
fn a_missing_model_names_the_command_and_the_size() {
    let dir = tempfile::tempdir().unwrap();
    let (mut s, item) = session(dir.path(), vec![0.0; 16_000], true);
    let error = failure(&mut s, json!({"item": item, "wait": true}));
    assert!(error.contains(r#"speech.model.download {"id": "whisper-small"} (966 MB)"#) && error.contains("whisper-base"), "{error}");
    assert!(s.tasks.is_empty());
}

#[test]
fn a_missing_file_is_named_instead_of_silence() {
    let dir = tempfile::tempdir().unwrap();
    let (mut s, item) = session(dir.path(), vec![0.0; 16_000], true);
    let inner = s.execute_checked("comp.new", json!({"name": "Innen", "duration": 1})).unwrap()["comp"].clone();
    s.execute_checked("layer.addItem", json!({"item": item, "time": 0})).unwrap();
    let outer = s.execute_checked("comp.new", json!({"name": "Aussen", "duration": 1})).unwrap()["comp"].clone();
    s.execute_checked("layer.addItem", json!({"item": inner, "time": 0})).unwrap();
    assert!(failure(&mut s, json!({"comp": outer})).contains("no speech model"));
    std::fs::remove_file(dir.path().join("talk.wav")).unwrap();
    for params in [json!({"item": item}), json!({"comp": inner}), json!({"comp": outer})] {
        let error = failure(&mut s, params);
        assert!(error.ends_with("missing media: Talk"), "{error}");
    }
}

#[test]
fn targets_without_sound_are_refused() {
    let dir = tempfile::tempdir().unwrap();
    let (mut s, item) = session(dir.path(), vec![0.0; 16_000], false);
    assert!(failure(&mut s, json!({"item": item})).contains("no sound"));
    assert!(failure(&mut s, json!({"item": 999})).contains("no item 999"));
    assert!(failure(&mut s, json!({"item": "Talk"})).contains("item: the id"));
    let comp = s.execute_checked("comp.new", json!({"duration": 2})).unwrap()["comp"].clone();
    for params in [json!({"comp": comp}), json!({"item": comp}), json!({})] {
        assert!(failure(&mut s, params).contains("no audio"));
    }
}

#[test]
fn the_key_follows_sound_model_and_language() {
    let keys = [
        cache_key(&[1, 2, 3], "whisper-base", None),
        cache_key(&[1, 2, 4], "whisper-base", None),
        cache_key(&[1, 2, 3], "whisper-small", None),
        cache_key(&[1, 2, 3], "whisper-base", Some("de")),
    ];
    assert_eq!(keys.iter().collect::<std::collections::BTreeSet<_>>().len(), 4);
    assert_eq!(cache_key(&[1, 2, 3], "whisper-base", None), keys[0]);
}

#[test]
fn speech_models_are_listed_chosen_and_removed() {
    let dir = tempfile::tempdir().unwrap();
    let (mut s, _) = session(dir.path(), vec![], true);
    let folder = dir.path().join("models");
    std::fs::create_dir_all(&folder).unwrap();
    let row = |s: &mut Session, id: &str| {
        let list = s.execute_checked("speech.models", json!({})).unwrap();
        list["models"].as_array().unwrap().iter().find(|m| m["id"] == id).unwrap().clone()
    };
    assert_eq!((row(&mut s, "whisper-small")["selected"].clone(), row(&mut s, "whisper-small")["installed"].clone()), (json!(true), json!(false)));
    let base = models(Task::Speech).next().unwrap();
    let place = |name: &str, size: u64| std::fs::File::create(folder.join(name)).unwrap().set_len(size).unwrap();
    place(base.file_name, base.size);
    assert_eq!(row(&mut s, base.id)["installed"], false);
    companions(base.id).iter().for_each(|c| place(c.file_name, c.size));
    assert_eq!((row(&mut s, base.id)["installed"].clone(), row(&mut s, base.id)["active"].clone()), (json!(true), json!(true)));
    for id in ["classical", "mobilesam"] {
        assert!(s.execute_checked("speech.model.select", json!({"id": id})).is_err());
    }
    s.execute_checked("speech.model.select", json!({"id": base.id})).unwrap();
    assert_eq!((row(&mut s, base.id)["selected"].clone(), s.prefs.speech.model.as_str()), (json!(true), base.id));
    assert_eq!(s.execute_checked("speech.model.remove", json!({"id": base.id})).unwrap()["removed"], true);
    assert_eq!(std::fs::read_dir(&folder).unwrap().count(), 0);
}

fn installed(folder: &Path) -> Option<Vec<f32>> {
    let source = PathBuf::from(std::env::var_os("L8ENGINE_WHISPER_BASE")?);
    let models_folder = folder.join("models");
    std::fs::create_dir_all(&models_folder).unwrap();
    let base = models(Task::Speech).next().unwrap();
    let [vocabulary, settings] = companions(base.id) else { panic!("no companions") };
    for (from, to) in [("model.safetensors", base.file_name), ("vocab.json", vocabulary.file_name), ("generation_config.json", settings.file_name)] {
        std::fs::copy(source.join(from), models_folder.join(to)).unwrap();
    }
    let wav = std::fs::read(std::env::var_os("L8ENGINE_SPEECH_WAV")?).unwrap();
    Some(wav[44..].as_chunks().0.iter().map(|b| f32::from(i16::from_le_bytes(*b)) / 32768.0).collect())
}

/// `L8ENGINE_WHISPER_BASE` = a folder with the Hugging Face files, `L8ENGINE_SPEECH_WAV` = 16 kHz mono speech.
#[test]
fn speech_becomes_words_in_item_and_composition_time_and_is_remembered() {
    let dir = tempfile::tempdir().unwrap();
    let Some(sound) = installed(dir.path()) else { return };
    let (mut s, item) = session(dir.path(), sound, true);
    let first = s.execute_checked("speech.transcribe", json!({"item": item, "wait": true})).unwrap();
    let words = |r: &Value| r["segments"].as_array().unwrap().iter().flat_map(|s| s["words"].as_array().unwrap().clone()).collect::<Vec<_>>();
    let heard = words(&first);
    assert!(!heard.is_empty() && first["model"] == "whisper-base", "{first}");
    assert!(heard.iter().is_sorted_by(|a, b| a["end"].as_f64() <= b["start"].as_f64()));
    s.execute_checked("comp.new", json!({"duration": 9, "frameRate": 25})).unwrap();
    s.execute_checked("layer.addItem", json!({"item": item, "time": 2})).unwrap();
    let later = words(&s.execute_checked("speech.transcribe", json!({"wait": true})).unwrap());
    let shift = later[0]["start"].as_f64().unwrap() - heard[0]["start"].as_f64().unwrap();
    assert!((shift - 2.0).abs() < 0.05, "{shift}");
    super::release(true, None);
    std::fs::write(dir.path().join("models/whisper-base.safetensors"), vec![0; 8]).unwrap();
    std::fs::File::options().write(true).open(dir.path().join("models/whisper-base.safetensors")).unwrap().set_len(290_403_936).unwrap();
    assert_eq!(s.execute_checked("speech.transcribe", json!({"item": item, "wait": true})).unwrap(), first);
    assert!(s.execute_checked("speech.transcribe", json!({"item": item, "wait": true, "language": "fr"})).is_err());
    assert!(failure(&mut s, json!({"item": item, "language": "klingon"})).contains("language"));
}

#[test]
fn a_running_transcription_reports_progress_and_stops_when_cancelled() {
    let dir = tempfile::tempdir().unwrap();
    let Some(sound) = installed(dir.path()) else { return };
    let (mut s, item) = session(dir.path(), sound.repeat(40), true);
    let started = s.execute_checked("speech.transcribe", json!({"item": item})).unwrap();
    let progress = |s: &Session| s.jobs().first().and_then(|job| job.fraction).unwrap_or(0.0);
    let waited = std::time::Instant::now();
    while progress(&s) <= 0.05 {
        assert!(waited.elapsed().as_secs() < 60, "no progress");
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
    let asked = std::time::Instant::now();
    assert!(s.cancel_job(started["job"].as_str().unwrap()));
    s.wait_jobs();
    assert!(asked.elapsed().as_secs_f64() < 2.0, "{:?}", asked.elapsed());
    assert_eq!(s.job_log.last().map(|job| job.status.as_str()), Some("cancelled"));
    assert!(!dir.path().join("cache/Transcripts").exists());
}
