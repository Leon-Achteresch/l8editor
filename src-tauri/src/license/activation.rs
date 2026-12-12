use super::LicenseEnvelope;
use serde_json::{Value, json};
use std::time::Duration;

pub const ACTIVATION_URL: &str = "https://l8editor.app/api/license";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const MAX_KEY_CHARS: usize = 200;
const MAX_ERROR_CHARS: usize = 300;
const OFFLINE: &str = "Die Lizenz konnte nicht online aktiviert werden. Prüfe die Verbindung oder lade die Lizenzdatei von der Website.";
const INVALID_ANSWER: &str = "Die Lizenzausstellung hat ungültig geantwortet.";

fn clean(text: &str) -> &str {
    text.trim_start_matches('\u{feff}').trim()
}

pub fn is_purchase_key(text: &str) -> bool {
    let key = clean(text);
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
        .json(&json!({ "key": clean(key) }))
        .send()
        .await
        .map_err(|_| OFFLINE.to_owned())?;
    if response.status().is_success() {
        let body: Value = response.json().await.map_err(|_| INVALID_ANSWER.to_owned())?;
        return serde_json::from_value(body).map_err(|_| INVALID_ANSWER.to_owned());
    }
    let body: Option<Value> = response.json().await.ok();
    Err(body
        .as_ref()
        .and_then(|body| body.get("error"))
        .and_then(Value::as_str)
        .map(|error| error.chars().take(MAX_ERROR_CHARS).collect())
        .unwrap_or_else(|| OFFLINE.to_owned()))
}

#[cfg(test)]
#[path = "activation_tests.rs"]
mod tests;
