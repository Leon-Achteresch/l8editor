use serde_json::Value;
use std::time::Duration;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const READ_TIMEOUT: Duration = Duration::from_secs(120);
const MAX_BODY_BYTES: usize = 32 * 1024 * 1024;
const INTERRUPTED: &str = "Die Antwort des Anbieters wurde unterbrochen.";

pub fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .connect_timeout(CONNECT_TIMEOUT)
        .read_timeout(READ_TIMEOUT)
        .build()
        .map_err(|_| "Der HTTP-Client konnte nicht starten.".into())
}

pub const CONTEXT_TOO_LONG: &str = "Das Gespräch ist zu lang für dieses Modell.";
const CONTEXT_HINTS: [&str; 5] = ["prompt is too long", "context length", "context_length", "context window", "maximum context"];

pub fn exceeds_context(message: &str) -> bool {
    let message = message.to_ascii_lowercase();
    CONTEXT_HINTS.iter().any(|hint| message.contains(hint))
}

pub fn is_success(status: u16) -> bool {
    (200..300).contains(&status)
}

async fn next_chunk(response: &mut reqwest::Response, total: &mut usize) -> Result<Option<Vec<u8>>, String> {
    let Some(chunk) = response.chunk().await.map_err(|_| INTERRUPTED.to_string())? else {
        return Ok(None);
    };
    *total += chunk.len();
    if *total > MAX_BODY_BYTES {
        return Err("Die Antwort des Anbieters ist zu groß.".into());
    }
    Ok(Some(chunk.to_vec()))
}

pub async fn read_json(mut response: reqwest::Response) -> Value {
    let mut body = Vec::new();
    let mut total = 0;
    while let Ok(Some(chunk)) = next_chunk(&mut response, &mut total).await {
        body.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&body).unwrap_or(Value::Null)
}

pub async fn read_text(mut response: reqwest::Response) -> Result<String, String> {
    let mut body = Vec::new();
    let mut total = 0;
    while let Some(chunk) = next_chunk(&mut response, &mut total).await? {
        body.extend_from_slice(&chunk);
    }
    String::from_utf8(body).map_err(|_| "Die Antwort des Anbieters ist kein Text.".into())
}

pub async fn read_sse(
    mut response: reqwest::Response,
    mut on_event: impl FnMut(&str, &str) -> Result<(), String>,
) -> Result<(), String> {
    let mut buffer = Vec::new();
    let mut total = 0;
    while let Some(chunk) = next_chunk(&mut response, &mut total).await? {
        buffer.extend(chunk.into_iter().filter(|byte| *byte != b'\r'));
        while let Some(end) = buffer.windows(2).position(|pair| pair == b"\n\n") {
            let frame: Vec<u8> = buffer.drain(..end + 2).collect();
            dispatch(&frame, &mut on_event)?;
        }
    }
    dispatch(&buffer, &mut on_event)
}

fn dispatch(frame: &[u8], on_event: &mut impl FnMut(&str, &str) -> Result<(), String>) -> Result<(), String> {
    let text = String::from_utf8_lossy(frame);
    let mut event = "message";
    let mut data = Vec::new();
    for line in text.lines() {
        if let Some(name) = line.strip_prefix("event:") {
            event = name.trim();
        } else if let Some(value) = line.strip_prefix("data:") {
            data.push(value.strip_prefix(' ').unwrap_or(value));
        }
    }
    if data.is_empty() {
        return Ok(());
    }
    on_event(event, &data.join("\n"))
}
