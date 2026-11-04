//! Native preview production is independent of WebView timers and window focus.
use crate::preview_encoding::{PreviewEncoder, reference_packet};
use l8engine_engine::{
    Session,
    project::{ItemId, Project},
    render::{Accelerator, ExprHost, FootageSource, LayerCache, RenderOpts, Renderer, frame_size},
    time::Tick,
};
use rayon::prelude::*;
use serde::Deserialize;
use std::collections::{HashMap, VecDeque};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::ipc::{Channel, Response};

const MAX_FRAMES: usize = 20_000;
const MAX_SIDE: u32 = 1920;
const MAX_PIXELS: u64 = 1920 * 1080;
const MAX_BYTES: usize = 256 * 1024 * 1024;
const LAYER_CACHE_BYTES: usize = 128 * 1024 * 1024;
const RECENT_CANCELLATIONS: usize = 32;
const PARALLEL_FRAMES: usize = 4;
const STARTUP_PACKETS: usize = 4;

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
            || self.frames.windows(2).any(|p| p[0] >= p[1])
            || !self.frame_rate.is_finite()
            || self.frame_rate <= 0.0
            || !(1..=MAX_SIDE).contains(&self.max_side)
            || self
                .first_frame
                .is_some_and(|frame| self.frames.binary_search(&frame).is_err())
        {
            return Err("Ungültiger Vorschauauftrag".into());
        }
        Ok(())
    }

    fn ordered_frames(&self) -> Vec<u32> {
        let mut frames = self.frames.clone();
        if let Some(first) = self
            .first_frame
            .and_then(|frame| frames.binary_search(&frame).ok())
        {
            frames.rotate_left(first);
        }
        frames
    }
}

/// Only share immutable render inputs, never the editor's mutable session/history.
pub struct PreviewSource {
    project: Arc<Project>,
    comp: ItemId,
    footage: Arc<dyn FootageSource>,
    expr: Option<Arc<dyn ExprHost>>,
    accel: Option<Arc<dyn Accelerator>>,
    cache: Arc<LayerCache>,
    opts: RenderOpts,
    stored: bool,
}

impl PreviewSource {
    pub fn capture(session: &Session, request: &PreviewRequest) -> Result<Self, String> {
        request.validate()?;
        let comp = session
            .active_comp_id()
            .filter(|id| id.0 == request.comp)
            .ok_or("Die Vorschau gehört zu einer anderen Komposition")?;
        let c = session
            .project
            .comp(comp)
            .ok_or("Keine aktive Komposition")?;
        let longest = c.width.max(c.height).max(1);
        let mut side = request.max_side.min(longest);
        let (scale, width, height) = loop {
            let scale = side as f64 / longest as f64;
            let (width, height) = frame_size(c.width, c.height, scale);
            if width as u64 * height as u64 <= MAX_PIXELS {
                break (scale, width, height);
            }
            side -= 1;
        };
        let bytes = width as usize * height as usize * 4;
        Ok(Self {
            project: session.project.clone(),
            comp,
            footage: session.footage.clone(),
            expr: session.expr.clone(),
            accel: session.accel.clone(),
            // A cancelled snapshot must not repopulate the live cache after an edit/purge.
            cache: Arc::new(LayerCache::new(LAYER_CACHE_BYTES)),
            stored: request.frames.len() > MAX_BYTES / bytes,
            opts: session.render_opts(RenderOpts {
                scale,
                backend: l8engine_engine::render::Backend::Auto,
                ..Default::default()
            }),
        })
    }

    pub fn render(&self, frame: u32, frame_rate: f64) -> (u32, u32, Vec<u8>) {
        let mut renderer = Renderer::new(&self.project, self.footage.as_ref(), self.opts);
        renderer.expr = self.expr.as_deref();
        renderer.accel = self.accel.as_deref();
        renderer.cache = Some(&self.cache);
        let image =
            renderer.comp_frame(self.comp, Tick::from_seconds_f64(frame as f64 / frame_rate));
        // The composition is kept alive by this immutable project snapshot.
        let background = self
            .project
            .comp(self.comp)
            .map(|c| c.background)
            .unwrap_or_default();
        (image.width, image.height, image.to_rgba8_over(background))
    }

