use super::*;

fn found(text: &str) -> Vec<&str> {
    clusters(text).into_iter().map(|range| &text[range]).collect()
}

#[test]
fn composed_emoji_stay_in_one_piece() {
    for emoji in ["😀", "👍🏽", "❤️", "👨‍👩‍👧‍👦", "🇩🇪", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "1️⃣", "#⃣", "🏳️‍🌈", "👩🏻‍❤️‍💋‍👨🏿", "🧑‍🦰", "☝🏿", "⭐", "🙋‍♀️", "🙋‍♀", "⛓️‍💥"]
    {
        assert_eq!(found(emoji), [emoji]);
        assert_eq!(found(&format!("a{emoji}b {emoji}{emoji}")), [emoji; 3]);
    }
}

#[test]
fn ordinary_text_and_text_style_symbols_are_no_emoji() {
    for text in [
        "",
        "Größe 100 % – „ok“ …",
        "1234567890#*",
        "© ® ™ ❤ ☀ ✔ → ■",
        "⭐\u{FE0E}",
        "❤\u{FE0E}",
        "漢字かな한국",
        "नमस्ते",
        "a\u{200D}b",
        "🇩",
        "\u{FE0F}\u{200D}",
    ] {
        assert_eq!(found(text), Vec::<&str>::new(), "{text:?}");
    }
}

#[test]
fn flags_pair_up_from_the_left() {
    assert_eq!(found("🇩🇪🇫🇷🇮"), ["🇩🇪", "🇫🇷"]);
}

const STAR: char = '⭐';
const PIXELS: u32 = 64;

fn two_colors() -> Vec<u8> {
    let image = image::RgbaImage::from_fn(PIXELS, PIXELS, |_, y| if y < PIXELS / 2 { image::Rgba([0, 0, 255, 255]) } else { image::Rgba([255, 0, 0, 128]) });
    let mut png = std::io::Cursor::new(vec![]);
    image.write_to(&mut png, image::ImageFormat::Png).unwrap();
    png.into_inner()
}

fn long(value: usize) -> [u8; 4] {
    (value as u32).to_be_bytes()
}

fn apple_bitmaps(png: &[u8]) -> Vec<([u8; 4], Vec<u8>)> {
    let copy = [&[0, 0, 0, 0][..], b"dupe", &fixture::EMOJI_GLYPH.to_be_bytes()].concat();
    let picture = [&[0, 1, 0, 2][..], b"png ", png].concat();
    let data = 4 + 4 * (4 + 1);
    let ends = [data, data, data, data + picture.len(), data + picture.len() + copy.len()].map(long).concat();
    let strike = [&[0, PIXELS as u8, 0, 72][..], &ends, &picture, &copy].concat();
    vec![(*b"sbix", [&[0, 1, 0, 1][..], &long(1), &long(12), &strike].concat())]
}

fn google_bitmaps(png: &[u8]) -> Vec<([u8; 4], Vec<u8>)> {
    let glyph = fixture::EMOJI_GLYPH.to_be_bytes();
    let side = PIXELS as u8;
    let picture = [&[side, side, 1, side, 9][..], &long(png.len()), png].concat();
    let subtable = [&glyph[..], &glyph, &long(8), &[0, 1, 0, 17], &long(4), &long(0), &long(picture.len())].concat();
    let size = [&long(56)[..], &long(subtable.len()), &long(1), &long(0), &[0; 24], &glyph, &glyph, &[side, side, 32, 1]].concat();
    vec![(*b"CBDT", [&[0, 3, 0, 0][..], &picture].concat()), (*b"CBLC", [&[0, 3, 0, 0][..], &long(1), &size, &subtable].concat())]
}

const CHARS: [(char, u16); 3] = [(STAR, fixture::EMOJI_GLYPH), ('A', fixture::EMOJI_GLYPH), ('✨', 3)];

fn install(family: &str, color: Vec<([u8; 4], Vec<u8>)>) -> FaceId {
    fixture::install(family, fixture::font(family, &CHARS, color))
}

