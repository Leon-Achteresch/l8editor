use super::LicenseEnvelope;
use serde_json::{Value, json};
use std::time::Duration;

pub const ACTIVATION_URL: &str = "https://l8editor.app/api/license";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const MAX_KEY_CHARS: usize = 200;
const MAX_ERROR_CHARS: usize = 300;
const OFFLINE: &str = "Die Lizenz konnte nicht online aktiviert werden. Prüfe die Verbindung oder lade die Lizenzdatei von der Website.";
const INVALID_ANSWER: &str = "Die Lizenzausstellung hat ungültig geantwortet.";

pub fn is_purchase_key(text: &str) -> bool {
    let key = text.trim();
    !key.is_empty()
        && key.chars().count() <= MAX_KEY_CHARS
        && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

pub async fn exchange_purchase_key(url: &str, key: &str) -> Result<LicenseEnvelope, String> {
    let client = reqwest::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .build()
        .map_err(|_| OFFLINE.to_owned())?;
    let response = client
        .post(url)
        .json(&json!({ "key": key.trim() }))
        .send()
        .await
        .map_err(|_| OFFLINE.to_owned())?;
    let success = response.status().is_success();
    let body: Value = response.json().await.map_err(|_| INVALID_ANSWER.to_owned())?;
    if success {
        return serde_json::from_value(body).map_err(|_| INVALID_ANSWER.to_owned());
    }
    Err(body
        .get("error")
        .and_then(Value::as_str)
        .map(|error| error.chars().take(MAX_ERROR_CHARS).collect())
        .unwrap_or_else(|| INVALID_ANSWER.to_owned()))
}

#[cfg(test)]
#[path = "activation_tests.rs"]
mod tests;
