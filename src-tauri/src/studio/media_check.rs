use l8engine_engine::project::Project;
use l8engine_media::{AUDIO_EXTENSIONS, MODEL_EXTENSIONS, STILL_EXTENSIONS, VIDEO_EXTENSIONS};
use serde::Serialize;
use std::io::ErrorKind;
use std::path::Path;

const PROJECTS: &[&str] = &["ecproj", "ecprojx"];
const TABLES: &[&str] = &["csv", "tsv"];
const DATA: &str = "json";

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Problem {
    Missing,
    Locked,
    Empty,
    Damaged,
    Unsupported,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Checked {
    path: String,
    pub problem: Option<Problem>,
}

fn problem(path: &Path) -> Option<Problem> {
    let length = match std::fs::metadata(path) {
        Ok(found) if found.is_dir() => return Some(Problem::Unsupported),
        Ok(found) => found.len(),
        Err(error) if error.kind() == ErrorKind::NotFound => return Some(Problem::Missing),
        Err(_) => return Some(Problem::Locked),
    };
    if length == 0 {
        return Some(Problem::Empty);
    }
    if std::fs::File::open(path).is_err() {
        return Some(Problem::Locked);
    }
    let ending = path.extension().map(|ending| ending.to_string_lossy().to_lowercase()).unwrap_or_default();
    let ending = ending.as_str();
    let text = || std::fs::read_to_string(path).unwrap_or_default();
    let whole = match ending {
        DATA => serde_json::from_str::<serde::de::IgnoredAny>(&text()).is_ok(),
        _ if TABLES.contains(&ending) => true,
        _ if PROJECTS.contains(&ending) => Project::from_json(&text()).is_ok(),
        _ => l8engine_media::probe(path).is_ok(),
    };
    let known = [AUDIO_EXTENSIONS, MODEL_EXTENSIONS, STILL_EXTENSIONS, VIDEO_EXTENSIONS, PROJECTS, &[DATA]].iter().any(|endings| endings.contains(&ending));
    (!whole).then_some(if known { Problem::Damaged } else { Problem::Unsupported })
}

pub fn check(paths: Vec<String>) -> Vec<Checked> {
    paths.into_iter().map(|path| Checked { problem: problem(Path::new(&path)), path }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_broken_file_gets_a_fixed_name() {
        let folder = tempfile::tempdir().unwrap();
        let place = |name: &str| folder.path().join(name).to_string_lossy().into_owned();
        let write = |name: &str, bytes: &[u8]| std::fs::write(place(name), bytes).unwrap();
        write("leer.mp4", b"");
        write("kaputt.mp4", b"das ist kein Video");
        write("halb.png", b"\x89PNG\r\n\x1a\nhalb");
        write("Brief.docx", b"PK Text");
        write("daten.json", b"{\"a\": 1");
        write("tabelle.csv", b"a;b\n1;2");
        write("film.ecproj", b"{}x");
        image::RgbaImage::from_pixel(8, 8, image::Rgba([1, 2, 3, 255])).save(place("Bild ü.png")).unwrap();
        let clip = crate::reference::clip_tests::sliding_square(64, 64, 0.2, "h264");
        std::fs::copy(&clip.path, place("gut.mp4")).unwrap();
        for (name, expected) in [
            ("weg.mp4", Some(Problem::Missing)),
            ("leer.mp4", Some(Problem::Empty)),
            ("kaputt.mp4", Some(Problem::Damaged)),
            ("halb.png", Some(Problem::Damaged)),
            ("Brief.docx", Some(Problem::Unsupported)),
            ("", Some(Problem::Unsupported)),
            ("daten.json", Some(Problem::Damaged)),
            ("film.ecproj", Some(Problem::Damaged)),
            ("tabelle.csv", None),
            ("Bild ü.png", None),
            ("gut.mp4", None),
        ] {
            assert_eq!(check(vec![place(name)]), [Checked { path: place(name), problem: expected }], "{name}");
        }
        let told = serde_json::to_value(check(vec![place("weg.mp4"), place("gut.mp4")])).unwrap();
        assert_eq!((&told[0]["problem"], &told[1]["problem"]), (&serde_json::json!("missing"), &serde_json::Value::Null));
    }

    #[cfg(windows)]
    #[test]
    fn a_file_another_program_holds_is_locked() {
        use std::os::windows::fs::OpenOptionsExt;
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("offen.mp4");
        std::fs::write(&path, "x").unwrap();
        let _held = std::fs::OpenOptions::new().read(true).share_mode(0).open(&path).unwrap();
        assert_eq!(problem(&path), Some(Problem::Locked));
    }
}
