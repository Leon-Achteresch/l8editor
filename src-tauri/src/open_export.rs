use std::path::{Path, PathBuf};
use std::process::Command;

const VIEWABLE: [&str; 13] = [
    "mp4", "mov", "webm", "gif", "png", "jpg", "jpeg", "tif", "tiff", "wav", "aif", "aiff", "mkv",
];
const MISSING: &str = "Die Datei ist nicht mehr da.";

fn target(path: &str, folder: bool) -> Result<PathBuf, String> {
    let file = Path::new(path);
    if !file.is_absolute() || path.contains('"') {
        return Err(MISSING.into());
    }
    if folder {
        return [Some(file), file.parent()]
            .into_iter()
            .flatten()
            .find(|place| place.exists())
            .map(Path::to_path_buf)
            .ok_or_else(|| MISSING.into());
    }
    let viewable = file
        .extension()
        .and_then(|end| end.to_str())
        .is_some_and(|end| VIEWABLE.contains(&end.to_ascii_lowercase().as_str()));
    if viewable && file.is_file() {
        Ok(file.to_path_buf())
    } else {
        Err(MISSING.into())
    }
}

#[cfg(target_os = "windows")]
fn opener(place: &Path, folder: bool) -> Command {
    use std::os::windows::process::CommandExt;
    let mut command = Command::new("explorer.exe");
    let select = if folder && place.is_file() {
        "/select,"
    } else {
        ""
    };
    command.raw_arg(format!(
        "{select}\"{}\"",
        place.display().to_string().replace('/', "\\")
    ));
    command
}

#[cfg(target_os = "macos")]
fn opener(place: &Path, folder: bool) -> Command {
    let mut command = Command::new("open");
    if folder {
        command.arg("-R");
    }
    command.arg(place);
    command
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn opener(place: &Path, folder: bool) -> Command {
    let mut command = Command::new("xdg-open");
    command.arg(
        place
            .parent()
            .filter(|_| folder && place.is_file())
            .unwrap_or(place),
    );
    command
}

#[tauri::command(async)]
pub fn open_export(path: String, folder: bool) -> Result<(), String> {
    let place = target(&path, folder)?;
    let mut child = opener(&place, folder)
        .spawn()
        .map_err(|_| "Die Datei lässt sich nicht öffnen.")?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{opener, target};

    fn arguments(path: &std::path::Path, folder: bool) -> String {
        opener(path, folder)
            .get_args()
            .map(|part| part.to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join(" ")
    }

    #[test]
    fn opens_only_finished_media_and_shows_the_folder_of_the_rest() {
        let dir = std::env::temp_dir().join(format!("l8-open-export-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let video = dir.join("Mein, Film.MP4");
        let program = dir.join("Film.exe");
        std::fs::write(&video, b"x").unwrap();
        std::fs::write(&program, b"x").unwrap();
        let text = |path: &std::path::Path| path.to_string_lossy().into_owned();
        assert_eq!(target(&text(&video), false).unwrap(), video);
        assert!(target(&text(&program), false).is_err());
        assert!(target(&text(&dir), false).is_err());
        assert!(target("Film.mp4", false).is_err());
        assert!(target(&text(&dir.join("weg.mp4")), false).is_err());
        assert_eq!(
            target(&text(&dir.join("Bild_[#####].png")), true).unwrap(),
            dir
        );
        assert!(arguments(&video, false).contains("Mein, Film.MP4"));
        assert!(arguments(&video, true).contains(&text(&dir)));
        #[cfg(target_os = "windows")]
        assert_eq!(
            arguments(std::path::Path::new("C:/Meine Videos/weg.mp4"), true),
            "\"C:\\Meine Videos\\weg.mp4\""
        );
        std::fs::remove_dir_all(dir).unwrap();
    }
}
