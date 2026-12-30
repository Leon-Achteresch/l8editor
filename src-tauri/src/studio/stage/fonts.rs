use l8engine_engine::text::fonts::{BUNDLED, DEFAULT_FAMILY, Face, FaceData, all_faces, scan_system};
use std::cmp::Reverse;
use std::sync::Arc;

const DEFAULT_WEIGHTS: [u16; 5] = [400, 500, 600, 700, 800];
const REGULAR: u16 = 400;
const MOST_FONTS: usize = 12;
const MOST_NEAR: usize = 5;
const COLLECTION: &[u8; 4] = b"ttcf";
const HEADER_BYTES: usize = 12;
const RECORD_BYTES: usize = 16;

pub struct Font {
    pub family: String,
    pub weight: u16,
    pub found: u16,
    face: Arc<Face>,
}

fn wish(text: &str) -> Result<(String, u16), String> {
    let (family, weight) = text.rsplit_once(':').map_or((text, None), |(family, weight)| (family, Some(weight)));
    let weight = weight.map_or(Some(REGULAR), |weight| weight.trim().parse().ok().filter(|weight| (1..=1_000).contains(weight)));
    match (family.trim(), weight) {
        ("", _) | (_, None) => Err(format!("fonts: „{text}“ ist unlesbar. Schreib Familie:Gewicht, zum Beispiel \"Inter:700\".")),
        (family, Some(weight)) => Ok((family.to_string(), weight)),
    }
}

fn faces_of(family: &str) -> Vec<Arc<Face>> {
    all_faces().into_iter().filter(|face| face.info.family.eq_ignore_ascii_case(family) && !face.info.italic).collect()
}

fn best(faces: &[Arc<Face>], weight: u16) -> Option<(u16, Arc<Face>)> {
    let offered = faces.iter().flat_map(|face| {
        let instances = face.info.instances.iter().filter(|instance| !instance.italic(false)).map(|instance| instance.weight(face.info.weight));
        std::iter::once(face.info.weight).chain(instances).map(move |found| (found, face))
    });
    offered.min_by_key(|(found, face)| (found.abs_diff(weight), face.info.variable)).map(|(found, face)| (found, face.clone()))
}

fn distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (line, letter) in a.chars().enumerate() {
        let mut corner = std::mem::replace(&mut row[0], line + 1);
        for (column, other) in b.iter().enumerate() {
            let changed = corner + usize::from(letter != *other);
            corner = row[column + 1];
            row[column + 1] = changed.min(corner + 1).min(row[column] + 1);
        }
    }
    row[b.len()]
}

fn near(family: &str) -> Vec<String> {
    let wanted = family.to_lowercase();
    let first = wanted.split(' ').next().unwrap_or_default();
    let mut names: Vec<String> = all_faces().iter().map(|face| face.info.family.clone()).collect();
    names.sort();
    names.dedup();
    names.sort_by_cached_key(|name| {
        let name = name.to_lowercase();
        (Reverse(name.contains(&wanted) || wanted.contains(&name)), Reverse(name.starts_with(first)), distance(&wanted, &name))
    });
    names.truncate(MOST_NEAR);
    names
}

fn find(text: &str) -> Result<Font, String> {
    let (family, weight) = wish(text)?;
    if !faces_of(&family).iter().any(|face| face.info.origin == BUNDLED) {
        scan_system();
    }
    let faces: Vec<Arc<Face>> = faces_of(&family).into_iter().filter(|face| face.font().is_some()).collect();
    let (found, face) = best(&faces, weight).ok_or_else(|| format!("Die Schrift „{family}“ gibt es auf diesem Rechner nicht. Ähnlich: {}. list_fonts nennt alle.", near(&family).join(", ")))?;
    Ok(Font { family: face.info.family.clone(), weight, found, face })
}

pub fn chosen(wanted: &[String]) -> Result<Vec<Font>, String> {
    if wanted.len() > MOST_FONTS {
        return Err(format!("Höchstens {MOST_FONTS} Schriftschnitte je Szene."));
    }
    let default = || DEFAULT_WEIGHTS.iter().map(|weight| format!("{DEFAULT_FAMILY}:{weight}")).collect();
    let mut wanted: Vec<String> = if wanted.is_empty() { default() } else { wanted.to_vec() };
    let mut seen = std::collections::HashSet::new();
    wanted.retain(|text| seen.insert(text.to_lowercase()));
    wanted.iter().map(|text| find(text)).collect()
}

fn number(bytes: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_be_bytes(*bytes.get(at..)?.first_chunk()?))
}

