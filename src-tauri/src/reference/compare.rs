use super::analysis::{self, Analysis, Job, MAX_SECONDS, Range};
use super::cache::{self, Entry};
use super::command::{CELL_SIDE, CancelOnDrop, STYLE_IMAGES};
use super::composition::Composition;
use super::film::Film;
use super::measures::{Check, Measures};
use super::profile::{self, easing_value};
use super::sheet;
use crate::ai::agent::ToolOutput;
use crate::l8engine::Engine;
use l8engine_automation::{base64, encode_png};
use serde_json::Value;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const UNKNOWN: &str = "Die Auswertung dieser Vorlage liegt nicht mehr vor. Prüfe stattdessen mit render_preview.";
const UNREAD_SECONDS: f64 = 1.0;
const INCOMPLETE: &str = "Die Komposition ließ sich nicht vollständig messen. Prüfe sie mit render_preview.";
const NO_SESSION: &str = "Keine lokale Engine-Sitzung";
const INTERRUPTED: &str = "Der Vergleich wurde unterbrochen.";

pub async fn run(engine: &Engine, folder: &Path, input: &Value) -> Result<ToolOutput, String> {
    let entry = input.get("reference").and_then(Value::as_str).and_then(|id| cache::find(folder, id)).ok_or(UNKNOWN)?;
    let wanted = input.get("comp").cloned();
    let captured = engine.with(move |backend| Composition::capture(backend.session().ok_or(NO_SESSION)?, wanted.as_ref()))?;
    let cancel = Arc::new(AtomicBool::new(false));
    let _guard = CancelOnDrop(cancel.clone());
    tauri::async_runtime::spawn_blocking(move || compare(&captured.recv().map_err(|_| INTERRUPTED)??, &entry, &Job::new(&cancel, &|_| {})))
        .await
        .map_err(|_| INTERRUPTED.to_string())?
}

fn compare(composition: &Composition, entry: &Entry, job: &Job) -> Result<ToolOutput, String> {
    let analysis = analysis::run(composition, Range { start: 0.0, end: MAX_SECONDS }, job)?;
    if !analysis.complete {
        return Err(INCOMPLETE.into());
    }
    let checks = entry.measures.compare(&Measures { seconds: composition.duration(), ..Measures::of(&analysis) });
    let (keys, frames) = analysis::images(composition, &analysis::key_images(&analysis, STYLE_IMAGES), CELL_SIDE, job.cancel)?;
    let sheet = sheet::compose(&frames, CELL_SIDE);
    let png = encode_png(sheet.width, sheet.height, sheet.rgba(), 0).map_err(|error| error.to_string())?;
    let mut lines = vec![report(&composition.name, &checks, &analysis), profile::caption(&analysis, &keys)];
    if analysis.range.end + UNREAD_SECONDS < composition.duration() {
        lines.push(format!("Gemessen sind nur die ersten {} von {}.", profile::seconds(analysis.range.end), profile::seconds(composition.duration())));
    }
    Ok(ToolOutput { text: lines.join("\n"), image: Some(base64::encode(&png)) })
}

fn report(name: &str, checks: &[Check], analysis: &Analysis) -> String {
    let (passed, failed): (Vec<&Check>, Vec<&Check>) = checks.iter().partition(|check| check.passed);
    let mut lines = vec![format!("„{name}“: {} von {} Werten passen zur Vorlage.", passed.len(), checks.len())];
    if failed.is_empty() {
        lines.push("Nichts nachzubessern.".into());
        return lines.join("\n");
    }
    lines.extend(failed.iter().map(|check| format!("- {}: {} statt {}. Abhilfe: {}.", check.name, check.found, check.wanted, check.advice)));
    if !passed.is_empty() {
        lines.push(format!("Passt: {}", passed.iter().map(|check| check.name).collect::<Vec<_>>().join(", ")));
    }
    if !analysis.events.is_empty() {
        lines.push(format!("Gemessene Phasen (Anfang+Dauer): {}", profile::phases(analysis, |event| Some(easing_value(event.easing)))));
    }
    lines.join("\n")
}

#[cfg(test)]
#[path = "compare_tests.rs"]
mod tests;
