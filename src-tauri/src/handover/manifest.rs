use super::archive::Archive;
use super::names::{MANIFEST_ENTRY, PROJECT_ENTRY, is_entry};
use super::{DAMAGED, TOO_NEW};
use l8engine_engine::project::{APP_VERSION, SCHEMA_VERSION, is_newer_version};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::io::{Read, Seek};

const FORMAT: &str = "l8editor-handover";
const VERSION: u32 = 1;
pub const MAX_MANIFEST_BYTES: u64 = 64 << 20;
const MAX_NOTE_CHARS: usize = 4000;
const MAX_LINE_CHARS: usize = 200;
const MAX_LISTED: usize = 1000;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Note {
    pub from: String,
    pub status: String,
    pub open: String,
    pub contact: String,
}

fn cleaned(text: &str, limit: usize, lines: bool) -> String {
    let visible: String = text.trim().chars().filter(|c| !c.is_control() || (lines && matches!(c, '\n' | '\t'))).collect();
    visible.chars().take(limit).collect()
}

impl Note {
    pub fn cleaned(&self) -> Self {
        Self {
            from: cleaned(&self.from, MAX_LINE_CHARS, false),
            status: cleaned(&self.status, MAX_NOTE_CHARS, true),
            open: cleaned(&self.open, MAX_NOTE_CHARS, true),
            contact: cleaned(&self.contact, MAX_LINE_CHARS, false),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum FontReason {
    Missing,
    License,
}

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct FontNote {
    pub family: String,
    pub reason: FontReason,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FileRecord {
    pub path: String,
    pub size: u64,
    pub sha256: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    format: String,
    version: u32,
    engine: String,
    schema: u32,
    pub name: String,
    pub created_at: u64,
    pub note: Note,
    pub missing: Vec<String>,
    pub fonts: Vec<FontNote>,
    pub files: Vec<FileRecord>,
}

#[derive(Deserialize)]
struct Header {
    format: String,
    version: u32,
}

impl Manifest {
    pub fn new(name: String, created_at: u64, note: Note, missing: Vec<String>, fonts: Vec<FontNote>) -> Self {
        Self {
            format: FORMAT.into(),
            version: VERSION,
            engine: APP_VERSION.into(),
            schema: SCHEMA_VERSION,
            name,
            created_at,
            note: note.cleaned(),
            missing,
            fonts,
            files: vec![],
        }
    }

    pub fn parse(data: &[u8]) -> Result<Self, &'static str> {
        let header: Header = serde_json::from_slice(data).map_err(|_| DAMAGED)?;
        if header.format != FORMAT {
            return Err(DAMAGED);
        }
        if header.version > VERSION {
            return Err(TOO_NEW);
        }
        let mut manifest: Self = serde_json::from_slice(data).map_err(|_| DAMAGED)?;
        if manifest.schema > SCHEMA_VERSION {
            return Err(TOO_NEW);
        }
        manifest.note = manifest.note.cleaned();
        manifest.name = cleaned(&manifest.name, MAX_LINE_CHARS, false);
        manifest.missing.truncate(MAX_LISTED);
        manifest.missing.iter_mut().for_each(|name| *name = cleaned(name, MAX_LINE_CHARS, false));
        manifest.fonts.truncate(MAX_LISTED);
        manifest.fonts.iter_mut().for_each(|font| font.family = cleaned(&font.family, MAX_LINE_CHARS, false));
        Ok(manifest)
    }

    pub fn read(archive: &mut Archive<impl Read + Seek>) -> Result<Self, &'static str> {
        let (data, _) = archive.read(MANIFEST_ENTRY, MAX_MANIFEST_BYTES).map_err(|_| DAMAGED)?;
        let manifest = Self::parse(&data)?;
        if manifest.describes(archive) { Ok(manifest) } else { Err(DAMAGED) }
    }

    fn describes(&self, archive: &Archive<impl Read + Seek>) -> bool {
        let mut seen = HashSet::new();
        let listed = self.files.iter().all(|file| is_entry(&file.path) && archive.size(&file.path) == Some(file.size) && seen.insert(file.path.to_lowercase()));
        listed && seen.contains(PROJECT_ENTRY) && archive.names().count() == self.files.len() + 1
    }

    pub fn has_newer_engine(&self) -> bool {
        is_newer_version(&self.engine, APP_VERSION)
    }

    pub fn bytes(&self) -> u64 {
        self.files.iter().map(|file| file.size).sum()
    }

    pub fn without_files(&self) -> Self {
        Self { files: vec![], ..self.clone() }
    }
}
