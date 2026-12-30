use crate::studio::files::{explain, write};
use crate::studio::names::file_name;
use l8engine_engine::PROJECT_FONTS_FOLDER;
use l8engine_engine::text::fonts::{DirectorySource, FaceInfo, FontSource, PROJECT};
use serde::Serialize;
use std::collections::BTreeSet;
use std::io::Read;
use std::panic::catch_unwind;
use std::path::{Path, PathBuf};

const MOST_BYTES: u64 = 32 * 1024 * 1024;
const MOST_UNPACKED: u32 = 64 * 1024 * 1024;
const PACKED: &str = "woff2";
const ENDINGS: [&str; 3] = ["ttf", "otf", PACKED];
const PACKED_MARK: &[u8; 4] = b"wOF2";
const OPENTYPE_MARK: &[u8; 4] = b"OTTO";
const SIZE_AT: usize = 16;
const UNREADABLE: &str = "ist keine lesbare Schrift. Es gehen .ttf, .otf und .woff2.";
const TOO_BIG: &str = "ist größer als 32 MB.";
const NOT_WRITTEN: &str = "Die Schrift ließ sich nicht speichern";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Added {
    pub family: String,
    pub weights: Vec<u16>,
    pub italic: bool,
}

pub struct Font {
    pub name: String,
    pub bytes: Vec<u8>,
}

fn ending(path: &Path) -> String {
    path.extension().map(|end| end.to_string_lossy().to_lowercase()).unwrap_or_default()
}

pub fn is_font(path: &str) -> bool {
    ENDINGS.contains(&ending(Path::new(path)).as_str())
}

fn unpacked(bytes: Vec<u8>) -> Option<Vec<u8>> {
    if !bytes.starts_with(PACKED_MARK) {
        return Some(bytes);
    }
    let size = u32::from_be_bytes(*bytes.get(SIZE_AT..)?.first_chunk()?);
    if size > MOST_UNPACKED {
        return None;
    }
    catch_unwind(move || wuff::decompress_woff2(&bytes).ok()).ok().flatten()
}

impl Font {
    pub fn open(path: &str) -> Result<Self, String> {
        let place = Path::new(path);
        let name = place.file_stem().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
        let told = |why: &str| format!("„{name}“ {why}");
        let file = std::fs::File::open(place).map_err(|error| explain(&told("ließ sich nicht öffnen"), &error))?;
        let mut bytes = Vec::new();
        file.take(MOST_BYTES + 1).read_to_end(&mut bytes).map_err(|error| explain(&told("ließ sich nicht lesen"), &error))?;
        if bytes.len() as u64 > MOST_BYTES {
            return Err(told(TOO_BIG));
        }
        Self::new(&name, bytes).map_err(|_| told(UNREADABLE))
    }

    pub fn new(name: &str, bytes: Vec<u8>) -> Result<Self, String> {
        let bytes = unpacked(bytes).ok_or_else(|| format!("„{name}“ {UNREADABLE}"))?;
        let ending = if bytes.starts_with(OPENTYPE_MARK) { "otf" } else { "ttf" };
        Ok(Self { name: format!("{}.{ending}", file_name(name)), bytes })
    }
}

fn faces(folder: &Path) -> Vec<FaceInfo> {
    DirectorySource { dirs: vec![folder.to_path_buf()], origin: PROJECT }.faces()
}

fn family_of(font: &Font) -> Result<String, String> {
    let unreadable = || format!("„{}“ {UNREADABLE}", font.name);
    let place = tempfile::tempdir().map_err(|error| explain(NOT_WRITTEN, &error))?;
    std::fs::write(place.path().join("schrift.ttf"), &font.bytes).map_err(|error| explain(NOT_WRITTEN, &error))?;
    let family = faces(place.path()).into_iter().next().map(|face| face.family);
    family.filter(|family| !family.trim().is_empty()).ok_or_else(unreadable)
}

fn free_place(folder: &Path, font: &Font) -> (PathBuf, bool) {
    let (stem, ending) = font.name.rsplit_once('.').unwrap_or((&font.name, "ttf"));
    let names = std::iter::once(font.name.clone()).chain((2..).map(|number| format!("{stem} {number}.{ending}")));
    let mut found = names.map(|name| folder.join(name)).filter_map(|place| match std::fs::read(&place) {
        Ok(bytes) if bytes == font.bytes => Some((place, true)),
        Ok(_) => None,
        Err(_) => Some((place, false)),
    });
    found.next().unwrap_or_else(|| (folder.join(&font.name), false))
}

pub fn keep(project: &Path, fonts: &[Font], license: Option<(&str, &str)>) -> Result<Vec<Added>, String> {
    let families = fonts.iter().map(family_of).collect::<Result<Vec<_>, _>>()?;
    let root = project.with_file_name(PROJECT_FONTS_FOLDER);
    let mut folders = BTreeSet::new();
    for (font, family) in fonts.iter().zip(&families) {
        let folder = root.join(file_name(family));
        let (place, is_there) = free_place(&folder, font);
        if !is_there {
            write(&place, &font.bytes)?;
        }
        folders.insert(folder);
    }
    for folder in folders.iter() {
        if let Some((name, text)) = license {
            write(&folder.join(name), text.as_bytes())?;
        }
    }
    l8engine_engine::load_project_fonts(&project.to_string_lossy());
    Ok(described(folders.iter().flat_map(|folder| faces(folder)).collect(), &families))
}

fn described(faces: Vec<FaceInfo>, wanted: &[String]) -> Vec<Added> {
    let families: BTreeSet<&String> = wanted.iter().collect();
    let added = families.into_iter().map(|family| {
        let own: Vec<&FaceInfo> = faces.iter().filter(|face| face.family == *family).collect();
        let named = |face: &&FaceInfo| std::iter::once(face.weight).chain(face.instances.iter().map(|instance| instance.weight(face.weight))).collect::<Vec<_>>();
        let weights: BTreeSet<u16> = own.iter().flat_map(named).collect();
        Added { family: family.clone(), weights: weights.into_iter().collect(), italic: own.iter().any(|face| face.italic) }
    });
    added.collect()
}