fn color_at(picture: &Picture, x: f64, y: f64) -> [u8; 4] {
    let at = picture.to_units.inverse() * kurbo::Point::new(x, y);
    picture.premultiplied[(at.y as u32 * picture.width + at.x as u32) as usize]
}

#[test]
fn every_color_font_format_draws_its_own_colors_upright() {
    let png = two_colors();
    let whole = kurbo::Rect::new(100.0, 0.0, 900.0, 800.0);
    let em = f64::from(fixture::EM);
    let pixel = em / f64::from(PIXELS);
    let square = kurbo::Rect::new(0.0, 0.0, em, em);
    let apple = square + kurbo::Vec2::new(100.0 + pixel, 2.0 * pixel);
    let google = square + kurbo::Vec2::new(pixel, 0.0);
    for (family, color, reach, bottom) in [
        ("Layered Colors", fixture::red_with_blue_top(), whole, [255, 0, 0, 255]),
        ("Apple Bitmaps", apple_bitmaps(&png), apple, [128, 0, 0, 128]),
        ("Google Bitmaps", google_bitmaps(&png), google, [128, 0, 0, 128]),
    ] {
        let face = install(family, color);
        assert_eq!(face_for("⭐", face), Some(face), "{family}");
        let gid = fixture::EMOJI_GLYPH.into();
        let found = bounds(face, gid).unwrap();
        assert!((found.origin() - reach.origin()).hypot() < 1.0 && (found.size() - reach.size()).to_vec2().hypot() < 1.0, "{family}: {found:?}");
        for em in [8.0, 40.0, 300.0] {
            let picture = picture(face, gid, em).unwrap();
            let center = reach.center();
            assert_eq!(color_at(&picture, center.x, center.y + reach.height() / 4.0), [0, 0, 255, 255], "{family} {em}");
            assert_eq!(color_at(&picture, center.x, center.y - reach.height() / 4.0), bottom, "{family} {em}");
        }
    }
}

#[test]
fn a_copied_apple_picture_leads_to_its_original() {
    let face = install("Apple Copies", apple_bitmaps(&two_colors()));
    assert_eq!(face_for("✨", face), Some(face));
    assert_eq!(picture(face, 3, 8.0).unwrap().premultiplied, picture(face, fixture::EMOJI_GLYPH.into(), 8.0).unwrap().premultiplied);
}

#[test]
fn broken_color_tables_never_panic() {
    let png = two_colors();
    for (index, mut tables) in [fixture::red_with_blue_top(), apple_bitmaps(&png), google_bitmaps(&png)].into_iter().enumerate() {
        for cut in [0, 5, 11, 20, 60] {
            for (_, table) in &mut tables {
                let kept = table.len().saturating_sub(cut);
                table.truncate(kept);
            }
            let face = install(&format!("Broken {index} {cut}"), tables.clone());
            face_for("⭐", face);
            picture(face, fixture::EMOJI_GLYPH.into(), 40.0);
        }
    }
}

#[test]
fn only_the_emoji_of_a_color_font_are_drawn_in_color() {
    install("Mixed Colors", fixture::red_with_blue_top());
    let doc = l8engine_keyframe::TextDoc { text: "A⭐A⭐\u{FE0E}".into(), font: "Mixed Colors".into(), ..Default::default() };
    let emoji: Vec<bool> = crate::layout_doc(&doc).glyphs.iter().map(|glyph| !glyph.emoji.is_empty()).collect();
    assert_eq!(emoji[..4], [false, true, false, false]);
}

#[test]
fn composed_emoji_of_this_system_take_the_room_of_one_even_without_ligatures() {
    let inter = fonts::resolve("Inter", "Regular").face;
    for emoji in ["😀", "👍🏽", "❤️", "👨‍👩‍👧‍👦", "🏳️‍🌈", "1️⃣"] {
        if face_for(emoji, inter).is_none() {
            eprintln!("skipped {emoji}: this system has no color font for it");
            continue;
        }
        for ligatures in [true, false] {
            let width = |text: &str| {
                let doc = l8engine_keyframe::TextDoc { text: text.into(), ligatures, ..Default::default() };
                crate::layout_doc(&doc).line_boxes[0][2]
            };
            let room = width(emoji) / width("😀");
            assert!(room > 0.7 && room < 1.3, "{emoji} with ligatures {ligatures}: {room}");
            let doc = l8engine_keyframe::TextDoc { text: format!("a{emoji}b"), ligatures, tracking: 50.0, ..Default::default() };
            let drawn = crate::layout_doc(&doc).glyphs.iter().filter(|glyph| !glyph.emoji.is_empty()).count();
            assert_eq!(drawn, 1, "{emoji} with ligatures {ligatures}");
        }
    }
}

