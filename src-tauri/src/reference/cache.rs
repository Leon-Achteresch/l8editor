use super::analysis::Range;
use super::command::Reference;
use crate::mcp::config::write_private;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const FOLDER: &str = "references";
const VERSION: u32 = 1;
const MAX_ENTRIES: usize = 40;

pub fn file_of(dir: &Path, video: &Path, range: Option<Range>) -> Option<PathBuf> {
    let meta = std::fs::metadata(video).ok()?;
    let changed = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_nanos();
    let video = std::path::absolute(video).ok()?;
    let range = range.map(|range| (range.start.to_bits(), range.end.to_bits()));
    let key = format!("{VERSION}|{}|{}|{changed}|{range:?}", video.display(), meta.len());
    let name: String = Sha256::digest(key.as_bytes()).iter().map(|byte| format!("{byte:02x}")).collect();
    Some(dir.join(FOLDER).join(format!("{name}.json")))
}

pub fn load(file: &Path) -> Option<Reference> {
    serde_json::from_slice(&std::fs::read(file).ok()?).ok()
}

pub fn save(file: &Path, reference: &Reference) -> Result<(), String> {
    let bytes = serde_json::to_vec(reference).map_err(|error| error.to_string())?;
    write_private(file, &bytes).map_err(|error| error.to_string())?;
    if let Some(folder) = file.parent() {
        trim(folder);
    }
    Ok(())
}

fn trim(folder: &Path) {
    let Ok(entries) = std::fs::read_dir(folder) else { return };
    let mut files: Vec<(SystemTime, PathBuf)> = entries
        .filter_map(|entry| {
            let entry = entry.ok()?;
            Some((entry.metadata().ok()?.modified().ok()?, entry.path()))
        })
        .filter(|(_, path)| path.extension().is_some_and(|extension| extension == "json"))
        .collect();
    files.sort();
    let excess = files.len().saturating_sub(MAX_ENTRIES);
    for (_, path) in &files[..excess] {
        let _ = std::fs::remove_file(path);
    }
}

#[cfg(test)]
#[path = "cache_tests.rs"]
mod tests;
