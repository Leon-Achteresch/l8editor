use std::time::Duration;

const KEYCHAIN_TIMEOUT: Duration = Duration::from_secs(30);
pub const STORAGE_ERROR: &str = "Der System-Schlüsselbund ist nicht verfügbar.";

pub async fn run_keychain<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tokio::time::timeout(
        KEYCHAIN_TIMEOUT,
        tauri::async_runtime::spawn_blocking(operation),
    )
    .await
    .map_err(|_| STORAGE_ERROR.to_owned())?
    .map_err(|_| STORAGE_ERROR.to_owned())?
}
