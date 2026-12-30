use super::assets::Assets;
use super::types::{JobKind, StageJob, StageObject};
use serde::Deserialize;
use serde_json::Value;
use std::collections::{BTreeMap, HashMap};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError};
use std::time::{Duration, Instant};
use tokio::sync::{mpsc, oneshot};

pub const JOB_EVENT: &str = "studio-stage-job";
pub const CANCEL_EVENT: &str = "studio-stage-cancel";
pub const SOUND_RATE: u32 = 48_000;
pub const GONE: &str = "Dieser Auftrag läuft nicht mehr.";
const CHANNELS: usize = 2;
const BYTES_PER_PIXEL: usize = 4;
const SMALLEST_SIDE: u32 = 16;
const MOST_OBJECTS: usize = 60;
const MOST_NAME_CHARS: usize = 80;
const MOST_TEXT_CHARS: usize = 200;
const MOST_LOG_LINES: usize = 20;
const MOST_LOG_CHARS: usize = 300;
const SPARE_SOUND_SECONDS: f64 = 10.0;
const NO_WINDOW: &str = "Kein Fenster";
const WRONG_SOUND: &str = "Der Ton der Szene ist unlesbar.";

pub struct Picture {
    pub index: u32,
    pub width: u32,
    pub height: u32,
    pub pixels: Vec<u8>,
}

pub enum Parcel {
    Picture(Picture, oneshot::Sender<()>),
    End,
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
pub struct Problem {
    pub message: String,
    #[serde(default)]
    pub line: Option<u32>,
}

#[derive(Debug, Default)]
pub struct Outcome {
    pub error: Option<Problem>,
    pub log: Vec<String>,
}

pub struct Progress {
    pub fetched: bool,
    pub seen: Instant,
    pub received: usize,
}

#[derive(Default)]
pub struct Gathered {
    pub layouts: BTreeMap<u32, Vec<StageObject>>,
    pub sound: Option<Vec<f32>>,
}

pub struct Job {
    pub spec: StageJob,
    pub assets: Assets,
    pub cancel: Arc<AtomicBool>,
    parcels: Mutex<Option<mpsc::Sender<Parcel>>>,
    outcome: Mutex<Option<oneshot::Sender<Outcome>>>,
    progress: Mutex<Progress>,
    gathered: Mutex<Gathered>,
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn cut(text: &str, most: usize) -> String {
    text.chars().take(most).collect()
}

impl Job {
    pub fn new(spec: StageJob, assets: Assets, parcels: mpsc::Sender<Parcel>, outcome: oneshot::Sender<Outcome>) -> Self {
        Self {
            spec,
            assets,
            cancel: Arc::default(),
            parcels: Mutex::new(Some(parcels)),
            outcome: Mutex::new(Some(outcome)),
            progress: Mutex::new(Progress { fetched: false, seen: Instant::now(), received: 0 }),
            gathered: Mutex::default(),
        }
    }

    pub fn fetch(&self) -> StageJob {
        let mut progress = lock(&self.progress);
        (progress.fetched, progress.seen) = (true, Instant::now());
        self.spec.clone()
    }

    pub fn alive(&self) {
        lock(&self.progress).seen = Instant::now();
    }

    pub fn received(&self) -> usize {
        lock(&self.progress).received
    }

    pub fn quiet_for(&self) -> (bool, Duration) {
        let progress = lock(&self.progress);
        (progress.fetched, progress.seen.elapsed())
    }

    pub fn is_cancelled(&self) -> bool {
        self.cancel.load(Ordering::Relaxed)
    }

    fn sender(&self) -> Option<mpsc::Sender<Parcel>> {
        lock(&self.parcels).clone()
    }

    fn stop(&self) {
        self.cancel.store(true, Ordering::Relaxed);
        lock(&self.parcels).take();
    }

    fn accept(&self, index: u32, (width, height): (u32, u32), bytes: usize) -> Result<(), String> {
        let spec = &self.spec;
        let fits = match spec.kind {
            JobKind::Render => (width, height) == (spec.width, spec.height),
            JobKind::Preview => {
                let skew = (i64::from(width) * i64::from(spec.height) - i64::from(height) * i64::from(spec.width)).unsigned_abs();
                width.min(height) >= SMALLEST_SIDE.min(spec.width).min(spec.height) && width <= spec.width && height <= spec.height && skew <= u64::from(spec.width.max(spec.height))
            }
        };
        if !fits || bytes != width as usize * height as usize * BYTES_PER_PIXEL {
            return Err(format!("Bild {index} hat die falsche Größe: {width}×{height} mit {bytes} Byte, die Szene ist {}×{}.", spec.width, spec.height));
        }
        let mut progress = lock(&self.progress);
        progress.seen = Instant::now();
        if spec.index_at(progress.received) != Some(index) {
            return Err(format!("Bild {index} war nicht an der Reihe."));
        }
        progress.received += 1;
        Ok(())
    }

