use super::host::read;
use super::tools::speech::Speech;
use crate::ai::requests::AiRequests;
use crate::l8engine::Engine;
use l8engine_engine::Session;
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, State};

const FOLDER: &str = "Diktat";
const HEADER_BYTES: usize = 44;
const RATE: usize = 16_000;
const MAX_SECONDS: usize = 5 * 60 + 5;
const MAX_BYTES: usize = HEADER_BYTES + MAX_SECONDS * RATE * 2;
const POLL: Duration = Duration::from_millis(40);
const SURE_SECONDS: f64 = 8.0;
const COMMON: &str = "en";
const TRANSCRIBE: &str = "speech.transcribe";
const ID_HEADER: &str = "x-dictation-id";
const LANGUAGE_HEADER: &str = "x-dictation-language";
const NO_MODEL: &str = "speech-model-missing";
const INVALID: &str = "Ungültige Aufnahme.";
const TOO_LONG: &str = "Die Aufnahme ist länger als 5 Minuten.";
const NOT_KEPT: &str = "Die Aufnahme konnte nicht zwischengespeichert werden. Prüfe den freien Speicherplatz.";
const FAILED: &str = "Die Sprache ließ sich nicht erkennen.";
const STOPPED: &str = "Abgebrochen.";

struct Ears {
    models: Option<PathBuf>,
    model: String,
}

struct StopOnDrop(Arc<AtomicBool>);

impl Drop for StopOnDrop {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_cache_dir().map(|cache| cache.join(FOLDER)).map_err(|_| NOT_KEPT.to_string())
}

fn check(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() <= HEADER_BYTES || !bytes.starts_with(b"RIFF") || &bytes[8..12] != b"WAVE" {
        return Err(INVALID.into());
    }
    if bytes.len() > MAX_BYTES { Err(TOO_LONG.into()) } else { Ok(()) }
}

fn keep(folder: &Path, bytes: &[u8]) -> Result<tempfile::TempPath, String> {
    let written = || {
        std::fs::create_dir_all(folder)?;
        let mut file = tempfile::Builder::new().suffix(".wav").tempfile_in(folder)?;
        std::io::Write::write_all(&mut file, bytes)?;
        Ok::<_, std::io::Error>(file.into_temp_path())
    };
    written().map_err(|_| NOT_KEPT.to_string())
}

fn explain(error: String) -> String {
    if error.contains("no speech model") {
        return NO_MODEL.into();
    }
    log(&error);
    FAILED.into()
}

fn log(error: &str) {
    eprintln!("Dictation failed: {error}");
}

fn transcribe(session: &mut Session, item: &Value, language: Option<&str>, stopped: &AtomicBool) -> Result<Speech, String> {
    let started = session.execute_checked(TRANSCRIBE, json!({"item": item, "language": language})).map_err(|error| explain(error.to_string()))?;
    let job = started["job"].as_str().ok_or(FAILED)?.to_string();
    while !session.poll_job(&job) {
        if stopped.load(Ordering::Relaxed) {
            session.cancel_job(&job);
            session.wait_jobs();
            return Err(STOPPED.into());
        }
        std::thread::sleep(POLL);
    }
    let record = session.job_log.iter().rev().find(|record| record.id == job).ok_or(FAILED)?;
    if record.status != "done" {
        return Err(explain(record.message.clone()));
    }
    serde_json::from_value(record.result.clone()).map_err(|error| explain(error.to_string()))
}

fn is_sure(speech: &Speech, hint: &str) -> bool {
    speech.duration >= SURE_SECONDS || speech.language.as_deref().is_none_or(|language| language == hint || language == COMMON)
}

fn text(speech: &Speech) -> String {
    speech.segments.iter().map(|segment| segment.text.trim()).filter(|text| !text.is_empty()).collect::<Vec<_>>().join(" ")
}

fn recognise(folder: &Path, bytes: &[u8], ears: Ears, hint: Option<&str>, stopped: &AtomicBool) -> Result<String, String> {
    let file = keep(folder, bytes)?;
    let mut session = l8engine_host::session();
    session.models_dir = ears.models;
    session.prefs.speech.model = ears.model;
    session.prefs.disk.disk_cache_enabled = false;
    let imported = session.execute_checked("file.import", json!({"paths": [file.to_string_lossy()]})).map_err(|error| explain(error.to_string()))?;
    let item = &imported["items"][0];
    let mut speech = transcribe(&mut session, item, None, stopped)?;
    if let Some(hint) = hint.filter(|hint| !is_sure(&speech, hint)) {
        speech = transcribe(&mut session, item, Some(hint), stopped)?;
    }
    Ok(text(&speech))
}

fn header<'a>(request: &'a Request<'_>, name: &str) -> Option<&'a str> {
    request.headers().get(name)?.to_str().ok()
}

fn language(code: &str) -> Option<String> {
    let code = code.split(['-', '_']).next().unwrap_or_default().to_ascii_lowercase();
    (code.len() == 2 && code.bytes().all(|byte| byte.is_ascii_lowercase())).then_some(code)
}

#[tauri::command]
pub async fn studio_dictation(app: AppHandle, engine: State<'_, Engine>, requests: State<'_, AiRequests>, request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err(INVALID.into()) };
    check(bytes)?;
    let id = header(&request, ID_HEADER).ok_or(INVALID)?;
    let hint = header(&request, LANGUAGE_HEADER).and_then(language);
    let (folder, bytes) = (folder(&app)?, bytes.clone());
    requests
        .run(id, async {
            let ears = read(&engine, |session| Ok(Ears { models: session.models_dir(), model: session.prefs.speech.model.clone() })).await?;
            let running = StopOnDrop(Arc::default());
            let stopped = running.0.clone();
            tauri::async_runtime::spawn_blocking(move || recognise(&folder, &bytes, ears, hint.as_deref(), &stopped)).await.map_err(|_| FAILED.to_string())?
        })
        .await
}

#[tauri::command]
pub async fn studio_dictation_prepare(engine: State<'_, Engine>) -> Result<(), String> {
    match read(&engine, |session| Ok(session.speech_preparation())).await? {
        Some(prepare) => tauri::async_runtime::spawn_blocking(prepare).await.map_err(|_| FAILED.to_string()),
        None => Ok(()),
    }
}

fn remove_leftovers(folder: &Path) {
    match std::fs::remove_dir_all(folder) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => log(&error.to_string()),
        _ => {}
    }
}

pub fn clean_up(app: &AppHandle) {
    super::skills::store::clean_up(&super::commands::root(app));
    if let Ok(folder) = folder(app) {
        std::thread::spawn(move || remove_leftovers(&folder));
    }
}

#[cfg(test)]
#[path = "dictation_tests.rs"]
mod tests;
