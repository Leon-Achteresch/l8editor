use super::*;
use crate::emoji::fixture::{self, outline as box_outline, words};

const FAMILY: &str = "Outline Limits";
const ROOT: GlyphId = GlyphId::new(2);
const ROOF: [i16; 4] = [100, 0, 900, 800];

fn composite(parts: &[u16]) -> Vec<u8> {
    let mut glyph = words(&[-1, 0, 0, 1000, 1000]);
    for (index, &part) in parts.iter().enumerate() {
        let more = if index + 1 < parts.len() { 0x20 } else { 0 };
        glyph.extend(words(&[0x3 | more, part.into(), 0, 0]));
    }
    glyph
}

fn doubled(depth: u16, leaf: Vec<u8>) -> Vec<u8> {
    let nested = (0..depth).map(|level| composite(&[level + 3; 2]));
    let glyphs: Vec<Vec<u8>> = [vec![], vec![]].into_iter().chain(nested).chain([leaf]).collect();
    fixture::font_of(FAMILY, &[('A', 2)], &glyphs, vec![])
}

fn many_points(count: u16) -> Vec<u8> {
    let mut glyph = words(&[1, 0, 0, 900, 800, i32::from(count) - 1, 0]);
    glyph.extend(std::iter::repeat_n(0x31, count.into()));
    glyph.resize(glyph.len().next_multiple_of(4), 0);
    glyph
}

fn loaded(font: &[u8]) -> Result<BezPath, Refusal> {
    outline(&FontRef::new(font).unwrap(), ROOT, LocationRef::default())
}

#[test]
fn nested_glyphs_are_counted_before_they_are_loaded() {
    let boxes = loaded(&doubled(5, box_outline(Some(ROOF)))).unwrap();
    assert_eq!(boxes.elements().iter().filter(|part| matches!(part, kurbo::PathEl::MoveTo(_))).count(), 32);
    for leaf in [box_outline(Some(ROOF)), vec![]] {
        assert_eq!(loaded(&doubled(30, leaf)), Err(Refusal::Unusable));
    }
    assert!(loaded(&doubled(1, many_points(30_000))).is_ok());
    assert_eq!(loaded(&doubled(5, many_points(30_000))), Err(Refusal::Unusable));
}

fn index(entries: &[Vec<u8>]) -> Vec<u8> {
    let mut end = 1;
    let mut table = [&words(&[entries.len() as i32])[..], &[4], &fixture::longs(&[1])].concat();
    for entry in entries {
        end += entry.len() as u32;
        table.extend(fixture::longs(&[end]));
    }
    table.extend(entries.concat());
    table
}

fn calling_font(calls: usize, depth: u8) -> Vec<u8> {
    const RETURN: u8 = 11;
    const CALL: u8 = 29;
    const NUMBER: u8 = 139;
    const BIAS: u8 = 107;
    let call = |subroutine: u8| [NUMBER - BIAS + subroutine, CALL];
    let mut subroutines: Vec<Vec<u8>> = (1..depth).map(|next| [call(next).repeat(calls), vec![RETURN]].concat()).collect();
    subroutines.push(vec![NUMBER + 10, NUMBER, 5, NUMBER, NUMBER + 10, 5, RETURN]);
    let glyph = [&[NUMBER, NUMBER, 21][..], &call(0), &[14]].concat();
    let glyphs = index(&[vec![14], vec![14], glyph]);
    let start = [&[1, 0, 4, 1][..], &index(&[b"A".to_vec()])].concat();
    let rest = [&words(&[0])[..], &index(&subroutines)].concat();
    let top = |at: usize| index(&[[&[29][..], &fixture::longs(&[at as u32]), &[17]].concat()]);
    let at = start.len() + top(0).len() + rest.len();
    fixture::font_of(FAMILY, &[('A', 2)], &[vec![], vec![], vec![]], vec![(*b"CFF ", [start, top(at), rest, glyphs].concat())])
}

#[test]
fn nested_subroutines_are_counted_before_they_run() {
    let cubic = |font: Vec<u8>| {
        let font = FontRef::new(&font).unwrap();
        let mut meter = Meter::new(MOST_GLYPH_POINTS, MOST_GLYPH_WORK);
        meter.add_glyph(&font, ROOT, LocationRef::default()).map(|()| meter.work)
    };
    assert!(cubic(calling_font(2, 3)).is_some_and(|work| work > 7 * PART_WORK));
    assert_eq!(cubic(calling_font(60, 9)), None);
}

fn index_of(entries: &[Vec<u8>]) -> Vec<u8> {
    [&[0; 2][..], &index(entries)].concat()
}