    pub async fn frame(&self, index: u32, size: (u32, u32), pixels: &[u8]) -> Result<bool, String> {
        let Some(parcels) = self.sender() else { return Ok(false) };
        self.accept(index, size, pixels.len())?;
        let (taken, wait) = oneshot::channel();
        let Ok(place) = parcels.reserve().await else { return Ok(false) };
        place.send(Parcel::Picture(Picture { index, width: size.0, height: size.1, pixels: pixels.to_vec() }, taken));
        let went = wait.await.is_ok();
        self.alive();
        Ok(went && !self.is_cancelled())
    }

    pub fn layout(&self, index: u32, objects: Vec<Value>) -> Result<(), String> {
        self.alive();
        if index >= self.spec.frames() {
            return Err(format!("Bild {index} gibt es in dieser Szene nicht."));
        }
        let read = objects.into_iter().filter_map(|object| serde_json::from_value::<StageObject>(object).ok()).take(MOST_OBJECTS);
        let short = read.map(|object| StageObject {
            name: cut(&object.name, MOST_NAME_CHARS),
            kind: cut(&object.kind, MOST_NAME_CHARS),
            text: object.text.map(|text| cut(&text, MOST_TEXT_CHARS)),
            ..object
        });
        lock(&self.gathered).layouts.insert(index, short.collect());
        Ok(())
    }

    pub fn sound(&self, bytes: &[u8]) -> Result<(), String> {
        self.alive();
        let (samples, rest) = bytes.as_chunks::<4>();
        let most = (self.spec.duration + SPARE_SOUND_SECONDS) * f64::from(SOUND_RATE);
        if !rest.is_empty() || samples.is_empty() || !samples.len().is_multiple_of(CHANNELS) || (samples.len() / CHANNELS) as f64 > most {
            return Err(WRONG_SOUND.into());
        }
        let length = (self.spec.duration * f64::from(SOUND_RATE)).round() as usize * CHANNELS;
        let level = |bytes: &[u8; 4]| Some(f32::from_le_bytes(*bytes)).filter(|value| value.is_finite()).unwrap_or(0.0);
        let mut sound: Vec<f32> = samples.iter().take(length).map(level).collect();
        sound.resize(length, 0.0);
        lock(&self.gathered).sound = Some(sound);
        Ok(())
    }

    pub fn done(&self, error: Option<Problem>, log: Vec<String>) {
        self.alive();
        let log = log.iter().take(MOST_LOG_LINES).map(|line| cut(line, MOST_LOG_CHARS)).collect();
        if let Some(outcome) = lock(&self.outcome).take() {
            let _ = outcome.send(Outcome { error, log });
        }
    }

    pub async fn end(&self) {
        if let Some(parcels) = self.sender() {
            let _ = parcels.send(Parcel::End).await;
        }
    }

    pub fn gathered(&self) -> Gathered {
        std::mem::take(&mut lock(&self.gathered))
    }
}

pub struct Patience {
    pub answer: Duration,
    pub silence: Duration,
}

impl Default for Patience {
    fn default() -> Self {
        Self { answer: Duration::from_secs(20), silence: Duration::from_secs(90) }
    }
}

type Post = Box<dyn Fn(&str, &str) -> Result<(), String> + Send + Sync>;

#[derive(Default)]
pub struct Stage {
    pub patience: Patience,
    pub gate: tokio::sync::Mutex<()>,
    jobs: Mutex<HashMap<String, Arc<Job>>>,
    post: OnceLock<Post>,
}

impl Stage {
    pub fn connect(&self, post: impl Fn(&str, &str) -> Result<(), String> + Send + Sync + 'static) {
        let _ = self.post.set(Box::new(post));
    }

    fn tell(&self, event: &str, id: &str) -> Result<(), String> {
        self.post.get().ok_or(NO_WINDOW)?(event, id)
    }

    pub fn job(&self, id: &str) -> Result<Arc<Job>, String> {
        lock(&self.jobs).get(id).cloned().ok_or_else(|| GONE.to_string())
    }

    pub fn by_token(&self, token: &str) -> Option<Arc<Job>> {
        lock(&self.jobs).values().find(|job| job.assets.token == token).cloned()
    }

    pub fn start(&self, job: Arc<Job>) -> Result<Running<'_>, String> {
        let running = Running { stage: self, job: job.clone(), finished: false };
        lock(&self.jobs).insert(job.spec.id.clone(), job.clone());
        self.tell(JOB_EVENT, &job.spec.id)?;
        Ok(running)
    }
}

pub struct Running<'a> {
    stage: &'a Stage,
    job: Arc<Job>,
    finished: bool,
}

impl Running<'_> {
    pub fn finish(mut self) {
        self.finished = true;
    }
}

impl Drop for Running<'_> {
    fn drop(&mut self) {
        self.job.stop();
        lock(&self.stage.jobs).remove(&self.job.spec.id);
        if !self.finished {
            let _ = self.stage.tell(CANCEL_EVENT, &self.job.spec.id);
        }
    }
}

#[cfg(test)]
#[path = "job_tests.rs"]
mod tests;
