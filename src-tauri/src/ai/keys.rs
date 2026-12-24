use crate::keychain::{STORAGE_ERROR, run_keychain};

const SERVICE: &str = "com.leon.l8editor.ai";
const PROVIDERS: &[&str] = &["anthropic"];
const MIN_KEY_CHARS: usize = 12;
const MAX_KEY_CHARS: usize = 512;
const VISIBLE_CHARS: usize = 4;

pub trait SecretStore {
    fn get(&self, account: &str) -> Result<Option<String>, String>;
    fn set(&self, account: &str, secret: &str) -> Result<(), String>;
    fn delete(&self, account: &str) -> Result<(), String>;
}

pub struct Keychain;

impl Keychain {
    fn entry(account: &str) -> Result<keyring::Entry, String> {
        keyring::Entry::new(SERVICE, account).map_err(|_| STORAGE_ERROR.to_owned())
    }
}

impl SecretStore for Keychain {
    fn get(&self, account: &str) -> Result<Option<String>, String> {
        match Self::entry(account)?.get_password() {
            Ok(secret) => Ok(Some(secret)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(STORAGE_ERROR.to_owned()),
        }
    }

    fn set(&self, account: &str, secret: &str) -> Result<(), String> {
        Self::entry(account)?
            .set_password(secret)
            .map_err(|_| STORAGE_ERROR.to_owned())
    }

    fn delete(&self, account: &str) -> Result<(), String> {
        match Self::entry(account)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(STORAGE_ERROR.to_owned()),
        }
    }
}

#[derive(Debug, PartialEq, Eq, serde::Serialize)]
pub struct KeyStatus {
    pub set: bool,
    pub last4: Option<String>,
}

fn account(provider: &str) -> Result<&str, String> {
    PROVIDERS
        .iter()
        .find(|known| **known == provider)
        .copied()
        .ok_or_else(|| format!("Unbekannter Anbieter `{provider}`"))
}

pub fn valid_key(key: &str, min_chars: usize) -> Result<&str, String> {
    let key = key.trim();
    let printable = key.chars().all(|c| c.is_ascii_graphic());
    let length = key.chars().count();
    if !(min_chars..=MAX_KEY_CHARS).contains(&length) || !printable {
        return Err("Der API-Key ist ungültig.".into());
    }
    Ok(key)
}

pub fn status_of(secret: Option<&str>) -> KeyStatus {
    let last4 = secret.filter(|secret| secret.chars().count() >= MIN_KEY_CHARS).map(|secret| {
        let chars: Vec<char> = secret.chars().collect();
        chars[chars.len().saturating_sub(VISIBLE_CHARS)..].iter().collect()
    });
    KeyStatus { set: secret.is_some(), last4 }
}

pub fn status(store: &impl SecretStore, provider: &str) -> Result<KeyStatus, String> {
    Ok(status_of(store.get(account(provider)?)?.as_deref()))
}

pub fn set(store: &impl SecretStore, provider: &str, key: &str) -> Result<KeyStatus, String> {
    let key = valid_key(key, MIN_KEY_CHARS)?;
    store.set(account(provider)?, key)?;
    Ok(status_of(Some(key)))
}

pub fn delete(store: &impl SecretStore, provider: &str) -> Result<KeyStatus, String> {
    store.delete(account(provider)?)?;
    Ok(status_of(None))
}

pub fn read(store: &impl SecretStore, provider: &str) -> Result<Option<String>, String> {
    store.get(account(provider)?)
}

#[tauri::command]
pub async fn ai_key_status(provider: String) -> Result<KeyStatus, String> {
    run_keychain(move || status(&Keychain, &provider)).await
}

#[tauri::command]
pub async fn ai_key_set(provider: String, key: String) -> Result<KeyStatus, String> {
    run_keychain(move || set(&Keychain, &provider, &key)).await
}

#[tauri::command]
pub async fn ai_key_delete(provider: String) -> Result<KeyStatus, String> {
    run_keychain(move || delete(&Keychain, &provider)).await
}

#[cfg(test)]
#[path = "keys_tests.rs"]
mod tests;