fn near(value: usize) -> [u8; 3] {
    [0, (value >> 8) as u8, value as u8]
}

fn filled_with(brush: &[u8]) -> Vec<u8> {
    [&[10][..], &near(6), &fixture::EMOJI_GLYPH.to_be_bytes(), brush].concat()
}

#[test]
fn a_sweep_gradient_turns_from_the_right_over_the_top() {
    let stops: Vec<u8> = [(0, 0), (0x2000, 0), (0x2000, 1), (0x4000, 1)]
        .iter()
        .flat_map(|&(at, color): &(u16, u16)| [at, color, 0x4000].map(u16::to_be_bytes).concat())
        .collect();
    let sweep =
        [&[8][..], &near(12), &500u16.to_be_bytes(), &400u16.to_be_bytes(), &0xC000u16.to_be_bytes(), &0x4000u16.to_be_bytes(), &[0, 0, 4], &stops].concat();
    let face = install("Sweeping Colors", fixture::painted(&filled_with(&sweep)));
    let picture = picture(face, fixture::EMOJI_GLYPH.into(), 200.0).unwrap();
    assert_eq!(color_at(&picture, 500.0, 600.0), [255, 0, 0, 255]);
    assert_eq!(color_at(&picture, 500.0, 200.0), [0, 0, 255, 255]);
}

#[test]
fn a_font_cannot_keep_the_app_busy_or_fill_its_memory() {
    let solid = [2, 0, 0, 0x40, 0];
    let twice = [&[32][..], &near(8), &[3], &near(8)].concat();
    let nested = |depth: usize| [twice.repeat(depth), filled_with(&solid)].concat();
    let gid = fixture::EMOJI_GLYPH.into();
    assert!(picture(install("Twice Nested", fixture::painted(&nested(3))), gid, 40.0).is_some());
    for depth in [5, 40, 60] {
        let face = install(&format!("Endless {depth}"), fixture::painted(&nested(depth)));
        assert!(bounds(face, gid).is_none() && picture(face, gid, 40.0).is_none(), "{depth}");
    }
    let circle = install("Circle", fixture::painted(&[&[32][..], &near(0), &[3], &near(0)].concat()));
    assert!(bounds(circle, gid).is_none());
    let thirtyfold = [30, 0, 0, 30, -15_000, -12_000].map(|value: i32| (value << 16).to_be_bytes()).concat();
    let vast = [&[12][..], &near(31), &near(7), &thirtyfold, &filled_with(&solid)].concat();
    let picture = picture(install("Vast", fixture::painted(&vast)), gid, 1e9).unwrap();
    assert!(picture.premultiplied.len() < 9_000_000, "{} x {}", picture.width, picture.height);
}

#[test]
fn a_bitmap_that_is_larger_than_announced_or_broken_is_not_used() {
    let mut vast = std::io::Cursor::new(vec![]);
    image::GrayImage::new(5_000, 5_000).write_to(&mut vast, image::ImageFormat::Png).unwrap();
    for (family, png) in [("Vast Bitmap", vast.into_inner()), ("Broken Bitmap", two_colors()[..60].to_vec())] {
        let face = install(family, google_bitmaps(&png));
        assert!(picture(face, fixture::EMOJI_GLYPH.into(), 40.0).is_none(), "{family}");
        assert_ne!(face_for("⭐", face), Some(face), "{family}");
    }
}

#[test]
fn a_chosen_emoji_font_without_colors_stays_as_chosen() {
    assert_eq!(face_for("⭐", install("Plain Emoji Test", vec![])), None);
}

