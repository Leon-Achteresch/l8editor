use super::hidden::uncovered;
use super::package::{File, MOST_BYTES, MOST_FILES, NOTES, check_size, is_safe, is_text, readable};
use crate::studio::files::explain;
use std::io::Read;
use std::path::Path;

const MOST_LOOKED_AT: usize = 2_000;
const UNREADABLE: &str = "Der Ordner ist nicht lesbar";
const TOO_MANY: &str = "In diesem Ordner liegt zu viel. Wähle den Ordner des Skills selbst.";

pub struct Walked {
    pub files: Vec<File>,
    pub skipped: Vec<String>,
}

#[cfg(windows)]
fn leads_elsewhere(facts: &std::fs::Metadata) -> bool {
    const REPARSE_POINT: u32 = 0x400;
    std::os::windows::fs::MetadataExt::file_attributes(facts) & REPARSE_POINT != 0
}

#[cfg(not(windows))]
fn leads_elsewhere(facts: &std::fs::Metadata) -> bool {
    facts.is_symlink()
}

fn text(path: &str, place: &Path) -> Result<File, String> {
    let mut bytes = Vec::new();
    let opened = std::fs::File::open(place).and_then(|file| file.take(MOST_BYTES as u64 + 1).read_to_end(&mut bytes));
    opened.map_err(|error| explain(UNREADABLE, &error))?;
    check_size(1, bytes.len() as u64)?;
    readable(path, bytes)
}

pub fn read(root: &Path) -> Result<Walked, String> {
    let mut walked = Walked { files: Vec::new(), skipped: Vec::new() };
    let mut open = vec![(root.to_path_buf(), String::new())];
    let (mut looked_at, mut bytes) = (0, 0);
    while let Some((folder, start)) = open.pop() {
        for entry in std::fs::read_dir(&folder).map_err(|error| explain(UNREADABLE, &error))?.flatten() {
            looked_at += 1;
            if looked_at > MOST_LOOKED_AT {
                return Err(TOO_MANY.into());
            }
            let name = entry.file_name().to_string_lossy().into_owned();
            let path = format!("{start}{name}");
            let facts = entry.path().symlink_metadata().map_err(|error| explain(UNREADABLE, &error))?;
            if leads_elsewhere(&facts) || !is_safe(&path) || path == NOTES {
                walked.skipped.push(uncovered(&path));
            } else if facts.is_dir() {
                open.push((entry.path(), format!("{path}/")));
            } else if is_text(&path) {
                bytes += facts.len();
                check_size(walked.files.len() + 1, bytes)?;
                walked.files.push(text(&path, &entry.path())?);
            } else {
                walked.skipped.push(path);
            }
        }
    }
    walked.skipped.sort();
    walked.skipped.truncate(MOST_FILES);
    Ok(walked)
}
