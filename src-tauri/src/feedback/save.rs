use base64::Engine as _;
use std::path::{Path, PathBuf};
use tauri_plugin_dialog::DialogExt;

const MAX_IMAGE_CHARS: usize = 28 * 1024 * 1024;
const TEXT_EXTENSIONS: [&str; 2] = ["md", "txt"];
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";
const INVALID_IMAGE: &str = "Das Bildschirmfoto ist beschädigt.";

fn decode(image: &str) -> Result<Vec<u8>, String> {
    if image.len() > MAX_IMAGE_CHARS {
        return Err(INVALID_IMAGE.into());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(image).map_err(|_| INVALID_IMAGE)?;
    if bytes.starts_with(PNG_SIGNATURE) { Ok(bytes) } else { Err(INVALID_IMAGE.into()) }
}

fn write(path: &Path, text: &str, image: Option<&str>) -> Result<(), String> {
    let image = image.map(decode).transpose()?;
    let failed = |error: std::io::Error| format!("Die Meldung wurde nicht gespeichert: {error}");
    std::fs::write(path, text).map_err(failed)?;
    match image {
        Some(bytes) => std::fs::write(unused(path.with_extension("png")), bytes).map_err(failed),
        None => Ok(()),
    }
}

fn text_file(path: PathBuf) -> PathBuf {
    let is_text = path.extension().and_then(|extension| extension.to_str()).is_some_and(|extension| TEXT_EXTENSIONS.contains(&extension.to_ascii_lowercase().as_str()));
    if is_text {
        return path;
    }
    let mut name = path.into_os_string();
    name.push(".md");
    unused(name.into())
}

fn unused(path: PathBuf) -> PathBuf {
    let stem = path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let extension = path.extension().unwrap_or_default().to_string_lossy().into_owned();
    let numbered = (2..).map(|number| path.with_file_name(format!("{stem} {number}.{extension}")));
    std::iter::once(path.clone()).chain(numbered).find(|candidate| !candidate.exists()).unwrap_or(path)
}

#[tauri::command]
pub async fn feedback_save(app: tauri::AppHandle, text: String, image: Option<String>) -> Result<bool, String> {
    let work = move || {
        let dialog = app.dialog().file().set_title("Meldung speichern").add_filter("Text", &TEXT_EXTENSIONS).set_file_name("l8editor-Meldung.md");
        let Some(path) = dialog.blocking_save_file().and_then(|path| path.into_path().ok()) else {
            return Ok(false);
        };
        write(&text_file(path), &text, image.as_deref()).map(|()| true)
    };
    tokio::task::spawn_blocking(work).await.map_err(|_| "Der Speichern-Dialog ließ sich nicht öffnen.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn encoded(bytes: &[u8]) -> String {
        base64::engine::general_purpose::STANDARD.encode(bytes)
    }

    #[test]
    fn text_and_picture_land_next_to_each_other() {
        let folder = tempfile::tempdir().unwrap();
        let path = text_file(folder.path().join("Meldung"));
        let picture = [PNG_SIGNATURE, b"rest"].concat();
        write(&path, "### Größe 🎬", Some(&encoded(&picture))).unwrap();
        assert_eq!(std::fs::read_to_string(folder.path().join("Meldung.md")).unwrap(), "### Größe 🎬");
        assert_eq!(std::fs::read(folder.path().join("Meldung.png")).unwrap(), picture);
    }

    #[test]
    fn files_of_the_user_are_never_replaced_silently() {
        let folder = tempfile::tempdir().unwrap();
        for name in ["Zoom.png", "x.png"] {
            std::fs::write(folder.path().join(name), "alt").unwrap();
        }
        let picture = encoded(PNG_SIGNATURE);
        write(&text_file(folder.path().join("Zoom.md")), "Text", Some(&picture)).unwrap();
        write(&text_file(folder.path().join("x.png")), "Text", Some(&picture)).unwrap();
        let read = |name: &str| std::fs::read(folder.path().join(name)).unwrap();
        assert_eq!((read("Zoom.png"), read("x.png")), (b"alt".to_vec(), b"alt".to_vec()));
        assert_eq!((read("Zoom 2.png"), read("x.png.md")), (PNG_SIGNATURE.to_vec(), b"Text".to_vec()));
    }

    #[test]
    fn a_broken_picture_writes_nothing() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("Meldung.md");
        for image in ["%%%", &encoded(b"GIF89a")] {
            assert_eq!(write(&path, "Text", Some(image)), Err(INVALID_IMAGE.into()));
        }
        assert!(!path.exists());
    }
}