#[test]
fn long_color_lines_and_outlines_count_as_work_too() {
    let gid = fixture::EMOJI_GLYPH.into();
    let gradient = |stops: u16| {
        let line: Vec<u8> = (0..stops).flat_map(|stop| [stop, stop % 2, 0x4000].map(u16::to_be_bytes).concat()).collect();
        let ends = [0u16, 0, 900, 0, 0, 800].map(u16::to_be_bytes).concat();
        filled_with(&[&[4][..], &near(16), &ends, &[0], &stops.to_be_bytes(), &line].concat())
    };
    for (stops, used) in [(64, true), (65, false), (9_000, false)] {
        let face = install(&format!("Stops {stops}"), fixture::painted(&gradient(stops)));
        assert_eq!(picture(face, gid, 40.0).is_some(), used, "{stops}");
    }
    let twice = [&[32][..], &near(8), &[3], &near(8)].concat();
    for (depth, used) in [(0, true), (4, false)] {
        let paints = [twice.repeat(depth), filled_with(&[2, 0, 0, 0x40, 0])].concat();
        let family = format!("Long Outline {depth}");
        let font = fixture::font_with_long_outline(&family, &CHARS, 20_000, fixture::painted(&paints));
        assert_eq!(picture(fixture::install(&family, font), gid, 40.0).is_some(), used, "{depth}");
    }
    let layers = |count: u16| {
        let record = [[fixture::EMOJI_GLYPH, 0].map(u16::to_be_bytes).concat()].concat().repeat(count.into());
        let head = [&[0, 0, 0, 1][..], &long(14), &long(20), &count.to_be_bytes(), &fixture::EMOJI_GLYPH.to_be_bytes(), &[0, 0], &count.to_be_bytes()].concat();
        vec![(*b"COLR", [head, record].concat()), fixture::red_with_blue_top().remove(1)]
    };
    for (count, used) in [(2, true), (40, false)] {
        let family = format!("Layers {count}");
        let font = fixture::font_with_long_outline(&family, &CHARS, 20_000, layers(count));
        assert_eq!(picture(fixture::install(&family, font), gid, 40.0).is_some(), used, "{count}");
    }
}

#[test]
fn joined_emoji_form_one_character_with_even_spacing() {
    install("Joined Colors", fixture::red_with_blue_top());
    let doc = |text: &str| l8engine_keyframe::TextDoc { text: text.into(), font: "Joined Colors".into(), size: 100.0, ..Default::default() };
    for doc in [doc("A⭐\u{200D}⭐A"), l8engine_keyframe::TextDoc { tsume: 100.0, h_scale: 100.0, ..doc("A⭐\u{200D}⭐A") }] {
        let glyphs = crate::layout_doc(&doc).glyphs;
        assert_eq!(glyphs.len(), 3);
        let reach: Vec<kurbo::Rect> = glyphs[1].emoji.iter().map(EmojiPart::reach).collect();
        assert_eq!(reach.len(), 2);
        assert!((glyphs[1].advance - 200.0).abs() < 0.01 && (reach[0].x0 - 10.0).abs() < 0.01 && (reach[1].x1 - 190.0).abs() < 0.01, "{reach:?}");
    }
}

#[test]
fn joined_emoji_stand_upright_side_by_side_in_vertical_text() {
    install("Vertical Colors", fixture::red_with_blue_top());
    let middle = |text: &str| {
        let doc = l8engine_keyframe::TextDoc { text: text.into(), font: "Vertical Colors".into(), size: 100.0, vertical: true, ..Default::default() };
        let glyph = crate::layout_doc(&doc).glyphs.remove(0);
        let reach = glyph.emoji.iter().map(EmojiPart::reach).reduce(|all, part| all.union(part)).unwrap();
        (reach.width(), glyph.origin.x + reach.center().x)
    };
    let ((one, center), (two, center_of_two)) = (middle("⭐"), middle("⭐\u{200D}⭐"));
    assert!((one - 80.0).abs() < 0.01 && (two - 180.0).abs() < 0.01 && (center - center_of_two).abs() < 0.01, "{one} {two} {center} {center_of_two}");
}

