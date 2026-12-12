use super::chat::endpoint;
use super::http::{is_success, read_json, read_text};
use super::openai_compatible::{error_message, request, unreachable};
use super::profiles::{Endpoint, ProfileId, Protocol};
use super::requests::AiRequests;
use crate::l8engine::Engine;
use serde_json::json;
use std::time::Duration;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const READ_TIMEOUT: Duration = Duration::from_secs(600);
const MAX_UPLOAD_BYTES: usize = 25 * 1024 * 1024;
const MAX_MODEL_CHARS: usize = 200;
const BOUNDARY: &str = "l8editor-speech-7f3c9a1e";
const NO_TRANSCRIPTION: &str = "Anthropic bietet keine Transkription. Ein OpenAI-kompatibles Profil wählen.";

fn valid_model(model: &str) -> Result<&str, String> {
    let model = model.trim();
    if model.is_empty() || model.chars().count() > MAX_MODEL_CHARS || model.chars().any(char::is_control) {
        return Err("Gültigen Modellnamen angeben.".into());
    }
    Ok(model)
}

fn multipart(model: &str, wav: &[u8]) -> Vec<u8> {
    let field = |name: &str, value: &str| format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n");
    let mut body = Vec::with_capacity(wav.len() + 512);
    body.extend_from_slice(field("model", model).as_bytes());
    body.extend_from_slice(field("response_format", "srt").as_bytes());
    body.extend_from_slice(
        format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"speech.wav\"\r\nContent-Type: audio/wav\r\n\r\n").as_bytes(),
    );
    body.extend_from_slice(wav);
    body.extend_from_slice(format!("\r\n--{BOUNDARY}--\r\n").as_bytes());
    body
}

pub async fn transcribe(endpoint: &Endpoint, model: &str, wav: &[u8]) -> Result<String, String> {
    if endpoint.protocol == Protocol::Anthropic {
        return Err(NO_TRANSCRIPTION.into());
    }
    let model = valid_model(model)?;
    if wav.len() > MAX_UPLOAD_BYTES {
        return Err("Der Ton ist zu lang für eine Transkription (höchstens 25 MB).".into());
    }
    let url = format!("{}/audio/transcriptions", endpoint.base_url);
    let client = reqwest::Client::builder()
        .connect_timeout(CONNECT_TIMEOUT)
        .read_timeout(READ_TIMEOUT)
        .build()
        .map_err(|_| "Der HTTP-Client konnte nicht starten.".to_string())?;
    let builder = client
        .post(url)
        .header(reqwest::header::CONTENT_TYPE, format!("multipart/form-data; boundary={BOUNDARY}"))
        .body(multipart(model, wav));
    let response = request(endpoint, builder).send().await.map_err(|error| {
        if error.is_timeout() {
            format!("{} antwortet nicht rechtzeitig.", endpoint.label)
        } else {
            unreachable(endpoint)
        }
    })?;
    let status = response.status().as_u16();
    if !is_success(status) {
        return Err(error_message(endpoint, status, &read_json(response).await));
    }
    let srt = read_text(response).await?;
    if srt.trim().is_empty() {
        return Err("Keine Sprache erkannt.".into());
    }
    Ok(srt)
}

async fn speech_mix(engine: Engine, comp: u64) -> Result<Vec<u8>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let file = tempfile::Builder::new().prefix("l8editor-speech").suffix(".wav").tempfile().map_err(|_| "Temporäre Tondatei konnte nicht angelegt werden.".to_string())?;
        let path = file.path().to_string_lossy().into_owned();
        engine.call("audio.speechMix".into(), json!({"comp": comp, "path": path}))?;
        std::fs::read(file.path()).map_err(|_| "Tondatei konnte nicht gelesen werden.".to_string())
    })
    .await
    .map_err(|error| format!("Tonmischung fehlgeschlagen: {error}"))?
}

#[tauri::command]
pub async fn ai_transcribe(
    engine: tauri::State<'_, Engine>,
    requests: tauri::State<'_, AiRequests>,
    id: String,
    profile: ProfileId,
    model: String,
    comp: u64,
) -> Result<String, String> {
    let engine = engine.inner().clone();
    requests
        .run(&id, async {
            let endpoint = endpoint(profile).await?;
            if endpoint.protocol == Protocol::Anthropic {
                return Err(NO_TRANSCRIPTION.into());
            }
            valid_model(&model)?;
            let wav = speech_mix(engine, comp).await?;
            transcribe(&endpoint, &model, &wav).await
        })
        .await
}

#[cfg(test)]
#[path = "transcribe_tests.rs"]
mod tests;
