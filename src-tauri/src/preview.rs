use crate::frame_keys::FrameKeys;
use crate::frame_store::{CachePlace, FrameStore, Stored};
use crate::preview_shared::SharedFrames;
use crate::preview_queue::PreviewQueue;
use l8engine_engine::{
    Session,
    project::{ItemId, Project},
    raster::{pack_rgba, unpack_rgba},
    render::{
        Accelerator, ExprHost, FootageSource, LayerCache, RenderOpts, Renderer,
        audio::{AudioSources, MasterMix, comp_has_audio},
        budget::limited,
        frame_size,
    },
    time::Tick,
};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet, VecDeque};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{
    Arc, Mutex, MutexGuard, OnceLock,
    atomic::{AtomicBool, Ordering},
};
use std::time::{Duration, Instant};
use tauri::ipc::{Channel, Response};

const MAX_FRAMES: usize = 40_000;
const MAX_SIDE: u32 = 1920;
const MAX_PIXELS: u64 = 1920 * 1080;
const LAYER_CACHE_BYTES: usize = 128 * 1024 * 1024;
const RECENT_CANCELLATIONS: usize = 32;
const TOO_SLOW: &str = "Dieses Bild ist zu aufwendig für die Vorschau. Nimm die letzte Änderung zurück oder vereinfache es.";
const PROGRESS_INTERVAL: Duration = Duration::from_millis(50);
const MAX_AUDIO_FRAMES: u32 = 480_000;
const MAX_PACKED_BYTES_PER_PIXEL: u64 = 8;
const AUDIO_RATES: std::ops::RangeInclusive<u32> = 8_000..=192_000;
const UNAVAILABLE: &str = "Vorschau ist nicht verfügbar";
const ENDED: &str = "Vorschau beendet";

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewRequest {
    pub id: String,
    pub comp: u64,
    pub frames: Vec<u32>,
    pub frame_rate: f64,
    pub max_side: u32,
    #[serde(default)]
    pub first_frame: Option<u32>,
}

impl PreviewRequest {
    pub fn validate(&self) -> Result<(), String> {
        if self.id.is_empty()
            || self.id.len() > 128
            || self.frames.is_empty()
            || self.frames.len() > MAX_FRAMES
            || self.frames.windows(2).any(|pair| pair[0] >= pair[1])
            || !self.frame_rate.is_finite()
            || self.frame_rate <= 0.0
            || !(1..=MAX_SIDE).contains(&self.max_side)
            || self.first_frame.is_some_and(|frame| self.frames.binary_search(&frame).is_err())
        {
            return Err("Ungültiger Vorschauauftrag".into());
        }
        Ok(())
    }

    fn ordered_frames(&self) -> Vec<u32> {
        let mut frames = self.frames.clone();
        if let Some(first) = self.first_frame.and_then(|frame| frames.binary_search(&frame).ok()) {
            frames.rotate_left(first);
        }
        frames
    }
}

pub struct PreviewSource {
    project: Arc<Project>,
    comp: ItemId,
    footage: Arc<dyn FootageSource>,
    expr: Option<Arc<dyn ExprHost>>,
    accel: Option<Arc<dyn Accelerator>>,
    cache: LayerCache,
    opts: RenderOpts,
    limit: Option<Duration>,
    background: [f32; 3],
    epoch: u64,
    place: CachePlace,
    master: MasterMix,
    pub width: u32,
    pub height: u32,
}

pub fn cache_place(session: &Session) -> CachePlace {
    CachePlace {
        folder: session.disk_cache.as_ref().map(|cache| cache.folder().to_owned()),
        limit: Some(u64::from(session.prefs.disk.disk_cache_max_gb.max(1)) << 30),
    }
}

impl PreviewSource {
    pub fn capture(session: &Session, request: &PreviewRequest) -> Result<Self, String> {
        request.validate()?;
        let comp = session
            .active_comp_id()
            .filter(|id| id.0 == request.comp)
            .ok_or("Die Vorschau gehört zu einer anderen Komposition")?;
        Self::of(session, comp, request.max_side)
    }

