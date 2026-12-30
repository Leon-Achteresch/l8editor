use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};

const SETTINGS_FILE: &str = "mcp.json";
const ENDPOINT_FILE: &str = "mcp-endpoint.json";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum McpMode {
    Read,
    #[default]
    Edit,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct McpSettings {
    pub enabled: bool,
    pub mode: McpMode,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct EndpointFile {
    pub port: u16,
    pub token: String,
}

pub fn home_dir() -> PathBuf {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
}

pub fn app_support_dir() -> PathBuf {
    let home = home_dir();
    if cfg!(target_os = "macos") {
        home.join("Library/Application Support")
    } else if cfg!(target_os = "windows") {
        std::env::var_os("APPDATA").map(PathBuf::from).unwrap_or_else(|| home.join("AppData/Roaming"))
    } else {
        std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).unwrap_or_else(|| home.join(".config"))
    }
}

pub fn config_dir(identifier: &str) -> PathBuf {
    app_support_dir().join(identifier)
}

pub fn load_settings(dir: &Path) -> McpSettings {
    std::fs::read(dir.join(SETTINGS_FILE))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

pub fn save_settings(dir: &Path, settings: &McpSettings) -> Result<(), String> {
    let json = serde_json::to_vec_pretty(settings).map_err(|error| error.to_string())?;
    write_private(&dir.join(SETTINGS_FILE), &json).map_err(|error| format!("MCP-Einstellungen nicht gespeichert: {error}"))
}

pub fn endpoint_path(dir: &Path) -> PathBuf {
    dir.join(ENDPOINT_FILE)
}

pub fn read_endpoint(dir: &Path) -> Option<EndpointFile> {
    serde_json::from_slice(&std::fs::read(endpoint_path(dir)).ok()?).ok()
}

pub fn write_endpoint(dir: &Path, endpoint: &EndpointFile) -> std::io::Result<()> {
    write_private(&endpoint_path(dir), &serde_json::to_vec(endpoint)?)
}

pub fn remove_endpoint(dir: &Path) {
    let _ = std::fs::remove_file(endpoint_path(dir));
}

pub fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let staged = path.with_extension("tmp");
    let _ = std::fs::remove_file(&staged);
    let mut file = private_options().write(true).create_new(true).open(&staged)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    std::fs::rename(&staged, path)
}

pub fn private_options() -> std::fs::OpenOptions {
    let mut options = std::fs::OpenOptions::new();
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    options
}
