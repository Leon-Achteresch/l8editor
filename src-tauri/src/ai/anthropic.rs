use super::keys::{self, Keychain};
use crate::keychain::run_keychain;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;
use tokio::sync::oneshot;

const MESSAGES_URL: &str = "https://api.anthropic.com/v1/messages";
const API_VERSION: &str = "2023-06-01";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(120);
const UNREACHABLE: &str = "Anthropic ist nicht erreichbar. Internetverbindung prüfen.";
const CANCELLED: &str = "Anfrage abgebrochen.";
const MAX_REQUEST_ID_CHARS: usize = 64;

#[derive(Default)]
pub struct AiRequests(Mutex<HashMap<String, oneshot::Sender<()>>>);

impl AiRequests {
    fn register(&self, id: &str) -> Result<oneshot::Receiver<()>, String> {
        if id.is_empty() || id.len() > MAX_REQUEST_ID_CHARS {
            return Err("Ungültige Anfrage".into());
        }
        let (cancel, cancelled) = oneshot::channel();
        let mut requests = self.0.lock().map_err(|_| CANCELLED.to_string())?;
        if requests.contains_key(id) {
            return Err("Ungültige Anfrage".into());
        }
        requests.insert(id.to_string(), cancel);
        Ok(cancelled)
    }

    fn finish(&self, id: &str) -> Option<oneshot::Sender<()>> {
        self.0.lock().ok()?.remove(id)
    }

    pub fn cancel(&self, id: &str) -> bool {
        self.finish(id).is_some_and(|cancel| cancel.send(()).is_ok())
    }

    pub async fn run<T>(
        &self,
        id: &str,
        work: impl std::future::Future<Output = Result<T, String>>,
    ) -> Result<T, String> {
        let cancelled = self.register(id)?;
        let result = tokio::select! {
            result = work => result,
            _ = cancelled => Err(CANCELLED.to_string()),
        };
        self.finish(id);
        result
    }
}

fn error_message(status: u16, data: &Value) -> String {
    match status {
        401 => "Der API-Key ist ungültig.".into(),
        429 => "Zu viele Anfragen. Bitte kurz warten.".into(),
        529 => "Anthropic ist gerade überlastet. Bitte erneut versuchen.".into(),
        _ => match data.pointer("/error/message").and_then(Value::as_str) {
            Some(message) => format!("Anthropic: {message}"),
            None => format!("Anthropic antwortet mit {status}."),
        },
    }
}

pub async fn send(url: &str, key: &str, request: &Value) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .build()
        .map_err(|_| UNREACHABLE.to_string())?;
    let response = client
        .post(url)
        .header("x-api-key", key)
        .header("anthropic-version", API_VERSION)
        .json(request)
        .send()
        .await
        .map_err(|_| UNREACHABLE.to_string())?;
    let status = response.status().as_u16();
    let data: Value = response.json().await.unwrap_or(Value::Null);
    if !response_ok(status) {
        return Err(error_message(status, &data));
    }
    data.get("content")
        .filter(|content| content.is_array())
        .cloned()
        .ok_or_else(|| "Anthropic hat keine gültige Antwort geliefert.".into())
}

fn response_ok(status: u16) -> bool {
    (200..300).contains(&status)
}

#[tauri::command]
pub async fn ai_anthropic_message(
    requests: tauri::State<'_, AiRequests>,
    id: String,
    request: Value,
) -> Result<Value, String> {
    if !request.is_object() {
        return Err("Ungültige Anfrage".into());
    }
    requests
        .run(&id, async {
            let key = run_keychain(|| keys::read(&Keychain, "anthropic"))
                .await?
                .ok_or("Kein Anthropic-API-Key gespeichert.")?;
            send(MESSAGES_URL, &key, &request).await
        })
        .await
}

#[tauri::command]
pub fn ai_cancel(requests: tauri::State<'_, AiRequests>, id: String) -> bool {
    requests.cancel(&id)
}

#[cfg(test)]
#[path = "anthropic_tests.rs"]
mod tests;