    pub fn of(session: &Session, comp: ItemId, max_side: u32) -> Result<Self, String> {
        let c = session.project.comp(comp).ok_or("Keine aktive Komposition")?;
        let longest = c.width.max(c.height).max(1);
        let mut side = max_side.min(longest);
        let (scale, width, height) = loop {
            let scale = side as f64 / longest as f64;
            let (width, height) = frame_size(c.width, c.height, scale);
            if width as u64 * height as u64 <= MAX_PIXELS {
                break (scale, width, height);
            }
            side -= 1;
        };
        Ok(Self {
            project: session.project.clone(),
            comp,
            footage: session.footage.clone(),
            expr: session.expr.clone(),
            accel: session.accel.clone(),
            cache: LayerCache::new(LAYER_CACHE_BYTES),
            opts: session.render_opts(RenderOpts {
                scale,
                backend: l8engine_engine::render::Backend::Auto,
                ..Default::default()
            }),
            limit: session.preview_limit,
            background: c.background,
            epoch: session.cache_epoch(),
            place: cache_place(session),
            master: MasterMix::default(),
            width,
            height,
        })
    }

    fn pixels(&self) -> u64 {
        u64::from(self.width) * u64::from(self.height)
    }

    pub fn render(&self, time: Tick) -> Vec<u8> {
        let deadline = self.limit.map(|limit| Instant::now() + limit);
        let mut renderer = Renderer::new(&self.project, self.footage.as_ref(), RenderOpts { deadline, ..self.opts });
        renderer.expr = self.expr.as_deref();
        renderer.accel = self.accel.as_deref();
        renderer.cache = Some(&self.cache);
        limited(deadline, || {
            let frame = renderer.comp_frame(self.comp, time);
            if renderer.out_of_time() { Vec::new() } else { frame.to_rgba8_over(self.background) }
        })
    }

    pub fn render_in_time(&self, time: Tick) -> Result<Vec<u8>, String> {
        Some(self.render(time)).filter(|pixels| !pixels.is_empty()).ok_or_else(|| TOO_SLOW.into())
    }

    pub fn time_of(&self, frame: u32, frame_rate: f64) -> Tick {
        match self.project.comp(self.comp).map(|comp| comp.frame_rate) {
            Some(rate) if rate.as_f64() == frame_rate => rate.tick_of(i64::from(frame)),
            _ => Tick::from_seconds_f64(f64::from(frame) / frame_rate),
        }
    }

    pub fn keys(&self) -> Result<FrameKeys, String> {
        FrameKeys::new(&self.project, self.comp, &self.opts, self.epoch).ok_or("Keine aktive Komposition".into())
    }

    fn mix(&self, start: Tick, frames: usize, rate: u32) -> Vec<u8> {
        if !comp_has_audio(&self.project, self.comp) {
            return vec![];
        }
        let sources = AudioSources { project: &self.project, footage: self.footage.as_ref(), expr: self.expr.as_deref(), rate };
        self.master.mix(&sources, self.comp, start, frames).into_iter().flat_map(f32::to_le_bytes).collect()
    }
}

struct Job {
    key: u64,
    time: Tick,
    frames: Vec<u32>,
}

pub struct PreviewRun {
    id: String,
    source: PreviewSource,
    keys: HashMap<u32, u64>,
    jobs: Vec<Job>,
    workers: usize,
    cancelled: AtomicBool,
}

impl PreviewRun {
    fn new(source: PreviewSource, request: &PreviewRequest) -> Result<Self, String> {
        let frame_keys = source.keys()?;
        let mut keys = HashMap::with_capacity(request.frames.len());
        let mut jobs: Vec<Job> = vec![];
        let mut positions = HashMap::new();
        for frame in request.ordered_frames() {
            let time = source.time_of(frame, request.frame_rate);
            let key = frame_keys.at(time);
            keys.insert(frame, key);
            let position = *positions.entry(key).or_insert_with(|| {
                jobs.push(Job { key, time, frames: vec![] });
                jobs.len() - 1
            });
            jobs[position].frames.push(frame);
        }
        let workers = crate::preview_pool::frame_workers(source.pixels())?;
        Ok(Self { id: request.id.clone(), source, keys, jobs, workers, cancelled: AtomicBool::new(false) })
    }

    fn stopped(&self) -> bool {
        self.cancelled.load(Ordering::Relaxed)
    }

    fn plan(&self, store: &FrameStore) -> (Vec<[u32; 2]>, Vec<&Job>) {
        let (cached, missing): (Vec<_>, Vec<_>) = self.jobs.iter().partition(|job| store.contains(job.key));
        (ranges(cached.iter().flat_map(|job| job.frames.iter().copied()).collect()), missing)
    }

