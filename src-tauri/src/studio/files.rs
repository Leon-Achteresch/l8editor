use crate::mcp::config::write_private;
use serde::Serialize;
use serde::de::DeserializeOwned;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const FOLDER: &str = "studio";
const ID_BYTES: usize = 12;
const MAX_ID_CHARS: usize = 64;
const DISK_FULL: &str = "Der Datenträger ist voll. Gib Speicherplatz frei und versuche es erneut.";
const BAD_ID: &str = "Ungültige Kennung.";

pub fn root(config: &Path) -> PathBuf {
    config.join(FOLDER)
}

pub fn valid_id(id: &str) -> Result<&str, String> {
    let plain = (1..=MAX_ID_CHARS).contains(&id.len()) && id.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'));
    if plain && !super::names::is_reserved(id) { Ok(id) } else { Err(BAD_ID.into()) }
}

pub fn new_id() -> Result<String, String> {
    let mut bytes = [0; ID_BYTES];
    getrandom::fill(&mut bytes).map_err(|_| "Zufallswerte nicht verfügbar.".to_string())?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |elapsed| elapsed.as_millis() as u64)
}

pub fn explain(what: &str, error: &std::io::Error) -> String {
    match error.kind() {
        ErrorKind::StorageFull | ErrorKind::QuotaExceeded => DISK_FULL.into(),
        ErrorKind::PermissionDenied | ErrorKind::ReadOnlyFilesystem => format!("{what}: kein Schreibrecht oder die Datei ist gerade gesperrt."),
        _ => format!("{what}: {error}"),
    }
}

pub fn write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    write_private(path, bytes).map_err(|error| {
        let _ = std::fs::remove_file(path.with_extension("tmp"));
        explain("Nicht gespeichert", &error)
    })
}

pub fn write_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    write(path, &serde_json::to_vec(value).map_err(|error| error.to_string())?)
}

pub enum Found<T> {
    Missing,
    Damaged,
    Ready(T),
}

impl<T> Found<T> {
    pub fn ready(self) -> Option<T> {
        match self {
            Self::Ready(value) => Some(value),
            Self::Missing | Self::Damaged => None,
        }
    }
}

pub fn read_json<T: DeserializeOwned>(path: &Path) -> Found<T> {
    match std::fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_or(Found::Damaged, Found::Ready),
        Err(error) if error.kind() == ErrorKind::NotFound => Found::Missing,
        Err(_) => Found::Damaged,
    }
}

pub fn set_aside(path: &Path) {
    let _ = std::fs::rename(path, path.with_extension("damaged"));
}

pub fn remove_folder(path: &Path) -> Result<(), String> {
    match std::fs::remove_dir_all(path) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(explain("Nicht gelöscht", &error)),
        _ => Ok(()),
    }
}
