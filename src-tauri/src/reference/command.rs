use super::analysis::{self, Analysis, Job, Range};
use super::cache::{self, Entry};
use super::footage::Clip;
use super::measures::Measures;
use super::{profile, sheet};
use crate::ai::requests::AiRequests;
use l8engine_automation::base64;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

pub const KEY_LABEL: &str = "Kennung für compare_style: ";
pub const STYLE_IMAGES: usize = 9;
const EXACT_IMAGES: usize = 16;
pub const CELL_SIDE: u32 = 256;
const READING_SHARE: f64 = 0.9;
const FAILED: &str = "Die Datei ließ sich nicht auswerten.";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reference {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub duration: f64,
    pub start: f64,
    pub end: f64,
    pub still: bool,
    pub profile: String,
    pub sheet: ReferenceSheet,
    pub detailed_sheet: ReferenceSheet,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReferenceSheet {
    pub media_type: String,
    pub data: String,
    pub width: u32,
    pub height: u32,
    pub times: Vec<f64>,
    pub caption: String,
}

pub struct CancelOnDrop(pub Arc<AtomicBool>);

impl Drop for CancelOnDrop {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

fn analyze(path: &Path, range: Option<Range>, job: &Job) -> Result<Entry, String> {
    let clip = Clip::open(path)?;
    let range = range.unwrap_or(Range { start: 0.0, end: analysis::MAX_SECONDS });
    let reading = |share: f64| (job.progress)(share * READING_SHARE);
    let analysis = analysis::run(&clip, range, &Job { cancel: job.cancel, progress: &reading, budget: job.budget })?;
    let sheet = contact_sheet(&clip, &analysis, STYLE_IMAGES, job)?;
    (job.progress)((1.0 + READING_SHARE) / 2.0);
    let detailed_sheet = contact_sheet(&clip, &analysis, EXACT_IMAGES, job)?;
    let (width, height) = analysis.size;
    let reference = Reference {
        name: path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default(),
        width,
        height,
        duration: analysis.duration,
        start: analysis.range.start,
        end: analysis.range.end,
        still: analysis.still,
        profile: profile::text(&analysis),
        sheet,
        detailed_sheet,
    };
    Ok(Entry { reference, measures: Measures::of(&analysis), complete: analysis.complete })
}

fn contact_sheet(clip: &Clip, analysis: &Analysis, images: usize, job: &Job) -> Result<ReferenceSheet, String> {
    let keys = analysis::key_images(analysis, images);
    let (keys, frames) = analysis::images(clip, &keys, CELL_SIDE, job.cancel)?;
    let sheet = sheet::compose(&frames, CELL_SIDE);
    Ok(ReferenceSheet {
        media_type: "image/jpeg".into(),
        data: base64::encode(&sheet.jpeg()?),
        width: sheet.width,
        height: sheet.height,
        times: keys.times(),
        caption: profile::caption(analysis, &keys),
    })
}

pub fn cached(dir: &Path, path: &Path, range: Option<Range>, job: &Job) -> Result<Reference, String> {
    let file = cache::file_of(dir, path, range);
    if let Some(entry) = file.as_deref().and_then(cache::load).filter(|entry| entry.complete) {
        return Ok(entry.reference);
    }
    let mut entry = analyze(path, range, job)?;
    if let Some((file, id)) = file.as_deref().and_then(|file| Some((file, cache::id_of(file)?))) {
        entry.reference.profile.push_str(&format!("\n{KEY_LABEL}{id}"));
        let _ = cache::save(file, &entry);
    }
    Ok(entry.reference)
}

fn valid_range(start: Option<f64>, end: Option<f64>) -> Result<Option<Range>, String> {
    match (start, end) {
        (None, None) => Ok(None),
        (Some(start), Some(end)) if start.is_finite() && end.is_finite() && start >= 0.0 && end > start => Ok(Some(Range { start, end })),
        _ => Err("Ungültiger Ausschnitt".into()),
    }
}

#[tauri::command]
pub async fn reference_analyze(
    app: tauri::AppHandle,
    requests: tauri::State<'_, AiRequests>,
    id: String,
    path: PathBuf,
    start: Option<f64>,
    end: Option<f64>,
    on_progress: tauri::ipc::Channel<f64>,
) -> Result<Reference, String> {
    let range = valid_range(start, end)?;
    let dir = crate::mcp::config::config_dir(&app.config().identifier);
    requests
        .run(&id, async {
            let cancel = Arc::new(AtomicBool::new(false));
            let _guard = CancelOnDrop(cancel.clone());
            tauri::async_runtime::spawn_blocking(move || {
                let progress = |share: f64| {
                    let _ = on_progress.send(share);
                };
                cached(&dir, &path, range, &Job::new(&cancel, &progress))
            })
            .await
            .map_err(|_| FAILED.to_string())?
        })
        .await
}

#[cfg(test)]
#[path = "command_tests.rs"]
mod tests;
