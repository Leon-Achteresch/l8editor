use super::Studio;
use super::host::StudioHost;
use super::memory::Memory;
use super::threads;
use super::turn::{Approval, StudioTurn};
use super::types::{Thread, ThreadMeta};
use crate::ai::agent::{EngineTools, ToolHost, ToolOutput};
use crate::ai::turn_log::TurnEvent;
use crate::confirm::{ConfirmRequest, Confirmations};
use crate::l8engine::Engine;
use crate::undo_run::{ANSWER_LABEL, UndoRun};
use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Lab {
    pub engine: Engine,
    pub config: tempfile::TempDir,
    pub videos: tempfile::TempDir,
    pub turn: StudioTurn,
    pub approve: Option<bool>,
    pub meanwhile: Option<fn(&Lab)>,
    pub asked: Mutex<Vec<ConfirmRequest>>,
    pub events: Mutex<Vec<TurnEvent>>,
    pub undo: UndoRun,
    pub memory: Memory,
    confirmations: Confirmations,
    pub studio: Studio,
}

impl Lab {
    pub fn new() -> Self {
        let (config, videos) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let engine = Engine::start().unwrap();
        let lab = Self {
            engine,
            config,
            videos,
            turn: StudioTurn { thread: "chat".into(), approval: Approval::Auto, effort: None, plan: false, address: None, ..StudioTurn::default() },
            approve: None,
            meanwhile: None,
            asked: Mutex::default(),
            events: Mutex::default(),
            undo: UndoRun::labelled(ANSWER_LABEL),
            memory: Memory::default(),
            confirmations: Confirmations::default(),
            studio: Studio::default(),
        };
        let models = lab.config.path().join("models");
        lab.engine.with(move |backend| backend.session().unwrap().models_dir = Some(models)).unwrap().recv().unwrap();
        lab.call("file.saveAs", json!({"path": lab.project()}));
        let meta = ThreadMeta { id: "chat".into(), project: Some(lab.project().to_string_lossy().into_owned()), title: "Chat".into(), ..ThreadMeta::default() };
        threads::save(&lab.root(), Thread { meta, ..Thread::default() }).unwrap();
        lab
    }

    pub fn root(&self) -> PathBuf {
        super::files::root(self.config.path())
    }

    pub fn project(&self) -> PathBuf {
        self.videos.path().join("Café ü.ecproj")
    }

    pub fn call(&self, command: &str, params: Value) -> Value {
        self.engine.call(command.into(), params).unwrap_or_else(|error| panic!("{command}: {error}"))
    }

    pub fn comp(&self, name: &str, width: u32, height: u32, seconds: f64) -> u64 {
        self.call("comp.new", json!({"name": name, "width": width, "height": height, "frameRate": 30, "duration": seconds, "background": "#101010"}))["comp"].as_u64().unwrap()
    }

    pub fn host<T>(&self, work: impl AsyncFnOnce(&StudioHost) -> T) -> T {
        let announce = |request: &ConfirmRequest| {
            self.asked.lock().unwrap().push(request.clone());
            if let Some(meanwhile) = self.meanwhile {
                meanwhile(self);
            }
            match self.approve {
                Some(answer) => {
                    self.confirmations.answer(&request.id, answer);
                    Ok(())
                }
                None => Err("Kein Fenster".into()),
            }
        };
        let report = |event| self.events.lock().unwrap().push(event);
        let tools = EngineTools { engine: &self.engine, confirmations: &self.confirmations, announce: &announce, changed: &|| {}, undo: Some(self.undo.clone()) };
        tauri::async_runtime::block_on(async {
            let host = StudioHost::open(&tools, self.config.path(), (&self.studio, &self.memory), &self.turn, &report).await.unwrap();
            work(&host).await
        })
    }

    pub fn tool(&self, name: &str, input: Value) -> Result<ToolOutput, String> {
        self.host(async |host| host.run(name, &input).await)
    }

    pub fn pixel(&self, time: f64, x: u32, y: u32) -> [u8; 4] {
        let info = self.call("comp.info", json!({}));
        let (width, comp) = (info["width"].as_f64().unwrap(), info["id"].as_u64().unwrap());
        let captured = self.engine.with(move |backend| crate::reference::composition::Composition::capture_at(backend.session().unwrap(), Some(&json!(comp)), 640)).unwrap();
        let film = captured.recv().unwrap().unwrap();
        let frame = crate::reference::film::Film::frame(&film, time, 640, &std::sync::Arc::default()).unwrap();
        let scale = f64::from(frame.width) / width;
        let at = (f64::from(y) * scale) as usize * frame.width as usize + (f64::from(x) * scale) as usize;
        frame.data[at].map(|value| (value * 255.0).round() as u8)
    }

    pub fn undo_steps(&self) -> usize {
        self.engine.with(|backend| backend.session().unwrap().history.undo.iter().filter(|(label, _)| label == ANSWER_LABEL).count()).unwrap().recv().unwrap()
    }

    pub fn video(&self, name: &str, width: u32, height: u32, seconds: f64) -> u64 {
        let clip = crate::reference::clip_tests::sliding_square(width, height, seconds, "h264");
        let path = self.videos.path().join(format!("{name}.mp4"));
        std::fs::copy(&clip.path, &path).unwrap();
        self.call("file.import", json!({"paths": [path]}))["items"][0].as_u64().unwrap()
    }
}

pub fn beats(seconds: f64) -> Vec<u8> {
    let samples = (seconds * 16_000.0) as u32;
    let mut bytes = b"RIFF".to_vec();
    bytes.extend((36 + samples * 2).to_le_bytes());
    bytes.extend(b"WAVEfmt ");
    bytes.extend([16, 0, 0, 0, 1, 0, 1, 0]);
    bytes.extend(16_000_u32.to_le_bytes());
    bytes.extend(32_000_u32.to_le_bytes());
    bytes.extend([2, 0, 16, 0]);
    bytes.extend(b"data");
    bytes.extend((samples * 2).to_le_bytes());
    let sample = |index: u32| ((f64::from(index) * 0.17).sin() * 20_000.0 * (-f64::from(index % 8_000) / 900.0).exp()) as i16;
    bytes.extend((0..samples).flat_map(|index| sample(index).to_le_bytes()));
    bytes
}