fn single(bytes: &[u8], index: u32) -> Option<Vec<u8>> {
    if bytes.first_chunk() != Some(COLLECTION) {
        return Some(bytes.to_vec());
    }
    let start = number(bytes, HEADER_BYTES + 4 * index as usize)? as usize;
    let count = usize::from(u16::from_be_bytes(*bytes.get(start + 4..)?.first_chunk()?));
    let mut out = bytes.get(start..start + HEADER_BYTES + count * RECORD_BYTES)?.to_vec();
    for table in 0..count {
        let record = HEADER_BYTES + table * RECORD_BYTES;
        let (from, length) = (number(&out, record + 8)? as usize, number(&out, record + 12)? as usize);
        let place = u32::try_from(out.len()).ok()?;
        out[record + 8..record + 12].copy_from_slice(&place.to_be_bytes());
        out.extend_from_slice(bytes.get(from..from.checked_add(length)?)?);
        out.resize(out.len().next_multiple_of(4), 0);
    }
    Some(out)
}

impl Font {
    pub fn bytes(&self) -> Result<Vec<u8>, String> {
        let info = &self.face.info;
        let read = match &info.data {
            FaceData::Static(bytes) => single(bytes, info.index),
            FaceData::Shared(bytes) => single(bytes, info.index),
            FaceData::File(path) => std::fs::read(path).ok().and_then(|bytes| single(&bytes, info.index)),
        };
        read.ok_or_else(|| format!("Die Schrift „{}“ ist nicht lesbar. Nimm eine andere aus list_fonts.", self.family))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn collection(fonts: &[&[u8]]) -> Vec<u8> {
        let mut out = COLLECTION.to_vec();
        out.extend([0, 1, 0, 0]);
        out.extend((fonts.len() as u32).to_be_bytes());
        let mut start = HEADER_BYTES + 4 * fonts.len();
        for font in fonts {
            out.extend((start as u32).to_be_bytes());
            start += font.len();
        }
        for font in fonts {
            let base = out.len() as u32;
            let mut font = font.to_vec();
            let count = usize::from(u16::from_be_bytes([font[4], font[5]]));
            for table in 0..count {
                let at = HEADER_BYTES + table * RECORD_BYTES + 8;
                let moved = number(&font, at).unwrap() + base;
                font[at..at + 4].copy_from_slice(&moved.to_be_bytes());
            }
            out.extend(font);
        }
        out
    }

    #[test]
    fn a_weight_the_family_lacks_becomes_the_nearest_one() {
        let fonts = chosen(&[]).unwrap();
        assert_eq!(fonts.iter().map(|font| font.weight).collect::<Vec<_>>(), DEFAULT_WEIGHTS);
        assert!(fonts.iter().all(|font| font.family == "Inter" && font.found.abs_diff(font.weight) <= 100));
        let bold = chosen(&["inter:700".into(), "Inter:700".into()]).unwrap();
        assert_eq!((bold.len(), bold[0].found, bold[0].family.as_str()), (1, 700, "Inter"));
        assert!(bold[0].bytes().unwrap().starts_with(&[0, 1, 0, 0]));
    }

    #[test]
    fn a_missing_family_names_similar_ones() {
        let error = chosen(&["Intre:700".into()]).err().unwrap();
        assert!(error.contains("„Intre“") && error.contains("Inter"), "{error}");
        for wrong in ["Inter:fett", ":700", "Inter:0"] {
            assert!(chosen(&[wrong.into()]).err().unwrap().contains("Familie:Gewicht"), "{wrong}");
        }
    }

    #[test]
    fn one_face_of_a_collection_becomes_a_font_of_its_own() {
        let (regular, bold) = (l8engine_engine::text::fonts::INTER_REGULAR, l8engine_engine::text::fonts::INTER_BOLD);
        let packed = collection(&[regular, bold]);
        let tables = |font: &[u8]| {
            let count = usize::from(u16::from_be_bytes([font[4], font[5]]));
            (0..count).map(|table| {
                let record = HEADER_BYTES + table * RECORD_BYTES;
                let (from, length) = (number(font, record + 8).unwrap() as usize, number(font, record + 12).unwrap() as usize);
                (font[record..record + 4].to_vec(), font[from..from + length].to_vec())
            }).collect::<Vec<_>>()
        };
        assert_eq!(tables(&single(&packed, 1).unwrap()), tables(bold));
        assert_eq!(single(regular, 0).unwrap(), regular);
        assert!(single(&packed, 9).is_none() && single(&packed[..200], 1).is_none());
    }
}
