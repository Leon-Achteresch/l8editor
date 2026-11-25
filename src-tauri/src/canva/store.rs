use serde::{Deserialize, Serialize};
use std::time::Duration;

const SERVICE: &str = "com.leon.l8editor.canva";
const ACCOUNT: &str = "connection";
const PART_CHARS: usize = if cfg!(target_os = "windows") {
    600
} else {
    usize::MAX
};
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

fn entry(index: usize) -> Result<keyring::Entry, String> {
    let account = if index == 0 {
        ACCOUNT.to_owned()
    } else {
        format!("{ACCOUNT}.{index}")
    };
    keyring::Entry::new(SERVICE, &account).map_err(|_| STORAGE_ERROR.to_owned())
}

fn split(text: &str, size: usize) -> Vec<String> {
    text.chars()
        .collect::<Vec<_>>()
        .chunks(size)
        .map(|part| part.iter().collect())
        .collect()
}

fn read() -> Result<String, String> {
    let mut text = String::new();
    for index in 0.. {
        match entry(index)?.get_password() {
            Ok(part) => text.push_str(&part),
            Err(keyring::Error::NoEntry) => break,
            Err(_) => return Err(STORAGE_ERROR.to_owned()),
        }
    }
    Ok(text)
}

fn remove_from(start: usize) -> Result<(), String> {
    for index in start.. {
        match entry(index)?.delete_credential() {
            Ok(()) => {}
            Err(keyring::Error::NoEntry) => break,
            Err(_) => return Err(STORAGE_ERROR.to_owned()),
        }
    }
    Ok(())
}

async fn run_keychain<T: Send + 'static>(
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

pub async fn load() -> Result<Option<Connection>, String> {
    run_keychain(|| Ok(serde_json::from_str(&read()?).ok())).await
}

pub async fn save(connection: &Connection) -> Result<(), String> {
    let text = serde_json::to_string(connection).map_err(|_| STORAGE_ERROR.to_owned())?;
    run_keychain(move || {
        let parts = split(&text, PART_CHARS);
        for (index, part) in parts.iter().enumerate() {
            entry(index)?
                .set_password(part)
                .map_err(|_| STORAGE_ERROR.to_owned())?;
        }
        remove_from(parts.len())
    })
    .await
}

pub async fn clear() -> Result<(), String> {
    run_keychain(|| remove_from(0)).await
}

#[cfg(test)]
mod tests {
    use super::split;

    #[test]
    fn splits_long_values_into_parts_that_join_losslessly() {
        let text = "ä".repeat(1500);
        let parts = split(&text, 600);
        assert_eq!(
            parts
                .iter()
                .map(|part| part.chars().count())
                .collect::<Vec<_>>(),
            [600, 600, 300]
        );
        assert_eq!(parts.concat(), text);
        assert_eq!(split("kurz", usize::MAX), ["kurz"]);
    }
}
