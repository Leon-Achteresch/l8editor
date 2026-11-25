use serde::{Deserialize, Serialize};
use std::time::Duration;

const SERVICE: &str = "com.leon.l8editor.canva";
const ACCOUNT: &str = "connection";
const KEYCHAIN_TIMEOUT: Duration = Duration::from_secs(30);
const STORAGE_ERROR: &str = "Der System-Schlüsselbund ist nicht verfügbar.";

#[derive(Clone, Serialize, Deserialize)]
pub struct Tokens {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: u64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Connection {
    pub client_id: String,
    pub client_secret: String,
    pub tokens: Option<Tokens>,
}

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|_| STORAGE_ERROR.to_owned())
}

async fn run_keychain<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    // OS unlock/permission prompts must never leave the dialog loading indefinitely.
    tokio::time::timeout(
        KEYCHAIN_TIMEOUT,
        tauri::async_runtime::spawn_blocking(operation),
    )
    .await
    .map_err(|_| STORAGE_ERROR.to_owned())?
    .map_err(|_| STORAGE_ERROR.to_owned())?
}

pub async fn load() -> Result<Option<Connection>, String> {
    run_keychain(|| {
        let text = match entry()?.get_password() {
            Ok(text) => text,
            Err(keyring::Error::NoEntry) => return Ok(None),
            Err(_) => return Err(STORAGE_ERROR.to_owned()),
        };
        // An unreadable entry is treated as missing so the user can enter credentials again.
        Ok(serde_json::from_str(&text).ok())
    })
    .await
}

pub async fn save(connection: &Connection) -> Result<(), String> {
    let text = serde_json::to_string(connection).map_err(|_| STORAGE_ERROR.to_owned())?;
    run_keychain(move || {
        entry()?
            .set_password(&text)
            .map_err(|_| STORAGE_ERROR.to_owned())
    })
    .await
}

pub async fn clear() -> Result<(), String> {
    run_keychain(|| match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err(STORAGE_ERROR.to_owned()),
    })
    .await
}
