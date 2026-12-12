use crate::Session;
use crate::render::{FootageSource, Image};
use l8engine_project::{Footage, FootageKind, ItemId, ItemKind};
use l8engine_time::Tick;
use serde_json::{Value, json};
use std::sync::Arc;

struct Samples;

impl FootageSource for Samples {
    fn frame(&self, _: ItemId, _: &Footage, _: Tick) -> Option<Arc<Image>> {
        None
    }

    fn audio(&self, _: ItemId, _: &Footage, _: Tick, frames: usize, _: u32) -> Option<Vec<f32>> {
        Some((0..frames).flat_map(|_| [0.5, -0.25]).collect())
    }
}

fn run(s: &mut Session, command: &str, params: Value) -> Value {
    s.execute_checked(command, params).unwrap()
}

fn session(with_audio: bool) -> (Session, u64) {
    let mut s = Session::new();
    s.footage = Arc::new(Samples);
    let comp = run(&mut s, "comp.new", json!({"name":"Talk","duration":3,"frameRate":25}))["comp"].as_u64().unwrap();
    if with_audio {
        let audio = Footage { kind: FootageKind::Audio, has_audio: true, duration: Tick::from_seconds_f64(6.0), path: "talk.wav".into(), ..Default::default() };
        let item = Arc::make_mut(&mut s.project).add_item("Talk", l8engine_color::Label::SeaFoam, None, ItemKind::Footage(audio));
        run(&mut s, "layer.addItem", json!({"item":item.0,"time":1,"out":2}));
    }
    (s, comp)
}

fn sample_at(wav: &[u8], second: f64) -> i16 {
    let at = 44 + 2 * (second * 16_000.0) as usize;
    i16::from_le_bytes([wav[at], wav[at + 1]])
}

#[test]
fn writes_a_16k_mono_wav_of_the_whole_composition() {
    let (mut s, comp) = session(true);
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("speech.wav");
    let out = run(&mut s, "audio.speechMix", json!({"comp": comp, "path": path.to_string_lossy()}));
    assert_eq!(out["rate"], 16_000);
    let wav = std::fs::read(&path).unwrap();
    assert_eq!(&wav[..4], b"RIFF");
    assert_eq!(u16::from_le_bytes([wav[22], wav[23]]), 1);
    assert_eq!(wav.len(), 44 + 3 * 16_000 * 2);
    assert_eq!(sample_at(&wav, 0.5), 0);
    assert!(sample_at(&wav, 1.5) > 3000);
    assert_eq!(sample_at(&wav, 2.5), 0);
}

#[test]
fn rejects_a_composition_without_audio_and_a_path_that_is_not_wav() {
    let (mut s, comp) = session(false);
    let dir = tempfile::tempdir().unwrap();
    let wav = dir.path().join("speech.wav");
    let silent = s.execute_checked("audio.speechMix", json!({"comp": comp, "path": wav.to_string_lossy()})).unwrap_err();
    assert!(silent.to_string().contains("no audio"));
    assert!(!wav.exists());
    let (mut s, comp) = session(true);
    let text = dir.path().join("speech.txt");
    assert!(s.execute_checked("audio.speechMix", json!({"comp": comp, "path": text.to_string_lossy()})).is_err());
}