fn blending_font(axes: u16, regions: u16, charstring: &[u8], private: &[u8]) -> Vec<u8> {
    const NUMBER: u8 = 29;
    let place = |at: usize| [&[NUMBER][..], &fixture::longs(&[at as u32])].concat();
    let list = [words(&[axes.into(), 1]), words(&[-0x4000, 0x2000, 0x4000]).repeat(axes.into())].concat();
    let set = words(&[&[0, 0, i32::from(regions)][..], &vec![0; regions.into()]].concat());
    let store = [words(&[-1, 1]), fixture::longs(&[16]), words(&[2]), fixture::longs(&[16 + list.len() as u32; 2]), list, set].concat();
    let square = [149, 139, 21, 239, 139, 139, 239, 39, 139, 5];
    let glyphs = index_of(&[vec![], vec![], [charstring, &square].concat()]);
    let at_glyphs = 5 + 19 + 4;
    let at_store = at_glyphs + glyphs.len();
    let at_private = at_store + store.len();
    let fonts = index_of(&[[place(private.len()), place(at_private), vec![18]].concat()]);
    let top = [place(at_glyphs), vec![17], place(at_store), vec![24], place(at_private + private.len()), vec![12, 36]].concat();
    let table = [&[2, 0, 5, 0, top.len() as u8][..], &top, &[0; 4], &glyphs, &store, private, &fonts].concat();
    let mut font = fixture::font_of(FAMILY, &[('A', 2)], &[vec![], vec![], vec![]], vec![(*b"CFF2", table)]);
    let quadratic = font.windows(4).position(|tag| tag == b"glyf").unwrap();
    font[quadratic..quadratic + 4].copy_from_slice(b"glyg");
    font
}

#[test]
fn blending_counts_with_its_axes_and_regions() {
    let switches = [140, 15, 139, 15];
    let switches_of_dict = [140, 22, 139, 22];
    let empty_blend = [139, 16];
    for (charstring, private) in [(&switches[..], &[][..]), (&empty_blend, &[]), (&[], &switches_of_dict)] {
        let drawn = |axes, regions, times| loaded(&blending_font(axes, regions, &charstring.repeat(times), &private.repeat(times)));
        assert!(drawn(3, 16, 200).is_ok_and(|path| path.elements().len() > 4));
        assert_eq!(drawn(MOST_AXES, 16, 10_000), Err(Refusal::Unusable));
        assert_eq!(drawn(MOST_AXES + 1, 16, 0), Err(Refusal::Unusable));
    }
    assert_eq!(loaded(&blending_font(1, 30_000, &empty_blend.repeat(200), &[])), Err(Refusal::Unusable));
}

fn varied_font(axes: u16, tuples: u16, parts: usize) -> Vec<u8> {
    const GLYPHS: usize = 4;
    let data = [words(&[tuples.into(), 4 + 4 * i32::from(tuples)]), vec![0; 4 * usize::from(tuples)]].concat();
    let end = data.len() as u32;
    let head = 20 + 4 * (GLYPHS as u32 + 1);
    let places = [words(&[1, 0, axes.into(), 1]), fixture::longs(&[head + end]), words(&[GLYPHS as i32, 1]), fixture::longs(&[head, 0, 0, 0, 0, end])];
    let table = [places.concat(), data, vec![0; 2 * usize::from(axes)]].concat();
    let glyphs = [vec![], vec![], composite(&vec![3; parts]), box_outline(Some(ROOF))];
    fixture::font_of(FAMILY, &[('A', 2)], &glyphs, vec![(*b"gvar", table)])
}

#[test]
fn variations_count_with_their_axes() {
    let bold = [skrifa::raw::types::F2Dot14::from_f32(1.0)];
    let drawn = |font: &[u8]| outline(&FontRef::new(font).unwrap(), ROOT, LocationRef::new(&bold));
    assert!(drawn(&varied_font(20, 60, 20)).is_ok_and(|path| path.elements().len() == 100));
    assert_eq!(drawn(&varied_font(MOST_AXES, 4_095, 20)), Err(Refusal::Unusable));
    assert_eq!(drawn(&varied_font(MOST_AXES + 1, 1, 1)), Err(Refusal::Unusable));
}

#[test]
fn a_font_with_too_many_axes_leaves_its_text_to_another_font() {
    let family = "Outline Limits Axes";
    let face = fixture::install(family, varied_font(MOST_AXES + 1, 1, 1));
    assert!(crate::fonts::face(face).font().is_none());
    assert_ne!(crate::fonts::fallback_for('A', face), face);
}

