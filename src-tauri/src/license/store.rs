use super::LicenseEnvelope;
use std::time::Duration;

const SERVICE: &str = "com.leon.l8editor.license";
const ACCOUNT: &str = "pro";
const STORAGE_ERROR: &str = "Der System-Schlüsselbund ist nicht verfügbar.";
const KEYCHAIN_TIMEOUT: Duration = Duration::from_secs(30);

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|_| STORAGE_ERROR.to_owned())
}

pub async fn load_license() -> Result<Option<LicenseEnvelope>, String> {
    tokio::time::timeout(
        KEYCHAIN_TIMEOUT,
        tauri::async_runtime::spawn_blocking(|| match entry()?.get_password() {
            Ok(value) => serde_json::from_str(&value)
                .map(Some)
                .map_err(|_| STORAGE_ERROR.to_owned()),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(STORAGE_ERROR.to_owned()),
        }),
    )
    .await
    .map_err(|_| STORAGE_ERROR.to_owned())?
    .map_err(|_| STORAGE_ERROR.to_owned())?
}

pub async fn save_license(license: &LicenseEnvelope) -> Result<(), String> {
    let value = serde_json::to_string(license).map_err(|_| STORAGE_ERROR.to_owned())?;
    tokio::time::timeout(
        KEYCHAIN_TIMEOUT,
        tauri::async_runtime::spawn_blocking(move || {
            entry()?
                .set_password(&value)
                .map_err(|_| STORAGE_ERROR.to_owned())
        }),
    )
    .await
    .map_err(|_| STORAGE_ERROR.to_owned())?
    .map_err(|_| STORAGE_ERROR.to_owned())?
}
