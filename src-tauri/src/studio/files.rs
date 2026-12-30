use crate::mcp::config::write_private;
use serde::Serialize;
use serde::de::DeserializeOwned;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const FOLDER: &str = "studio";
const ID_BYTES: usize = 12;
const MAX_ID_CHARS: usize = 64;
const DISK_FULL: &str = "Der Datenträger ist voll. Gib Speicherplatz frei und versuche es erneut.";
const BAD_ID: &str = "Ungültige Kennung.";
const UNREADABLE: &str = "Die Studio-Daten sind gerade nicht lesbar";
const TRIES: u32 = 6;
const PAUSE: Duration = Duration::from_millis(60);
const SHARING: [i32; 2] = [32, 33];
const LASTING: [ErrorKind; 4] = [ErrorKind::NotFound, ErrorKind::StorageFull, ErrorKind::QuotaExceeded, ErrorKind::ReadOnlyFilesystem];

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

fn is_locked(error: &std::io::Error) -> bool {
    cfg!(windows) && error.raw_os_error().is_some_and(|code| SHARING.contains(&code))
}

fn patiently<T>(mut work: impl FnMut() -> std::io::Result<T>) -> std::io::Result<T> {
    for _ in 1..TRIES {
        match work() {
            Err(error) if !LASTING.contains(&error.kind()) => std::thread::sleep(PAUSE),
            done => return done,
        }
    }
    work()
}

pub fn explain(what: &str, error: &std::io::Error) -> String {
    match error.kind() {
        _ if is_locked(error) => format!("{what}: Ein anderes Programm benutzt die Datei gerade."),
        ErrorKind::StorageFull | ErrorKind::QuotaExceeded => DISK_FULL.into(),
        ErrorKind::PermissionDenied | ErrorKind::ReadOnlyFilesystem => format!("{what}: kein Schreibrecht oder die Datei ist gerade gesperrt."),
        _ => format!("{what}: {error}"),
    }
}

pub fn write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    patiently(|| write_private(path, bytes)).map_err(|error| {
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

pub fn read_json<T: DeserializeOwned>(path: &Path) -> Result<Found<T>, String> {
    match patiently(|| std::fs::read(path)) {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes).map_or(Found::Damaged, Found::Ready)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(Found::Missing),
        Err(error) => Err(explain(UNREADABLE, &error)),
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
