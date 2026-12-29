mod cost;
mod paint;
mod picture;

use std::collections::HashMap;
use std::ops::Range;
use std::sync::{Mutex, OnceLock, PoisonError};

use harfrust::{ShapeOptions, UnicodeBuffer};
use kurbo::{Affine, Rect};

use crate::fonts::{self, FaceId};
pub use picture::{Picture, bounds, picture};

const TEXT_STYLE: char = '\u{FE0E}';
const EMOJI_STYLE: char = '\u{FE0F}';
const JOINER: char = '\u{200D}';
const KEYCAP: char = '\u{20E3}';
const FIRST_POSSIBLE_BYTE: u8 = 0xE2;
const MAX_KNOWN_CLUSTERS: usize = 20_000;
const MOST_JOINED: usize = 16;
const MOST_GLYPHS: usize = 64;
const FAMILIES: [&str; 7] = ["Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", "Twitter Color Emoji", "Twemoji", "JoyPixels", "OpenMoji Color"];

#[derive(Clone, Copy, Debug)]
pub struct EmojiPart {
    pub gid: u32,
    pub bounds: Rect,
    pub to_char: Affine,
}

impl EmojiPart {
    pub fn moved(&self, by: Affine) -> EmojiPart {
        EmojiPart { to_char: by * self.to_char, ..*self }
    }

    pub fn reach(&self) -> Rect {
        self.to_char.transform_rect_bbox(self.bounds)
    }
}

fn is_flag_letter(c: char) -> bool {
    matches!(c, '\u{1F1E6}'..='\u{1F1FF}')
}

fn is_skin_tone(c: char) -> bool {
    matches!(c, '\u{1F3FB}'..='\u{1F3FF}')
}

fn is_tag(c: char) -> bool {
    matches!(c, '\u{E0020}'..='\u{E007F}')
}

fn shown_as_emoji(c: char) -> bool {
    matches!(c as u32,
        0x1F000..=0x1FFFF
        | 0x231A..=0x231B | 0x23E9..=0x23EC | 0x23F0 | 0x23F3 | 0x25FD..=0x25FE | 0x2614..=0x2615 | 0x2648..=0x2653
        | 0x267F | 0x2693 | 0x26A1 | 0x26AA..=0x26AB | 0x26BD..=0x26BE | 0x26C4..=0x26C5 | 0x26CE | 0x26D4 | 0x26EA
        | 0x26F2..=0x26F3 | 0x26F5 | 0x26FA | 0x26FD | 0x2705 | 0x270A..=0x270B | 0x2728 | 0x274C | 0x274E
        | 0x2753..=0x2755 | 0x2757 | 0x2795..=0x2797 | 0x27B0 | 0x27BF | 0x2B1B..=0x2B1C | 0x2B50 | 0x2B55)
}

fn joins(c: char) -> bool {
    matches!(c as u32, 0x2190..=0x2BFF | 0x1F000..=0x1FFFF)
}

fn suffix_len(chars: &[(usize, char)]) -> usize {
    let mut len = 0;
    let mut take = |wanted: fn(char) -> bool| {
        let found = chars.get(len).is_some_and(|&(_, c)| wanted(c));
        len += usize::from(found);
        found
    };
    take(|c| c == EMOJI_STYLE);
    take(is_skin_tone);
    while take(is_tag) {}
    len
}

fn cluster_len(chars: &[(usize, char)]) -> usize {
    let at = |index: usize| chars.get(index).map(|&(_, c)| c);
    let Some(first) = at(0) else { return 0 };
    if is_flag_letter(first) {
        return if at(1).is_some_and(is_flag_letter) { 2 } else { 0 };
    }
    if first.is_ascii() {
        let key = 1 + usize::from(at(1) == Some(EMOJI_STYLE));
        return if matches!(first, '0'..='9' | '#' | '*') && at(key) == Some(KEYCAP) { key + 1 } else { 0 };
    }
    let asked = at(1).is_some_and(|c| c == EMOJI_STYLE || is_skin_tone(c));
    if at(1) == Some(TEXT_STYLE) || !(asked || shown_as_emoji(first)) {
        return 0;
    }
    let mut len = 1 + suffix_len(&chars[1..]);
    for _ in 0..MOST_JOINED {
        if at(len) != Some(JOINER) || !at(len + 1).is_some_and(joins) {
            break;
        }
        len += 2;
        len += suffix_len(&chars[len..]);
    }
    len
}