    pub fn produce(
        &self,
        request: &PreviewRequest,
        cancelled: &AtomicBool,
        send: impl FnMut(Vec<u8>) -> Result<(), String> + Send,
    ) -> Result<(), String> {
        let _activity = crate::preview_activity::PreviewActivity::begin();
        // The compositor contains many small parallel passes. Enter the pool once,
        // rather than waking a worker and waiting on a latch for every pass.
        crate::preview_pool::run(|| self.produce_frames(request, cancelled, send))?
    }

    fn produce_frames(
        &self,
        request: &PreviewRequest,
        cancelled: &AtomicBool,
        mut send: impl FnMut(Vec<u8>) -> Result<(), String>,
    ) -> Result<(), String> {
        let reuse = crate::preview_reuse::reusable_comp(&self.project, self.comp);
        let frames = request.ordered_frames();
        if !reuse && rayon::current_num_threads() > 1 {
            return self.produce_parallel(request, &frames, cancelled, send);
        }
        let mut encoder = if self.stored {
            PreviewEncoder::stored()
        } else {
            PreviewEncoder::new(request.frames.len())
        };
        let mut rendered = HashMap::new();
        let mut previous_frame = None;
        for (position, &frame) in frames.iter().enumerate() {
            if cancelled.load(Ordering::Relaxed) {
                return Ok(());
            }
            // Wrapping to the beginning starts a new reference chain, so wire
            // references always point to an earlier numeric frame as well.
            if previous_frame.is_some_and(|previous| previous > frame) {
                rendered.clear();
            }
            previous_frame = Some(frame);
            if self.stored && position.is_multiple_of(crate::preview_store::BLOCK_FRAMES) {
                rendered.clear();
                encoder.restart_block();
            }
            let signature = if reuse {
                let time = Tick::from_seconds_f64(frame as f64 / request.frame_rate);
                self.project.comp(self.comp).map(|comp| {
                    comp.layers
                        .iter()
                        .map(|layer| layer.is_active_at(time))
                        .collect::<Vec<_>>()
                })
            } else {
                None
            };
            if let Some(previous) = signature
                .as_ref()
                .and_then(|key| rendered.get(key))
                .copied()
            {
                send(reference_packet(frame, previous))?;
                continue;
            }
            let (width, height, rgba) = self.render(frame, request.frame_rate);
            if cancelled.load(Ordering::Relaxed) {
                return Ok(());
            }
            send(encoder.encode(frame, width, height, rgba))?;
            if let Some(key) = signature {
                rendered.insert(key, frame);
            }
        }
        Ok(())
    }

    fn produce_parallel(
        &self,
        request: &PreviewRequest,
        frames: &[u32],
        cancelled: &AtomicBool,
        mut send: impl FnMut(Vec<u8>) -> Result<(), String>,
    ) -> Result<(), String> {
        // Bound in-flight pixel buffers independently of range length. Parallel
        // frames amortize row scheduling while sharing the processed-layer cache.
        let mut encoder = if self.stored {
            PreviewEncoder::stored()
        } else {
            PreviewEncoder::new(request.frames.len())
        };
        let Some((&first, rest)) = frames.split_first() else {
            return Ok(());
        };
        if cancelled.load(Ordering::Relaxed) {
            return Ok(());
        }
        let (width, height, rgba) = self.render(first, request.frame_rate);
        if cancelled.load(Ordering::Relaxed) {
            return Ok(());
        }
        send(encoder.encode(first, width, height, rgba))?;
        for frames in rest.chunks(PARALLEL_FRAMES) {
            let rendered: Vec<_> = frames
                .par_iter()
                .map(|&frame| {
                    if cancelled.load(Ordering::Relaxed) {
                        return None;
                    }
                    Some((frame, self.render(frame, request.frame_rate)))
                })
                .collect();
            for image in rendered {
                if cancelled.load(Ordering::Relaxed) {
                    return Ok(());
                }
                if let Some((frame, (width, height, rgba))) = image {
                    send(encoder.encode(frame, width, height, rgba))?;
                }
            }
        }
        Ok(())
    }
}

struct ActivePreview {
    id: String,
    cancelled: Arc<AtomicBool>,
}

#[derive(Default)]
struct JobState {
    active: Option<ActivePreview>,
    cancelled: VecDeque<String>,
}

#[derive(Default)]
pub struct PreviewJobs(Mutex<JobState>);

