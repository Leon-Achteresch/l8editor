use std::io::Write;
use std::path::{Path, PathBuf};

use serde_json::json;
use tauri::Manager;

use crate::l8engine::Engine;

const FOLDER: &str = "Aufnahmen";
const MAX_BYTES: usize = 400 * 1024 * 1024;
const HEADER_BYTES: usize = 44;
const MAX_FILES: u32 = 10_000;

fn is_wav(bytes: &[u8]) -> bool {
    bytes.len() > HEADER_BYTES && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WAVE"
}

fn write_next(folder: &Path, bytes: &[u8]) -> Result<PathBuf, String> {
    std::fs::create_dir_all(folder).map_err(|_| "Der Ordner für Aufnahmen konnte nicht erstellt werden.")?;
    for number in 1..=MAX_FILES {
        let path = folder.join(format!("Aufnahme {number}.wav"));
        let mut file = match std::fs::OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(file) => file,
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err("Die Aufnahme konnte nicht gespeichert werden.".into()),
        };
        if file.write_all(bytes).and_then(|()| file.sync_all()).is_err() {
            drop(file);
            let _ = std::fs::remove_file(&path);
            return Err("Die Aufnahme konnte nicht gespeichert werden. Prüfe den freien Speicherplatz.".into());
        }
        return Ok(path);
    }
    Err("Der Ordner für Aufnahmen ist voll.".into())
}

fn project_folder(engine: &Engine) -> Option<PathBuf> {
    let summary = engine.call("project.summary".into(), json!({})).ok()?;
    let folder = Path::new(summary.get("path")?.as_str()?).parent()?.join(FOLDER);
    folder.is_absolute().then_some(folder)
}

#[tauri::command]
pub async fn save_recording(app: tauri::AppHandle, engine: tauri::State<'_, Engine>, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("Ungültige Aufnahme.".into()) };
    if !is_wav(bytes) || bytes.len() > MAX_BYTES {
        return Err("Ungültige Aufnahme.".into());
    }
    let path = match project_folder(&engine).map(|folder| write_next(&folder, bytes)) {
        Some(Ok(path)) => path,
        _ => {
            let folder = app.path().app_data_dir().map_err(|_| "Der Ordner für Aufnahmen ist nicht verfügbar.")?.join(FOLDER);
            write_next(&folder, bytes)?
        }
    };
    Ok(path.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wav() -> Vec<u8> {
        let mut bytes = b"RIFF\0\0\0\0WAVEfmt ".to_vec();
        bytes.resize(HEADER_BYTES + 8, 1);
        bytes
    }

    #[test]
    fn recordings_never_replace_an_earlier_one() {
        let folder = std::env::temp_dir().join(format!("l8editor-recordings-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        let first = write_next(&folder, &wav()).unwrap();
        let second = write_next(&folder, &wav()).unwrap();
        assert!(first.ends_with("Aufnahme 1.wav") && second.ends_with("Aufnahme 2.wav"));
        assert_eq!(std::fs::read(first).unwrap(), wav());
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn only_wave_data_is_accepted() {
        assert!(is_wav(&wav()));
        assert!(!is_wav(b"RIFF"));
        assert!(!is_wav(&[0; 100]));
    }
}