    fn produce<'a>(&'a self, mut missing: Vec<&'a Job>, store: &FrameStore, send: &(dyn Fn(PreviewProgress) -> Result<(), String> + Sync)) -> Result<(), String> {
        let _activity = crate::preview_activity::PreviewActivity::begin();
        let pinned: HashSet<u64> = self.jobs.iter().map(|job| job.key).collect();
        let report = Report { pending: Mutex::new((vec![], None)), send };
        let mut complete = true;
        while complete && !missing.is_empty() && !self.stopped() {
            complete = self.render_jobs(&missing, store, &pinned, &report)? == Stored::Kept || self.make_way(store, &report)?;
            missing = self.plan(store).1;
        }
        if self.stopped() {
            return Err(ENDED.into());
        }
        report.flush()?;
        send(PreviewProgress::Finished { complete })
    }

    fn make_way(&self, store: &FrameStore, report: &Report) -> Result<bool, String> {
        let Some(gap) = self.jobs.iter().position(|job| !store.contains(job.key)) else { return Ok(true) };
        let order: HashMap<u64, usize> = self.jobs.iter().enumerate().map(|(position, job)| (job.key, position)).collect();
        let dropped = store.drop_latest(&order, gap)?;
        let frames: Vec<u32> = dropped.iter().filter_map(|key| order.get(key)).flat_map(|&position| self.jobs[position].frames.iter().copied()).collect();
        if frames.is_empty() {
            return Ok(false);
        }
        report.flush()?;
        (report.send)(PreviewProgress::Dropped { frames })?;
        Ok(true)
    }

    fn render_jobs(&self, jobs: &[&Job], store: &FrameStore, pinned: &HashSet<u64>, report: &Report) -> Result<Stored, String> {
        let queue = PreviewQueue::new(jobs.len());
        let full = AtomicBool::new(false);
        let failure = Mutex::new(None);
        let ended = || self.stopped() || full.load(Ordering::Relaxed);
        let frame_limit = self.source.pixels() * MAX_PACKED_BYTES_PER_PIXEL;
        let work = || -> Result<(), String> {
            loop {
                crate::preview_pool::wait_for_memory(self.source.pixels(), || ended() || queue.is_empty());
                if ended() {
                    break;
                }
                let Some(index) = queue.claim()? else { break };
                let job = jobs[index];
                if !store.contains(job.key) {
                    let packed = pack_rgba(&self.source.render_in_time(job.time)?, self.source.width);
                    queue.wait_for_turn(index, ended, |frames| Ok(store.room(pinned)? >= frames as u64 * frame_limit))?;
                    if ended() {
                        break;
                    }
                    if store.insert(job.key, &packed, pinned)? == Stored::Full {
                        full.store(true, Ordering::Relaxed);
                        break;
                    }
                }
                queue.finish(index)?;
                report.add(&job.frames)?;
            }
            Ok(())
        };
        crate::preview_pool::each_frame_worker(self.workers, || {
            let outcome = catch_unwind(AssertUnwindSafe(work)).unwrap_or_else(|_| Err("L8 Engine hat die Vorschau abgebrochen.".into()));
            if let Err(error) = outcome {
                self.cancelled.store(true, Ordering::Relaxed);
                if let Ok(mut slot) = failure.lock() {
                    slot.get_or_insert(error);
                }
            }
        })?;
        failure.into_inner().map_err(|_| UNAVAILABLE)?.map_or(Ok(()), Err)?;
        Ok(if full.into_inner() { Stored::Full } else { Stored::Kept })
    }
}

type PendingFrames = (Vec<u32>, Option<Instant>);

struct Report<'a> {
    pending: Mutex<PendingFrames>,
    send: &'a (dyn Fn(PreviewProgress) -> Result<(), String> + Sync),
}

impl Report<'_> {
    fn add(&self, frames: &[u32]) -> Result<(), String> {
        let mut pending = self.pending.lock().map_err(|_| UNAVAILABLE)?;
        pending.0.extend_from_slice(frames);
        if pending.1.is_some_and(|sent| sent.elapsed() < PROGRESS_INTERVAL) {
            return Ok(());
        }
        self.send_pending(&mut pending)
    }

    fn flush(&self) -> Result<(), String> {
        self.send_pending(&mut *self.pending.lock().map_err(|_| UNAVAILABLE)?)
    }

    fn send_pending(&self, pending: &mut PendingFrames) -> Result<(), String> {
        pending.1 = Some(Instant::now());
        let frames = std::mem::take(&mut pending.0);
        if frames.is_empty() { Ok(()) } else { (self.send)(PreviewProgress::Frames { frames }) }
    }
}