#[test]
fn glyphs_composed_of_variable_parts_are_left_to_another_font() {
    let head = [words(&[1, 0]), fixture::longs(&[24, 0, 0, 0, 30])].concat();
    let coverage = words(&[1, 1, 2]);
    let table = [head, coverage, fixture::longs(&[0])].concat();
    let boxes = [vec![], vec![], box_outline(Some(ROOF)), box_outline(Some(ROOF))];
    let bytes = fixture::font_of(FAMILY, &[('A', 2)], &boxes, vec![(*b"VARC", table)]);
    let font = FontRef::new(&bytes).unwrap();
    assert_eq!(outline(&font, ROOT, LocationRef::default()), Err(Refusal::Unusable));
    assert!(outline(&font, GlyphId::new(3), LocationRef::default()).is_ok());
}

#[test]
fn a_full_text_does_not_search_the_installed_fonts() {
    crate::fonts::scan_system();
    let start = std::time::Instant::now();
    let found = with_left(Some(0), || (0x1_2000..0x1_2080).filter_map(char::from_u32).all(|c| crate::fonts::fallback_for(c, 0) == 0));
    assert!(found && start.elapsed().as_millis() < 200, "{:?}", start.elapsed());
}

#[test]
fn one_text_loads_a_limited_number_of_heavy_glyphs() {
    let heavy = composite(&[1; 14_000]);
    let glyphs: Vec<Vec<u8>> = [vec![], vec![]].into_iter().chain((0..30).map(|_| heavy.clone())).collect();
    let bytes = fixture::font_of(FAMILY, &[('A', 2)], &glyphs, vec![]);
    let font = FontRef::new(&bytes).unwrap();
    let load = |glyph: u32| outline(&font, GlyphId::new(glyph), LocationRef::default());
    let in_one_text = within_text(|| (2..32).map(load).collect::<Vec<_>>());
    let loaded = in_one_text.iter().take_while(|outline| outline.is_ok()).count();
    assert!(loaded > 15 && loaded < 30, "{loaded}");
    assert!(in_one_text[loaded..].iter().all(|outline| *outline == Err(Refusal::TextIsFull)));
    assert!((2..32).all(|glyph| load(glyph).is_ok()));
    assert!(within_text(|| apart_from_text(|| (2..32).all(|glyph| load(glyph).is_ok())) && load(2).is_ok()));
}

#[test]
fn a_full_text_is_no_reason_to_forget_what_a_font_can_draw() {
    let face = fixture::install("Outline Limits Kept", fixture::font("Outline Limits Kept", &[('A', 2), ('B', 0)], vec![]));
    let face = crate::fonts::face(face);
    assert!(!with_left(Some(0), || face.has_char('A')));
    assert!(face.has_char('A') && with_left(Some(0), || face.has_char('A')));
    let mut kept = Outlines::default();
    assert_eq!(kept.keep(1, Err(Refusal::TextIsFull)), None);
    assert_eq!((kept.get(&1), kept.keep(1, Err(Refusal::Unusable)), kept.get(&1)), (None, None, Some(None)));
}

#[test]
fn kept_outlines_are_dropped_before_they_fill_the_memory() {
    let path = || Ok(kurbo::Shape::to_path(&kurbo::Rect::new(0.0, 0.0, 1.0, 1.0), 0.1));
    let mut kept = Outlines::default();
    kept.keep(1, path());
    kept.elements = KEPT_ELEMENTS - 1;
    kept.keep(2, path());
    assert!(kept.get(&1).is_none() && kept.get(&2).is_some_and(|path| path.is_some()));
    assert_eq!(kept.elements, 5);
}

#[test]
fn no_glyph_of_the_fonts_of_this_system_is_refused() {
    crate::fonts::scan_system();
    for face in crate::fonts::all_faces().iter().filter(|face| face.is_installed()) {
        let bytes = match &face.info.data {
            crate::fonts::FaceData::Static(bytes) => bytes.to_vec(),
            crate::fonts::FaceData::File(file) => std::fs::read(file).unwrap_or_default(),
            crate::fonts::FaceData::Shared(_) => continue,
        };
        let Ok(font) = FontRef::from_index(&bytes, face.info.index) else { continue };
        let lightest = font.axes().location(font.axes().iter().map(|axis| (axis.tag(), axis.min_value())));
        for location in [LocationRef::default(), LocationRef::from(&lightest)] {
            for glyph in (0..font.maxp().map_or(0, |table| table.num_glyphs().into())).map(GlyphId::new) {
                let mut meter = Meter::new(MOST_GLYPH_POINTS, MOST_GLYPH_WORK);
                assert!(meter.add_glyph(&font, glyph, location).is_some(), "{} {}: {glyph}", face.info.family, face.info.style);
            }
        }
    }
}