pub fn clusters(text: &str) -> Vec<Range<usize>> {
    if text.bytes().all(|byte| byte < FIRST_POSSIBLE_BYTE) {
        return vec![];
    }
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    let mut found = vec![];
    let mut index = 0;
    while index < chars.len() {
        let len = cluster_len(&chars[index..]);
        if len > 0 {
            found.push(chars[index].0..chars.get(index + len).map_or(text.len(), |c| c.0));
        }
        index += len.max(1);
    }
    found
}

fn has_color(face: &fonts::Face) -> bool {
    use skrifa::raw::TableProvider;
    face.font().is_some_and(|font| font.colr().is_ok() || font.sbix().is_ok() || font.cbdt().is_ok())
}

fn is_emoji_family(face: &fonts::Face) -> bool {
    face.info.family.to_ascii_lowercase().contains("emoji")
}

fn color_faces() -> Vec<FaceId> {
    let rank = |face: &fonts::Face| FAMILIES.iter().position(|family| face.info.family.eq_ignore_ascii_case(family));
    let mut faces = fonts::all_faces();
    faces.retain(|face| face.is_installed() && (is_emoji_family(face) || rank(face).is_some()));
    faces.sort_by_key(|face| rank(face).unwrap_or(FAMILIES.len()));
    faces.into_iter().filter(|face| has_color(face)).map(|face| face.id).collect()
}

fn draws(face: FaceId, cluster: &str) -> bool {
    let face_data = fonts::face(face);
    let (Some(font), Some(data)) = (face_data.font(), face_data.shaper_data()) else { return false };
    let mut buffer = UnicodeBuffer::new();
    buffer.push_str(cluster);
    buffer.guess_segment_properties();
    let shaped = data.shaper(&font).build().shape(buffer, ShapeOptions::new());
    let glyphs = shaped.glyph_infos();
    glyphs.len() <= MOST_GLYPHS && glyphs.iter().all(|glyph| glyph.glyph_id != 0) && glyphs.iter().any(|glyph| bounds(face, glyph.glyph_id).is_some())
}

#[derive(Default)]
struct Known {
    revision: u64,
    color: Vec<FaceId>,
    clusters: HashMap<(FaceId, String), Option<FaceId>>,
}

pub fn face_for(cluster: &str, primary: FaceId) -> Option<FaceId> {
    static KNOWN: OnceLock<Mutex<Known>> = OnceLock::new();
    if !fonts::system_scanned() {
        fonts::scan_system();
    }
    let revision = fonts::revision();
    let key = (primary, cluster.to_owned());
    let mut known = KNOWN.get_or_init(Default::default).lock().unwrap_or_else(PoisonError::into_inner);
    if known.revision != revision || known.clusters.len() > MAX_KNOWN_CLUSTERS {
        *known = Known { revision, color: color_faces(), clusters: HashMap::new() };
    }
    if let Some(&face) = known.clusters.get(&key) {
        return face;
    }
    let chosen = fonts::face(primary);
    let same_family = |&face: &FaceId| fonts::face(face).info.family.eq_ignore_ascii_case(&chosen.info.family);
    let colored = has_color(&chosen);
    let own = (colored && chosen.is_installed()).then_some(primary).or_else(|| known.color.iter().copied().find(same_family));
    let face = match own {
        None if is_emoji_family(&chosen) || colored && cluster.chars().next().is_some_and(|c| chosen.has_char(c)) => None,
        own => own.into_iter().chain(known.color.iter().copied()).find(|&face| draws(face, cluster)),
    };
    known.clusters.insert(key, face);
    face
}

#[cfg(test)]
pub(crate) mod fixture;
#[cfg(test)]
mod tests;
