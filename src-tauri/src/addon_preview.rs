use crate::l8engine::Engine;
use l8engine_engine::commands::addons::{self, Preview};
use l8engine_engine::time::Tick;
use serde_json::{Value, json};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use tauri::ipc::{Channel, Response};

const MAX_SIDE: u32 = 480;
const PIXEL_MAGIC: u32 = 0x3846_5245;
const POSTER: f64 = 0.62;
const FAILED: &str = "Die Vorschau konnte nicht erstellt werden.";

#[derive(Clone, Default)]
pub struct AddonPreviews(Arc<AtomicU64>);

impl AddonPreviews {
    fn begin(&self) -> u64 {
        self.0.fetch_add(1, Ordering::Relaxed) + 1
    }

    fn current(&self, turn: u64) -> bool {
        self.0.load(Ordering::Relaxed) == turn
    }
}

struct Pixels {
    width: u32,
    height: u32,
    rgba: Vec<u8>,
}

fn over(front: &mut [u8], behind: &[u8]) {
    for (pixel, below) in front.chunks_exact_mut(4).zip(behind.chunks_exact(4)) {
        let alpha = u32::from(pixel[3]);
        for channel in 0..3 {
            pixel[channel] = ((u32::from(pixel[channel]) * alpha + u32::from(below[channel]) * (255 - alpha) + 127) / 255) as u8;
        }
        pixel[3] = 255;
    }
}

fn still(preview: &Preview) -> Result<Option<Pixels>, String> {
    let Some((comp, time)) = preview.behind else { return Ok(None) };
    let last = preview.session.project.comp(comp).map_or(Tick::ZERO, |c| (c.duration - c.frame_duration()).max(Tick::ZERO));
    let time = Tick::from_seconds_f64(time).min(last);
    let (width, height, rgba) = preview.session.render_rgba8(comp, time, MAX_SIDE).map_err(|error| error.to_string())?;
    Ok(Some(Pixels { width, height, rgba }))
}

fn frame(preview: &Preview, behind: Option<&Pixels>, index: usize) -> Result<Vec<u8>, String> {
    let time = Tick::from_seconds_f64(preview.times.get(index).copied().unwrap_or(0.0));
    let (width, height, mut rgba) = preview.session.render_rgba8_alpha(preview.comp, time, MAX_SIDE, behind.is_some()).map_err(|error| error.to_string())?;
    if let Some(behind) = behind.filter(|behind| (behind.width, behind.height) == (width, height)) {
        over(&mut rgba, &behind.rgba);
    }
    let mut packet = Vec::with_capacity(16 + rgba.len());
    for field in [PIXEL_MAGIC, width, height] {
        packet.extend_from_slice(&field.to_le_bytes());
    }
    packet.extend_from_slice(&rgba);
    packet.extend_from_slice(&u32::try_from(index).unwrap_or(u32::MAX).to_le_bytes());
    Ok(packet)
}

fn order(count: usize) -> Vec<usize> {
    let poster = ((count as f64 * POSTER) as usize).min(count.saturating_sub(1));
    std::iter::once(poster).chain((0..count).filter(|index| *index != poster)).collect()
}

fn plan(preview: &Preview) -> Value {
    json!({
        "width": preview.size[0],
        "height": preview.size[1],
        "frames": preview.times.len(),
        "rate": preview.rate,
        "shown": preview.shown,
        "duration": preview.seconds,
        "start": preview.start,
        "over": preview.over,
        "safe": preview.safe,
        "notes": preview.notes,
        "missing": preview.missing,
    })
}

pub fn render(preview: &Preview, wanted: &(dyn Fn() -> bool + Sync), send: &(dyn Fn(Vec<u8>) -> Result<(), String> + Sync)) -> Result<bool, String> {
    let behind = still(preview)?;
    let order = order(preview.times.len());
    if let Some(poster) = order.first().filter(|_| wanted()) {
        send(frame(preview, behind.as_ref(), *poster)?)?;
    }
    let next = AtomicUsize::new(1);
    let failure = std::sync::Mutex::new(None);
    let work = || {
        while wanted() {
            let Some(index) = order.get(next.fetch_add(1, Ordering::Relaxed)) else { break };
            let sent = catch_unwind(AssertUnwindSafe(|| frame(preview, behind.as_ref(), *index).and_then(send))).unwrap_or_else(|_| Err(FAILED.into()));
            if let Err(error) = sent {
                if let Ok(mut slot) = failure.lock() {
                    slot.get_or_insert(error);
                }
                next.store(order.len(), Ordering::Relaxed);
            }
        }
    };
    let pixels = u64::from(MAX_SIDE) * u64::from(MAX_SIDE);
    crate::preview_pool::each_frame_worker(crate::preview_pool::frame_workers(pixels)?, work)?;
    failure.into_inner().map_err(|_| FAILED)?.map_or_else(|| Ok(wanted()), Err)
}

#[tauri::command]
pub async fn l8engine_addon_preview(
    engine: tauri::State<'_, Engine>,
    previews: tauri::State<'_, AddonPreviews>,
    params: Value,
    on_plan: Channel<Value>,
    on_frame: Channel<Response>,
) -> Result<bool, String> {
    let (engine, previews) = (engine.inner().clone(), previews.inner().clone());
    let turn = previews.begin();
    tauri::async_runtime::spawn_blocking(move || {
        let scratch = engine
            .with(|backend| backend.session().map(|session| addons::scratch(session)))?
            .recv()
            .map_err(|_| "Engine-Verbindung unterbrochen")?
            .ok_or("Keine lokale Engine-Sitzung")?;
        if !previews.current(turn) {
            return Ok(false);
        }
        catch_unwind(AssertUnwindSafe(|| {
            let preview = addons::preview(scratch, &params).map_err(|error| error.to_string())?;
            if !previews.current(turn) {
                return Ok(false);
            }
            on_plan.send(plan(&preview)).map_err(|error| error.to_string())?;
            render(&preview, &|| previews.current(turn), &|packet| on_frame.send(Response::new(packet)).map_err(|error| error.to_string()))
        }))
        .unwrap_or_else(|_| Err(FAILED.into()))
    })
    .await
    .map_err(|error| format!("Vorschau fehlgeschlagen: {error}"))?
}

#[tauri::command]
pub fn l8engine_addon_preview_stop(previews: tauri::State<'_, AddonPreviews>) {
    previews.begin();
}

#[cfg(test)]
#[path = "addon_preview_tests.rs"]
mod tests;
