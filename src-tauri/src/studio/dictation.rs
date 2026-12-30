use super::host::read;
use crate::ai::requests::AiRequests;
use crate::l8engine::Engine;
use l8engine_engine::cmd::SpeechModel;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::State;
use tauri::ipc::{InvokeBody, Request};

const HEADER: [&[u8]; 5] = [b"WAVEfmt \x10\0\0\0\x01\0\x01\0", &16_000u32.to_le_bytes(), &32_000u32.to_le_bytes(), b"\x02\0\x10\0", b"data"];
const HEADER_BYTES: usize = 44;
const RATE: usize = 16_000;
const MAX_SECONDS: usize = 5 * 60 + 5;
const SURE_SECONDS: f64 = 8.0;
const COMMON: &str = "en";
const ID_HEADER: &str = "x-dictation-id";
const LANGUAGE_HEADER: &str = "x-dictation-language";
const NO_MODEL: &str = "speech-model-missing";
const INVALID: &str = "Ungültige Aufnahme.";
const TOO_LONG: &str = "Die Aufnahme ist länger als 5 Minuten.";
const FAILED: &str = "Die Sprache ließ sich nicht erkennen.";

struct StopOnDrop(Arc<AtomicBool>);

impl Drop for StopOnDrop {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

fn samples(wav: &[u8]) -> Result<Vec<i16>, String> {
    if wav.len() <= HEADER_BYTES || !wav.starts_with(b"RIFF") || wav[8..HEADER_BYTES - 4] != *HEADER.concat() {
        return Err(INVALID.into());
    }
    if wav.len() > HEADER_BYTES + MAX_SECONDS * RATE * 2 {
        return Err(TOO_LONG.into());
    }
    Ok(wav[HEADER_BYTES..].as_chunks().0.iter().map(|sample| i16::from_le_bytes(*sample)).collect())
}

fn explain(error: String) -> String {
    eprintln!("Dictation failed: {error}");
    FAILED.into()
}

fn is_sure(language: Option<&str>, seconds: f64, hint: &str) -> bool {
    seconds >= SURE_SECONDS || language.is_none_or(|language| language == hint || language == COMMON)
}

fn recognise(model: &SpeechModel, sound: &[i16], hint: Option<&str>, stopped: &AtomicBool) -> Result<String, String> {
    let mut speech = model.listen(sound, None, stopped).map_err(explain)?;
    if let Some(hint) = hint.filter(|hint| !is_sure(speech.language.as_deref(), speech.duration, hint)) {
        speech = model.listen(sound, Some(hint), stopped).map_err(explain)?;
    }
    Ok(speech.segments.iter().map(|segment| segment.text.trim()).filter(|text| !text.is_empty()).collect::<Vec<_>>().join(" "))
}

fn header<'a>(request: &'a Request<'_>, name: &str) -> Option<&'a str> {
    request.headers().get(name)?.to_str().ok()
}

fn language(code: &str) -> Option<String> {
    let code = code.split(['-', '_']).next().unwrap_or_default().to_ascii_lowercase();
    (code.len() == 2 && code.bytes().all(|byte| byte.is_ascii_lowercase())).then_some(code)
}

#[tauri::command]
pub async fn studio_dictation(engine: State<'_, Engine>, requests: State<'_, AiRequests>, request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(wav) = request.body() else { return Err(INVALID.into()) };
    let sound = samples(wav)?;
    let id = header(&request, ID_HEADER).ok_or(INVALID)?;
    let hint = header(&request, LANGUAGE_HEADER).and_then(language);
    requests
        .run(id, async {
            let model = read(&engine, |session| Ok(session.speech())).await?.ok_or(NO_MODEL)?;
            let running = StopOnDrop(Arc::default());
            let stopped = running.0.clone();
            tauri::async_runtime::spawn_blocking(move || recognise(&model, &sound, hint.as_deref(), &stopped)).await.map_err(|_| FAILED.to_string())?
        })
        .await
}

#[tauri::command]
pub async fn studio_dictation_prepare(engine: State<'_, Engine>) -> Result<(), String> {
    match read(&engine, |session| Ok(session.speech().filter(|_| !session.is_rendering()))).await? {
        Some(model) => tauri::async_runtime::spawn_blocking(move || model.prepare().map_err(explain)).await.map_err(|_| FAILED.to_string())?,
        None => Ok(()),
    }
}

#[cfg(test)]
#[path = "dictation_tests.rs"]
mod tests;