fn ranges(mut frames: Vec<u32>) -> Vec<[u32; 2]> {
    frames.sort_unstable();
    let mut out: Vec<[u32; 2]> = vec![];
    for frame in frames {
        match out.last_mut() {
            Some(range) if frame <= range[1] + 1 => range[1] = frame,
            _ => out.push([frame, frame]),
        }
    }
    out
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PreviewProgress {
    Frames { frames: Vec<u32> },
    Dropped { frames: Vec<u32> },
    Finished { complete: bool },
    Failed { error: String },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewStart {
    width: u32,
    height: u32,
    workers: usize,
    cached: Vec<[u32; 2]>,
}

#[derive(Default)]
struct RunState {
    active: Option<Arc<PreviewRun>>,
    cancelled: VecDeque<String>,
    stops: u64,
}

#[derive(Clone, Default)]
pub struct Previews {
    runs: Arc<Mutex<RunState>>,
    store: Arc<OnceLock<FrameStore>>,
}

impl Previews {
    fn state(&self) -> Result<MutexGuard<'_, RunState>, String> {
        self.runs.lock().map_err(|_| UNAVAILABLE.into())
    }

    fn store(&self) -> &FrameStore {
        self.store.get_or_init(FrameStore::open)
    }

    fn stops(&self) -> Result<u64, String> {
        Ok(self.state()?.stops)
    }

    fn activate(&self, run: Arc<PreviewRun>, stops: u64, shared: &SharedFrames) -> Result<(), String> {
        {
            let mut state = self.state()?;
            if state.stops != stops || state.cancelled.contains(&run.id) {
                return Err(ENDED.into());
            }
            if let Some(previous) = state.active.replace(run) {
                previous.cancelled.store(true, Ordering::Relaxed);
            }
        }
        shared.wait_for_writes()
    }

    pub fn stop(&self) -> Result<(), String> {
        let mut state = self.state()?;
        state.stops += 1;
        if let Some(run) = state.active.take() {
            run.cancelled.store(true, Ordering::Relaxed);
        }
        Ok(())
    }

    pub fn purge(&self) -> Result<(), String> {
        self.stop()?;
        self.store.get().map_or(Ok(()), FrameStore::clear)
    }

    pub fn settle(&self, place: &CachePlace) -> Result<(), String> {
        self.store().settle(place)
    }

    pub fn bytes(&self) -> u64 {
        self.store.get().map_or(0, FrameStore::bytes)
    }

    fn active(&self, id: &str) -> Result<Arc<PreviewRun>, String> {
        self.state()?.active.as_ref().filter(|run| run.id == id).cloned().ok_or(ENDED.into())
    }

    fn cancel(&self, id: &str) -> Result<(), String> {
        let mut state = self.state()?;
        if state.active.as_ref().is_some_and(|run| run.id == id)
            && let Some(run) = state.active.take()
        {
            run.cancelled.store(true, Ordering::Relaxed);
        }
        if !state.cancelled.iter().any(|known| known == id) {
            state.cancelled.push_back(id.into());
            if state.cancelled.len() > RECENT_CANCELLATIONS {
                state.cancelled.pop_front();
            }
        }
        Ok(())
    }

    fn load(&self, shared: &SharedFrames, id: &str, frame: u32, offset: Option<usize>) -> Result<Vec<u8>, String> {
        let run = self.active(id)?;
        let key = run.keys.get(&frame).ok_or("Dieses Bild gehört nicht zur Vorschau")?;
        let packed = self.store().read(*key)?.ok_or("Vorschaubild wird noch gerendert")?;
        let (width, bytes) = (run.source.width, run.source.width as usize * run.source.height as usize * 4);
        let Some(offset) = offset else {
            let mut rgba = vec![0; bytes];
            return unpack(&packed, width, &mut rgba).map(|()| rgba);
        };
        shared.write(offset, bytes, |target| {
            self.active(id)?;
            unpack(&packed, width, target)
        })?;
        Ok(vec![])
    }
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|error| format!("Vorschau fehlgeschlagen: {error}"))?
}

