use super::keys::{self, Keychain};
use crate::keychain::run_keychain;
use serde_json::Value;
use std::time::Duration;

const MESSAGES_URL: &str = "https://api.anthropic.com/v1/messages";
const API_VERSION: &str = "2023-06-01";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(120);
const UNREACHABLE: &str = "Anthropic ist nicht erreichbar. Internetverbindung prüfen.";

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
pub async fn ai_anthropic_message(request: Value) -> Result<Value, String> {
    if !request.is_object() {
        return Err("Ungültige Anfrage".into());
    }
    let key = run_keychain(|| keys::read(&Keychain, "anthropic"))
        .await?
        .ok_or("Kein Anthropic-API-Key gespeichert.")?;
    send(MESSAGES_URL, &key, &request).await
}

#[cfg(test)]
#[path = "anthropic_tests.rs"]
mod tests;
