use super::cli::{CliKind, DEFAULT_MODEL};
use super::keys::{self, Keychain, SecretStore};
use crate::keychain::run_keychain;
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const CLAUDE_CODE_PROFILE: bool = cfg!(feature = "claude-code");
const NOT_OFFERED: &str = "Dieser Anbieter ist nicht verfügbar. Wähle im KI-Chat einen anderen.";
const CUSTOM_ACCOUNT: &str = "custom-endpoint";
const OLLAMA_URL: &str = "http://localhost:11434/v1";
const LM_STUDIO_URL: &str = "http://localhost:1234/v1";
const ANTHROPIC_MODEL: &str = "claude-sonnet-5-5";
const MAX_URL_CHARS: usize = 2048;
const THIS_DEVICE: [&str; 3] = ["localhost", "127.0.0.1", "[::1]"];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProfileId {
    Codex,
    Claude,
    Anthropic,
    Ollama,
    Lmstudio,
    Custom,
}

impl ProfileId {
    pub fn cli(self) -> Result<Option<CliKind>, String> {
        self.cli_when(CLAUDE_CODE_PROFILE)
    }

    fn cli_when(self, claude_code: bool) -> Result<Option<CliKind>, String> {
        match self {
            Self::Codex => Ok(Some(CliKind::Codex)),
            Self::Claude if claude_code => Ok(Some(CliKind::Claude)),
            Self::Claude => Err(NOT_OFFERED.into()),
            Self::Anthropic | Self::Ollama | Self::Lmstudio | Self::Custom => Ok(None),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Protocol {
    Anthropic,
    OpenAiCompatible,
}

#[derive(Clone)]
pub struct Endpoint {
    pub label: String,
    pub base_url: String,
    pub key: Option<String>,
    pub protocol: Protocol,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CustomEndpoint {
    base_url: String,
    key: Option<String>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileInfo {
    pub id: ProfileId,
    pub label: &'static str,
    pub needs_key: bool,
    pub ready: bool,
    pub base_url: Option<String>,
    pub key_last4: Option<String>,
    pub default_model: Option<&'static str>,
}

fn label(id: ProfileId) -> &'static str {
    match id {
        ProfileId::Codex => "ChatGPT (über Codex)",
        ProfileId::Claude => "Claude (über Claude Code)",
        ProfileId::Anthropic => "Anthropic (API-Key)",
        ProfileId::Ollama => "Ollama",
        ProfileId::Lmstudio => "LM Studio",
        ProfileId::Custom => "Eigener Endpunkt",
    }
}

fn read_custom(store: &impl SecretStore) -> Result<Option<CustomEndpoint>, String> {
    let Some(text) = store.get(CUSTOM_ACCOUNT)? else { return Ok(None) };
    Ok(serde_json::from_str(&text).ok())
}

pub fn valid_base_url(url: &str) -> Result<String, String> {
    let url = url.trim().trim_end_matches('/');
    let parsed = reqwest::Url::parse(url).map_err(|_| "Ungültige Adresse".to_string())?;
    let scheme_ok = matches!(parsed.scheme(), "http" | "https");
    let plain = parsed.username().is_empty() && parsed.password().is_none() && parsed.query().is_none() && parsed.fragment().is_none();
    if !scheme_ok || !plain || parsed.host_str().is_none() || url.len() > MAX_URL_CHARS {
        return Err("Ungültige Adresse".into());
    }
    Ok(url.to_string())
}

pub enum Receiver {
    Cli(CliKind),
    Api(Endpoint),
}

impl Receiver {
    pub fn read(store: &impl SecretStore, profile: ProfileId) -> Result<Self, String> {
        match profile.cli()? {
            Some(kind) => Ok(Self::Cli(kind)),
            None => resolve(store, profile).map(Self::Api),
        }
    }

    pub async fn of(profile: ProfileId) -> Result<Self, String> {
        run_keychain(move || Self::read(&Keychain, profile)).await
    }

    pub fn address(&self) -> Option<&str> {
        match self {
            Self::Api(endpoint) if endpoint.protocol != Protocol::Anthropic => Some(&endpoint.base_url),
            Self::Api(_) | Self::Cli(_) => None,
        }
    }
}

impl Endpoint {
    pub fn on_this_device(&self) -> bool {
        let host = reqwest::Url::parse(&self.base_url).ok().and_then(|url| url.host_str().map(str::to_string));
        host.is_some_and(|host| THIS_DEVICE.contains(&host.as_str()))
    }
}

pub fn resolve(store: &impl SecretStore, id: ProfileId) -> Result<Endpoint, String> {
    let endpoint = |base_url: &str, key: Option<String>, protocol| Endpoint {
        label: label(id).to_string(),
        base_url: base_url.to_string(),
        key,
        protocol,
    };
    match id {
        ProfileId::Codex | ProfileId::Claude => Err(format!("{} hat keine eigene Adresse.", label(id))),
        ProfileId::Anthropic => {
            let key = keys::read(store, "anthropic")?.ok_or("Kein Anthropic-API-Key gespeichert.")?;
            Ok(endpoint(super::anthropic::BASE_URL, Some(key), Protocol::Anthropic))
        }
        ProfileId::Ollama => Ok(endpoint(OLLAMA_URL, None, Protocol::OpenAiCompatible)),
        ProfileId::Lmstudio => Ok(endpoint(LM_STUDIO_URL, None, Protocol::OpenAiCompatible)),
        ProfileId::Custom => {
            let custom = read_custom(store)?.ok_or("Kein eigener Endpunkt eingerichtet.")?;
            Ok(endpoint(&custom.base_url, custom.key, Protocol::OpenAiCompatible))
        }
    }
}

fn last4(secret: Option<&str>) -> Option<String> {
    keys::status_of(secret).last4
}

pub fn list(store: &impl SecretStore) -> Vec<ProfileInfo> {
    list_when(store, CLAUDE_CODE_PROFILE)
}

fn list_when(store: &impl SecretStore, claude_code: bool) -> Vec<ProfileInfo> {
    let anthropic = keys::read(store, "anthropic").unwrap_or_default();
    let custom = read_custom(store).unwrap_or_default();
    let local = |id, url: &str| ProfileInfo {
        id,
        label: label(id),
        needs_key: false,
        ready: true,
        base_url: Some(url.to_string()),
        key_last4: None,
        default_model: None,
    };
    let cli = |id| ProfileInfo {
        id,
        label: label(id),
        needs_key: false,
        ready: true,
        base_url: None,
        key_last4: None,
        default_model: Some(DEFAULT_MODEL),
    };
    let known = vec![
        cli(ProfileId::Codex),
        cli(ProfileId::Claude),
        ProfileInfo {
            id: ProfileId::Anthropic,
            label: label(ProfileId::Anthropic),
            needs_key: true,
            ready: anthropic.is_some(),
            base_url: None,
            key_last4: last4(anthropic.as_deref()),
            default_model: Some(ANTHROPIC_MODEL),
        },
        local(ProfileId::Ollama, OLLAMA_URL),
        local(ProfileId::Lmstudio, LM_STUDIO_URL),
        ProfileInfo {
            id: ProfileId::Custom,
            label: label(ProfileId::Custom),
            needs_key: false,
            ready: custom.is_some(),
            base_url: custom.as_ref().map(|custom| custom.base_url.clone()),
            key_last4: last4(custom.as_ref().and_then(|custom| custom.key.as_deref())),
            default_model: None,
        },
    ];
    known.into_iter().filter(|profile| profile.id.cli_when(claude_code).is_ok()).collect()
}

pub fn set_custom(store: &impl SecretStore, base_url: &str, key: Option<&str>) -> Result<(), String> {
    let base_url = valid_base_url(base_url)?;
    let key = key.map(str::trim).filter(|key| !key.is_empty()).map(|key| keys::valid_key(key, 1)).transpose()?;
    let record = CustomEndpoint { base_url, key: key.map(str::to_string) };
    let text = serde_json::to_string(&record).map_err(|_| "Ungültige Adresse".to_string())?;
    store.set(CUSTOM_ACCOUNT, &text)
}

pub fn delete_custom(store: &impl SecretStore) -> Result<(), String> {
    store.delete(CUSTOM_ACCOUNT)
}

pub fn model_ids(data: &Value) -> Vec<String> {
    data.get("data")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|model| model.get("id").and_then(Value::as_str))
        .map(str::to_string)
        .collect()
}

#[tauri::command]
pub async fn ai_profiles() -> Result<Vec<ProfileInfo>, String> {
    run_keychain(|| Ok(list(&Keychain))).await
}

#[tauri::command]
pub async fn ai_custom_endpoint_set(base_url: String, key: Option<String>) -> Result<Vec<ProfileInfo>, String> {
    run_keychain(move || {
        set_custom(&Keychain, &base_url, key.as_deref())?;
        Ok(list(&Keychain))
    })
    .await
}

#[tauri::command]
pub async fn ai_custom_endpoint_delete() -> Result<Vec<ProfileInfo>, String> {
    run_keychain(|| {
        delete_custom(&Keychain)?;
        Ok(list(&Keychain))
    })
    .await
}

#[cfg(test)]
#[path = "profiles_tests.rs"]
pub(super) mod tests;
