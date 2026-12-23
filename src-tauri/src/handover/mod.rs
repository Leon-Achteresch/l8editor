mod accept;
mod archive;
mod collect;
pub mod commands;
mod fonts;
mod manifest;
mod names;
mod pack;
mod progress;
mod references;

#[cfg(test)]
mod archive_tests;
#[cfg(test)]
mod roundtrip_tests;
#[cfg(test)]
mod security_tests;
#[cfg(test)]
mod test_support;

pub(crate) use accept::Package;
pub(crate) use manifest::Note;
pub(crate) use pack::{Plan, Source, pack};
pub(crate) use progress::Progress;

use std::io;
use std::path::Path;

pub const PACKAGE_EXTENSION: &str = "l8pack";
const DAMAGED: &str = "Das Paket ist beschädigt oder wurde verändert. Bitte erneut übergeben lassen.";
const TOO_NEW: &str = "Dieses Paket stammt aus einer neueren l8editor-Version. Bitte zuerst die App aktualisieren.";
const TOO_LARGE: &str = "Das Projekt ist zu groß für ein Paket. Bitte in kleinere Projekte aufteilen.";
const DISK_FULL: &str = "Auf dem Ziellaufwerk ist nicht genug Platz.";
const DISK_RESERVE: u64 = 64 << 20;

#[derive(Debug)]
pub enum Failure {
    Cancelled,
    Message(String),
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        Self::Message(message)
    }
}

impl From<&str> for Failure {
    fn from(message: &str) -> Self {
        Self::Message(message.into())
    }
}

pub type Outcome<T> = Result<T, Failure>;

fn write_failure(error: &io::Error) -> Failure {
    match error.kind() {
        io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => DISK_FULL.into(),
        io::ErrorKind::PermissionDenied => "In diesen Ordner darf nicht geschrieben werden.".into(),
        _ => format!("Schreiben ist fehlgeschlagen: {error}").into(),
    }
}

fn require_space(folder: &Path, bytes: u64) -> Outcome<()> {
    match l8engine_engine::sysinfo::disk_space(folder) {
        Some((_, free)) if free < bytes.saturating_add(DISK_RESERVE) => Err(DISK_FULL.into()),
        _ => Ok(()),
    }
}