#[test]
fn an_endless_chain_of_joined_emoji_is_split_and_stays_complete() {
    install("Chained Colors", fixture::red_with_blue_top());
    let doc = l8engine_keyframe::TextDoc { text: vec!["⭐"; 1_000].join("\u{200D}"), font: "Chained Colors".into(), ..Default::default() };
    let glyphs = crate::layout_doc(&doc).glyphs;
    assert_eq!(glyphs.iter().map(|glyph| glyph.emoji.len()).sum::<usize>(), 1_000);
    assert!(glyphs.iter().all(|glyph| glyph.emoji.len() <= MOST_JOINED + 1));
}

fn data(family: &str, color: Vec<fixture::Table>) -> fonts::FaceData {
    fonts::FaceData::Shared(fixture::font(family, &CHARS, color).into())
}

#[test]
fn colors_come_from_fonts_of_the_system_only() {
    let gid = fixture::EMOJI_GLYPH.into();
    for family in ["Own Emoji Colors", "Own Colors"] {
        let own = fixture::install_from(fonts::PROJECT, family, data(family, fixture::red_with_blue_top()));
        assert!(bounds(own, gid).is_none() && picture(own, gid, 40.0).is_none() && face_for("⭐", own).is_none(), "{family}");
        let doc = l8engine_keyframe::TextDoc { text: "⭐".into(), font: family.into(), ..Default::default() };
        let glyph = crate::layout_doc(&doc).glyphs.remove(0);
        assert!(glyph.face == own && glyph.emoji.is_empty() && !glyph.path.elements().is_empty(), "{family}");
    }
    for origin in ["user", "unknown"] {
        let other = fixture::install_from(origin, "Other Colors", data("Other Colors", fixture::red_with_blue_top()));
        assert!(picture(other, gid, 40.0).is_none(), "{origin}");
    }
}

#[test]
fn a_font_of_a_project_does_not_stand_in_for_the_font_of_the_same_name_in_the_system() {
    let family = "Twin Emoji Colors";
    let twin = |origin| fixture::install_from(origin, family, data(family, fixture::red_with_blue_top()));
    let of_project = twin(fonts::PROJECT);
    assert_eq!(face_for("⭐", of_project), None);
    let of_system = twin(fonts::SYSTEM);
    assert_ne!(of_project, of_system);
    assert_eq!((face_for("⭐", of_project), face_for("⭐", of_system)), (Some(of_system), Some(of_system)));
    assert_eq!((twin(fonts::PROJECT), twin(fonts::SYSTEM)), (of_project, of_system));
    assert!(picture(of_project, fixture::EMOJI_GLYPH.into(), 40.0).is_none());
}