fn unpack(packed: &[u8], width: u32, target: &mut [u8]) -> Result<(), String> {
    unpack_rgba(packed, width, target).ok_or("Das gespeicherte Vorschaubild ist beschädigt".into())
}

#[tauri::command]
pub async fn l8engine_preview(
    engine: tauri::State<'_, crate::l8engine::Engine>,
    previews: tauri::State<'_, Previews>,
    shared: tauri::State<'_, Arc<SharedFrames>>,
    request: PreviewRequest,
    on_progress: Channel<PreviewProgress>,
) -> Result<PreviewStart, String> {
    request.validate()?;
    let (sender, previews, shared) = (engine.clone_sender(), previews.inner().clone(), shared.inner().clone());
    let stops = previews.stops()?;
    blocking(move || {
        let source = crate::l8engine::Engine::preview_source(sender, &request)?;
        let run = Arc::new(PreviewRun::new(source, &request)?);
        previews.activate(run.clone(), stops, &shared)?;
        previews.settle(&run.source.place)?;
        let (sent, started) = std::sync::mpsc::channel();
        std::thread::Builder::new()
            .name("l8-preview-run".into())
            .spawn(move || {
                let (cached, missing) = run.plan(previews.store());
                let _ = sent.send(PreviewStart { width: run.source.width, height: run.source.height, workers: run.workers, cached });
                let send = |progress| on_progress.send(progress).map_err(|error| error.to_string());
                if let Err(error) = run.produce(missing, previews.store(), &send)
                    && error != ENDED
                {
                    let _ = send(PreviewProgress::Failed { error });
                }
            })
            .map_err(|error| format!("Vorschau konnte nicht gestartet werden: {error}"))?;
        started.recv().map_err(|_| UNAVAILABLE.into())
    })
    .await
}

#[tauri::command]
pub async fn l8engine_preview_cached(
    engine: tauri::State<'_, crate::l8engine::Engine>,
    previews: tauri::State<'_, Previews>,
    request: PreviewRequest,
) -> Result<Vec<[u32; 2]>, String> {
    request.validate()?;
    let (sender, previews) = (engine.clone_sender(), previews.inner().clone());
    blocking(move || {
        let source = crate::l8engine::Engine::preview_source(sender, &request)?;
        Ok(PreviewRun::new(source, &request)?.plan(previews.store()).0)
    })
    .await
}

#[tauri::command]
pub async fn l8engine_preview_frame(
    previews: tauri::State<'_, Previews>,
    shared: tauri::State<'_, Arc<SharedFrames>>,
    id: String,
    frame: u32,
    offset: Option<usize>,
) -> Result<Response, String> {
    let (previews, shared) = (previews.inner().clone(), shared.inner().clone());
    blocking(move || previews.load(&shared, &id, frame, offset)).await.map(Response::new)
}

#[tauri::command]
pub async fn l8engine_preview_audio(
    previews: tauri::State<'_, Previews>,
    id: String,
    start: f64,
    frames: u32,
    rate: u32,
) -> Result<Response, String> {
    if !start.is_finite() || start < 0.0 || !(1..=MAX_AUDIO_FRAMES).contains(&frames) || !AUDIO_RATES.contains(&rate) {
        return Err("Ungültiger Tonausschnitt".into());
    }
    let run = previews.active(&id)?;
    blocking(move || Ok(run.source.mix(Tick::from_seconds_f64(start), frames as usize, rate))).await.map(Response::new)
}

#[tauri::command]
pub fn l8engine_preview_cancel(previews: tauri::State<'_, Previews>, id: String) -> Result<(), String> {
    previews.cancel(&id)
}

pub fn reset_on_page_load(webview: &tauri::Webview) {
    use tauri::Manager;
    let Some(previews) = webview.try_state::<Previews>() else { return };
    if let Err(error) = previews.stop().and_then(|()| crate::playback_priority::set(webview, false)) {
        eprintln!("Vorschau konnte beim Neuladen nicht beendet werden: {error}");
    }
}

pub fn cleanup_on_exit(app: &tauri::AppHandle, event: &tauri::RunEvent) {
    use tauri::Manager;
    if !matches!(event, tauri::RunEvent::Exit) {
        return;
    }
    if let Some(store) = app.state::<Previews>().store.get()
        && let Err(error) = store.clear()
    {
        eprintln!("Vorschaucache konnte beim Beenden nicht freigegeben werden: {error}");
    }
}

#[cfg(test)]
#[path = "preview_tests.rs"]
mod tests;
