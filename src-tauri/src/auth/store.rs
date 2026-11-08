use super::types::{AuthConfig, StoredSession};
use std::time::Duration;

const SERVICE: &str = "com.leon.l8editor.authentication";
const KEYCHAIN_TIMEOUT: Duration = Duration::from_secs(30);

fn entry(config: &AuthConfig) -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, &config.project_id).map_err(|_| "AUTH_STORAGE".to_owned())
}

async fn run_keychain<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    // OS unlock/permission prompts must never leave the app loading indefinitely.
    tokio::time::timeout(
        KEYCHAIN_TIMEOUT,
        tauri::async_runtime::spawn_blocking(operation),
    )
    .await
    .map_err(|_| "AUTH_STORAGE".to_owned())?
    .map_err(|_| "AUTH_STORAGE".to_owned())?
}

pub async fn load(config: &AuthConfig) -> Result<Option<StoredSession>, String> {
    let config = config.clone();
    run_keychain(move || {
        let text = match entry(&config)?.get_password() {
            Ok(text) => text,
            Err(keyring::Error::NoEntry) => return Ok(None),
            Err(_) => return Err("AUTH_STORAGE".to_owned()),
        };
        serde_json::from_str(&text)
            .map(Some)
            .map_err(|_| "AUTH_STORAGE".to_owned())
    })
    .await
}

pub async fn save(config: &AuthConfig, session: &StoredSession) -> Result<(), String> {
    let config = config.clone();
    let text = serde_json::to_string(session).map_err(|_| "AUTH_STORAGE".to_owned())?;
    run_keychain(move || {
        entry(&config)?
            .set_password(&text)
            .map_err(|_| "AUTH_STORAGE".to_owned())
    })
    .await
}

pub async fn clear(config: &AuthConfig) -> Result<(), String> {
    let config = config.clone();
    run_keychain(move || match entry(&config)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("AUTH_STORAGE".to_owned()),
    })
    .await
}
