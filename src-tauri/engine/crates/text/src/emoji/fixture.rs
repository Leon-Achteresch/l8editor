use std::sync::Arc;

use super::fonts::{self, FaceData, FaceId, FaceInfo, FontSource};

pub const EM: i16 = 1000;
pub const EMOJI_GLYPH: u16 = 2;
const UPPER_HALF: u16 = 3;
const BOXES: [Option<[i16; 4]>; 4] = [Some([0, 0, 500, 500]), None, Some([100, 0, 900, 800]), Some([100, 400, 900, 800])];

pub type Table = ([u8; 4], Vec<u8>);

pub fn words(values: &[i32]) -> Vec<u8> {
    values.iter().flat_map(|value| (*value as u16).to_be_bytes()).collect()
}

pub fn longs(values: &[u32]) -> Vec<u8> {
    values.iter().flat_map(|value| value.to_be_bytes()).collect()
}

pub fn outline(b: Option<[i16; 4]>) -> Vec<u8> {
    let Some([x0, y0, x1, y1]) = b.map(|b| b.map(i32::from)) else { return vec![] };
    let mut glyph = words(&[1, x0, y0, x1, y1, 3, 0]);
    glyph.extend([1; 4]);
    glyph.extend(words(&[x0, 0, x1 - x0, 0, y0, y1 - y0, 0, y0 - y1]));
    glyph
}

fn character_map(chars: &[(char, u16)]) -> Vec<u8> {
    let mut chars = chars.to_vec();
    chars.sort_unstable();
    let mut table = words(&[0, 1, 3, 10, 0, 12, 12, 0]);
    table.extend(longs(&[16 + 12 * chars.len() as u32, 0, chars.len() as u32]));
    table.extend(chars.iter().flat_map(|&(c, glyph)| longs(&[c as u32, c as u32, glyph.into()])));
    table
}

fn names(family: &str) -> Vec<u8> {
    let strings = [family, "Regular"].map(|text| text.encode_utf16().flat_map(u16::to_be_bytes).collect::<Vec<u8>>());
    let mut table = words(&[0, 2, 30]);
    let mut offset = 0;
    for (index, text) in strings.iter().enumerate() {
        table.extend(words(&[3, 1, 0x409, index as i32 + 1, text.len() as i32, offset]));
        offset += text.len() as i32;
    }
    table.extend(strings.concat());
    table
}

fn zigzag(points: u16) -> Vec<u8> {
    let mut glyph = words(&[1, 0, 0, 1000, 800, i32::from(points) - 1, 0]);
    glyph.resize(glyph.len() + usize::from(points), 1);
    glyph.extend((0..points).flat_map(|point| words(&[if point % 2 == 0 { 700 } else { -700 }])));
    glyph.extend((0..points).flat_map(|point| words(&[if point % 3 == 0 { 600 } else { -300 }])));
    glyph
}

pub fn font(family: &str, chars: &[(char, u16)], color: Vec<Table>) -> Vec<u8> {
    font_of(family, chars, &BOXES.map(outline), color)
}

pub fn font_with_long_outline(family: &str, chars: &[(char, u16)], points: u16, color: Vec<Table>) -> Vec<u8> {
    let mut glyphs = BOXES.map(outline);
    glyphs[usize::from(EMOJI_GLYPH)] = zigzag(points);
    font_of(family, chars, &glyphs, color)
}

pub fn font_of(family: &str, chars: &[(char, u16)], glyphs: &[Vec<u8>], extra: Vec<Table>) -> Vec<u8> {
    let count = glyphs.len() as i32;
    let offsets = glyphs.iter().scan(0, |end, glyph| {
        *end += glyph.len() as u32;
        Some(*end)
    });
    let mut head = words(&[1, 0, 1, 0, 0, 0, 0x5F0F, 0x3CF5, 0, EM.into()]);
    head.extend([0; 16]);
    head.extend(words(&[0, 0, 900, 800, 0, 8, 2, 1, 0]));
    let mut hhea = words(&[1, 0, 800, -200, 0, EM.into(), 0, 0, 900, 1, 0, 0]);
    hhea.extend([0; 8]);
    hhea.extend(words(&[0, count]));
    let mut tables = vec![
        (*b"cmap", character_map(chars)),
        (*b"glyf", glyphs.concat()),
        (*b"head", head),
        (*b"hhea", hhea),
        (*b"hmtx", glyphs.iter().flat_map(|glyph| [&words(&[EM.into()])[..], glyph.get(2..4).unwrap_or(&[0; 2])].concat()).collect()),
        (*b"loca", longs(&std::iter::once(0).chain(offsets).collect::<Vec<_>>())),
        (*b"maxp", words(&[1, 0, count, -1, -1, -1, -1, 2, 0, 0, 0, 0, 0, 0, -1, 32])),
        (*b"name", names(family)),
    ];
    tables.extend(extra);
    tables.sort_unstable();
    let mut directory = words(&[1, 0, tables.len() as i32, 128, 3, 0]);
    let mut body = vec![];
    let start = 12 + 16 * tables.len();
    for (tag, table) in &tables {
        directory.extend(tag);
        directory.extend(longs(&[0, (start + body.len()) as u32, table.len() as u32]));
        body.extend(table);
        body.resize(body.len().next_multiple_of(4), 0);
    }
    [directory, body].concat()
}

pub fn red_with_blue_top() -> Vec<Table> {
    let mut layers = words(&[0, 1, 0, 14, 0, 20, 2, i32::from(EMOJI_GLYPH), 0, 2]);
    layers.extend(words(&[EMOJI_GLYPH.into(), 0, UPPER_HALF.into(), 1]));
    let mut palette = words(&[0, 2, 1, 2, 0, 14, 0]);
    palette.extend([0, 0, 255, 255, 255, 0, 0, 255]);
    vec![(*b"COLR", layers), (*b"CPAL", palette)]
}

pub fn painted(paints: &[u8]) -> Vec<Table> {
    layered(paints, 0, &[])
}

pub fn layered(paints: &[u8], root: usize, layers: &[usize]) -> Vec<Table> {
    let mut table = words(&[1, 0, 0, 0, 0, 0, 0]);
    table.extend(longs(&[34, 44, 0, 0, 0, 1]));
    let list = 4 + 4 * layers.len();
    table.extend(words(&[EMOJI_GLYPH.into()]));
    table.extend(longs(&[(10 + list + root) as u32, layers.len() as u32]));
    table.extend(layers.iter().flat_map(|layer| longs(&[(list + layer) as u32])));
    table.extend(paints);
    vec![(*b"COLR", table), red_with_blue_top().remove(1)]
}

struct Single(FaceInfo);

impl FontSource for Single {
    fn faces(&self) -> Vec<FaceInfo> {
        vec![self.0.clone()]
    }
}

pub fn install_from(origin: &'static str, family: &str, data: FaceData) -> FaceId {
    let info = FaceInfo {
        family: family.into(),
        style: "Regular".into(),
        weight: 400,
        italic: false,
        index: 0,
        data,
        origin,
        native_family: None,
        full_name: family.into(),
        postscript: None,
        variable: false,
        instances: vec![],
    };
    fonts::add_source(&Single(info));
    let faces = fonts::all_faces();
    faces.iter().rev().find(|face| face.info.family == family && face.info.origin == origin).unwrap().id
}

pub fn install(family: &str, font: Vec<u8>) -> FaceId {
    install_from(fonts::SYSTEM, family, FaceData::Shared(Arc::new(font)))
}
