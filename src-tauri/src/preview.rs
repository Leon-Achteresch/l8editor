//! Native preview production is independent of WebView timers and window focus.
use l8engine_engine::{
    Session,
    project::{ItemId, Project},
    render::{Accelerator, ExprHost, FootageSource, LayerCache, RenderOpts, Renderer, frame_size},
    time::Tick,
};
use serde::Deserialize;
use std::collections::{HashMap, VecDeque};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::ipc::{Channel, Response};

const MAX_FRAMES: usize = 20_000;
const MAX_SIDE: u32 = 960;
const MAX_BYTES: usize = 256 * 1024 * 1024;
const LAYER_CACHE_BYTES: usize = 128 * 1024 * 1024;
const PACKET_MAGIC: u32 = 0x38505256;
const REFERENCE_MAGIC: u32 = 0x38505252;
const RECENT_CANCELLATIONS: usize = 32;

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewRequest {
    pub id: String,
    pub comp: u64,
    pub frames: Vec<u32>,
    pub frame_rate: f64,
    pub max_side: u32,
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
        {
            return Err("Ungültiger Vorschauauftrag".into());
        }
        Ok(())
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
        let scale = (request.max_side as f64 / c.width.max(c.height).max(1) as f64).min(1.0);
        let (width, height) = frame_size(c.width, c.height, scale);
        let bytes = width as usize * height as usize * 4;
        if request.frames.len() > MAX_BYTES / bytes {
            return Err("Vorschau überschreitet das Speicherbudget. Bitte Auflösung oder Bereich verkleinern.".into());
        }
        Ok(Self {
            project: session.project.clone(),
            comp,
            footage: session.footage.clone(),
            expr: session.expr.clone(),
            accel: session.accel.clone(),
            // A cancelled snapshot must not repopulate the live cache after an edit/purge.
            cache: Arc::new(LayerCache::new(LAYER_CACHE_BYTES)),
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
        mut send: impl FnMut(Vec<u8>) -> Result<(), String>,
    ) -> Result<(), String> {
        let reuse = crate::preview_reuse::reusable_comp(&self.project, self.comp);
        let mut rendered = HashMap::new();
        for &frame in &request.frames {
            if cancelled.load(Ordering::Relaxed) {
                return Ok(());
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
                let mut packet = Vec::with_capacity(16);
                for value in [REFERENCE_MAGIC, frame, previous, 0] {
                    packet.extend_from_slice(&value.to_le_bytes());
                }
                send(packet)?;
                continue;
            }
            let (width, height, rgba) = self.render(frame, request.frame_rate);
            if cancelled.load(Ordering::Relaxed) {
                return Ok(());
            }
            let mut packet = Vec::with_capacity(16 + rgba.len());
            for value in [PACKET_MAGIC, frame, width, height] {
                packet.extend_from_slice(&value.to_le_bytes());
            }
            packet.extend_from_slice(&rgba);
            send(packet)?;
            if let Some(key) = signature {
                rendered.insert(key, frame);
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
    request: PreviewRequest,
    on_frame: Channel<Response>,
) -> Result<(), String> {
    request.validate()?;
    let cancelled = jobs.start(&request.id)?;
    let sender = engine.clone_sender();
    let id = request.id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        if cancelled.load(Ordering::Relaxed) {
            return Err("Vorschau abgebrochen".into());
        }
        let source = crate::l8engine::Engine::preview_source(sender, &request)?;
        let mut batch = crate::preview_batch::PreviewBatch::default();
        let send = |bytes| {
            on_frame
                .send(Response::new(bytes))
                .map_err(|e| e.to_string())
        };
        source.produce(&request, &cancelled, |packet| {
            if let Some(bytes) = batch.push(packet) {
                send(bytes)?;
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
    result?
}

#[tauri::command]
pub fn l8engine_preview_cancel(
    jobs: tauri::State<'_, PreviewJobs>,
    id: String,
) -> Result<(), String> {
    jobs.cancel(&id)
}

#[cfg(test)]
#[path = "preview_tests.rs"]
mod tests;
