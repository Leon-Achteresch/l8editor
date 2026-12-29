use super::collect::Collector;
use super::manifest::{FontNote, FontReason};
use super::names::{FONTS_FOLDER, portable};
use l8engine_engine::project::Project;
use l8engine_engine::text::fonts::{Face, FaceData, all_faces, face};
use l8engine_engine::used_fonts;
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::Arc;

const USAGE_BITS: u16 = 0x000F;
const INSTALLABLE: u16 = 0;
const EDITABLE: u16 = 0x0008;
const BITMAPS_ONLY: u16 = 0x0200;

pub fn collect(project: &Project, collector: &mut Collector) -> Vec<FontNote> {
    let mut notes = BTreeSet::new();
    let mut files = BTreeSet::new();
    for font in used_fonts(project) {
        if font.missing {
            notes.insert(FontNote { family: font.family, reason: FontReason::Missing });
        }
        for face in font.faces.into_iter().map(face) {
            let FaceData::File(path) = &face.info.data else { continue };
            if may_be_packed(path) {
                files.insert(path.clone());
            } else {
                notes.insert(FontNote { family: face.info.family.clone(), reason: FontReason::License });
            }
        }
    }
    files.iter().for_each(|file| place(collector, file));
    notes.into_iter().collect()
}

fn place(collector: &mut Collector, file: &PathBuf) {
    let folder = collector.next_folder(FONTS_FOLDER);
    let name = portable(&file.file_name().unwrap_or_default().to_string_lossy());
    if collector.place(file, format!("{folder}/{name}")).is_none() {
        collector.missing.insert(name);
    }
}

fn may_be_packed(file: &Path) -> bool {
    let faces: Vec<Arc<Face>> = all_faces().into_iter().filter(|face| matches!(&face.info.data, FaceData::File(path) if path == file)).collect();
    !faces.is_empty() && faces.iter().all(|face| face.embedding_bits().is_some_and(allows_embedding))
}

pub fn allows_embedding(bits: u16) -> bool {
    let usage = bits & USAGE_BITS;
    (usage == INSTALLABLE || usage & EDITABLE != 0) && bits & BITMAPS_ONLY == 0
}