impl PreviewJobs {
    fn start(&self, id: &str) -> Result<Arc<AtomicBool>, String> {
        let mut slot = self.0.lock().map_err(|_| "Vorschau ist nicht verfügbar")?;
        // IPC cancellation can arrive before the async start command is polled.
        if slot.cancelled.iter().any(|cancelled| cancelled == id) {
            return Ok(Arc::new(AtomicBool::new(true)));
        }
        if let Some(previous) = slot.active.take() {
            previous.cancelled.store(true, Ordering::Relaxed);
        }
        let cancelled = Arc::new(AtomicBool::new(false));
        slot.active = Some(ActivePreview {
            id: id.into(),
            cancelled: cancelled.clone(),
        });
        Ok(cancelled)
    }

    fn cancel(&self, id: &str) -> Result<(), String> {
        let mut slot = self.0.lock().map_err(|_| "Vorschau ist nicht verfügbar")?;
        if slot.active.as_ref().is_some_and(|job| job.id == id) {
            if let Some(job) = slot.active.take() {
                job.cancelled.store(true, Ordering::Relaxed);
            }
        }
        if !slot.cancelled.iter().any(|cancelled| cancelled == id) {
            slot.cancelled.push_back(id.into());
            if slot.cancelled.len() > RECENT_CANCELLATIONS {
                slot.cancelled.pop_front();
            }
        }
        Ok(())
    }

    fn finish(&self, id: &str) -> Result<(), String> {
        let mut slot = self.0.lock().map_err(|_| "Vorschau ist nicht verfügbar")?;
        if slot.active.as_ref().is_some_and(|job| job.id == id) {
            slot.active = None;
        }
        Ok(())
    }
}

#[tauri::command]
pub async fn l8engine_preview(
    engine: tauri::State<'_, crate::l8engine::Engine>,
    jobs: tauri::State<'_, PreviewJobs>,
    stores: tauri::State<'_, crate::preview_store::PreviewStores>,
    request: PreviewRequest,
    on_frame: Channel<Response>,
) -> Result<(), String> {
    request.validate()?;
    let cancelled = jobs.start(&request.id)?;
    let sender = engine.clone_sender();
    let id = request.id.clone();
    let cache_stores = stores.inner().clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        if cancelled.load(Ordering::Relaxed) {
            return Err("Vorschau abgebrochen".into());
        }
        let source = crate::l8engine::Engine::preview_source(sender, &request)?;
        let store = if source.stored {
            Some(cache_stores.start(&request.id, &cancelled)?)
        } else {
            None
        };
        let mut batch = crate::preview_batch::PreviewBatch::default();
        let mut startup_packets = 0;
        let mut emitted: usize = 0;
        let send = |bytes| {
            on_frame
                .send(Response::new(bytes))
                .map_err(|e| e.to_string())
        };
        source.produce(&request, &cancelled, |packet| {
            let block_ready = store.is_some()
                && ((emitted + 1).is_multiple_of(crate::preview_store::BLOCK_FRAMES)
                    || emitted + 1 == request.frames.len());
            let packet = if let Some(store) = &store {
                let notification = store.append(&packet, emitted + 1 == request.frames.len())?;
                if emitted < STARTUP_PACKETS {
                    packet
                } else {
                    notification
                }
            } else {
                packet
            };
            emitted += 1;
            if let Some(bytes) = batch.push(packet) {
                send(bytes)?;
            }
            let startup = startup_packets < STARTUP_PACKETS;
            if startup {
                startup_packets += 1;
            }
            // Readers can prefetch each sealed block immediately; waiting for
            // another progress batch would introduce avoidable playback stalls.
            if startup || block_ready {
                if let Some(bytes) = batch.take() {
                    send(bytes)?;
                }
            }
            Ok(())
        })?;
        if cancelled.load(Ordering::Relaxed) {
            return Err("Vorschau abgebrochen".into());
        }
        if let Some(bytes) = batch.take() {
            send(bytes)?;
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("Vorschau fehlgeschlagen: {e}"));
    jobs.finish(&id)?;
    if !matches!(&result, Ok(Ok(()))) {
        stores.release(&id)?;
    }
    result?
}

#[tauri::command]
pub async fn l8engine_preview_cancel(
    jobs: tauri::State<'_, PreviewJobs>,
    stores: tauri::State<'_, crate::preview_store::PreviewStores>,
    id: String,
) -> Result<(), String> {
    jobs.cancel(&id)?;
    crate::preview_store::release_in_background(stores.inner().clone(), id).await
}

#[cfg(test)]
#[path = "preview_tests.rs"]
mod tests;