#[test]
fn a_font_that_takes_the_place_of_a_removed_one_brings_its_own_origin() {
    let gid = fixture::EMOJI_GLYPH.into();
    let folder = std::env::temp_dir().join(format!("l8-replaced-fonts-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    for (first, second) in [(fonts::SYSTEM, fonts::PROJECT), (fonts::PROJECT, fonts::SYSTEM)] {
        let family = format!("Replaced Emoji Colors {first}");
        let file = folder.join(format!("{first}.ttf"));
        std::fs::write(&file, fixture::font(&family, &CHARS, fixture::red_with_blue_top())).unwrap();
        let face = fixture::install_from(first, &family, fonts::FaceData::File(file.clone()));
        let colored = |face| (bounds(face, gid).is_some(), picture(face, gid, 40.0).is_some(), face_for("⭐", face) == Some(face));
        assert_eq!(colored(face), if first == fonts::SYSTEM { (true, true, true) } else { (false, false, false) });
        std::fs::remove_file(&file).unwrap();
        assert_eq!(fixture::install_from(second, &family, data(&family, fixture::red_with_blue_top())), face);
        assert_eq!(colored(face), if second == fonts::SYSTEM { (true, true, true) } else { (false, false, false) });
    }
    std::fs::remove_dir_all(&folder).unwrap();
}

#[test]
fn a_picture_ends_with_its_deadline_and_is_drawn_again_later() {
    let gid = fixture::EMOJI_GLYPH.into();
    let face = install("Late Colors", fixture::red_with_blue_top());
    let late = Some(std::time::Instant::now());
    assert!(l8engine_raster::patience::limited(late, || picture(face, gid, 40.0)).is_none());
    assert!(picture(face, gid, 40.0).is_some());
}

#[test]
fn a_picture_that_cannot_be_drawn_is_left_out() {
    let transform = |values: [i32; 6]| [&[12][..], &near(31), &near(7), &values.map(i32::to_be_bytes).concat()].concat();
    let paints = [
        transform([-2208, 905, -343 << 16, 26_650 << 16, 0, -145 << 16]),
        transform([-676, 23_871, 22_915 << 16, 533 << 16, 405 << 16, 771]),
        filled_with(&[32, 0, 0, 8, 3, 0, 0, 19]),
        [&[10][..], &near(6), &[0, 3], &[2, 0, 0, 0x20, 0]].concat(),
        vec![2, 0, 1, 0, 0],
    ];
    let boxes = [None, None, Some([-1000, -1000, 3000, 3000]), Some([-483, -458, -168, 210])].map(fixture::outline);
    let family = "Impossible Colors";
    let face = fixture::install(family, fixture::font_of(family, &CHARS, &boxes, fixture::painted(&paints.concat())));
    let gid = fixture::EMOJI_GLYPH.into();
    assert!(bounds(face, gid).is_some());
    assert!([16.0, 40.0, 200.0].iter().any(|&em| picture(face, gid, em).is_none()));
}

#[test]
fn a_color_glyph_with_endless_layers_is_given_up_early() {
    let row = |count: u8, first: usize| [&[1, count][..], &long(first)].concat();
    let mut paints = vec![2, 0, 0, 0x40, 0];
    let mut layers = vec![0; 255];
    let mut add = |paint: Vec<u8>| {
        paints.extend(&paint);
        paints.len() - paint.len()
    };
    let mut heavy = vec![];
    for _ in 0..1_000 {
        let first = layers.len();
        layers.extend((0..39).map(|_| add(row(255, 0))));
        heavy.push(add(row(39, first)));
    }
    let mut root = heavy[0];
    for group in heavy.chunks(254) {
        let first = layers.len();
        layers.extend(group);
        layers.push(root);
        root = add(row(group.len() as u8 + 1, first));
    }
    let face = install("Endless Layers", fixture::layered(&paints, root, &layers));
    let start = std::time::Instant::now();
    assert!(bounds(face, fixture::EMOJI_GLYPH.into()).is_none());
    assert!(start.elapsed().as_millis() < 100, "{:?}", start.elapsed());
}

#[test]
fn a_font_with_too_many_bitmap_sizes_or_tables_has_no_bitmaps() {
    let strikes = |sizes: usize, tables: usize| {
        let size = [&long(8 + 48 * sizes)[..], &long(8 * tables), &long(tables), &long(0), &[0; 24], &[0, 0, 0, 3, 64, 64, 32, 1]].concat();
        let cblc = [&[0, 3, 0, 0][..], &long(sizes), &size.repeat(sizes), &vec![0; 8 * tables]].concat();
        let font = fixture::font("Many Strikes", &CHARS, vec![(*b"CBDT", vec![0, 3, 0, 0]), (*b"CBLC", cblc)]);
        fonts::bitmaps(&skrifa::FontRef::new(&font).unwrap()).count()
    };
    assert_eq!([strikes(3, 5), strikes(256, 5), strikes(257, 5), strikes(3, 40_000)], [3, 256, 0, 0]);
}

#[test]
fn every_color_glyph_of_this_system_is_drawn() {
    use skrifa::{MetadataProvider, raw::TableProvider};
    fonts::scan_system();
    for face in color_faces().into_iter().map(fonts::face).filter(|face| matches!(face.info.data, fonts::FaceData::File(_))) {
        let font = face.font().unwrap();
        let glyphs = (0..font.maxp().unwrap().num_glyphs().into()).map(skrifa::GlyphId::new);
        let mut colored = glyphs.filter(|&glyph| font.color_glyphs().get(glyph).is_some());
        assert_eq!(colored.find(|&glyph| cost::steps(&font, glyph).is_none()), None, "{}", face.info.family);
    }
}
