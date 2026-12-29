use super::*;
use crate::studio::lab::Lab;

fn size(output: &ToolOutput) -> (u32, u32) {
    let png = base64::decode(output.image.as_ref().unwrap()).unwrap();
    let picture = image::load_from_memory(&png).unwrap();
    (picture.width(), picture.height())
}

#[test]
fn a_sheet_shows_the_whole_composition_with_its_times() {
    let lab = Lab::new();
    lab.comp("Film", 1080, 1920, 4.0);
    lab.call("layer.newText", json!({"text": "Hallo"}));
    let seen = lab.tool("look", json!({"count": 5})).unwrap();
    assert!(seen.text.contains("1080×1920") && seen.text.contains("0 | 0.99 | 1.98\n2.98 | 3.97"), "{}", seen.text);
    let (width, height) = size(&seen);
    assert!(width <= 1_300 && height <= 1_300 && width > 900, "{width}x{height}");
    let one = lab.tool("look", json!({"times": [1.5], "comp": "Film"})).unwrap();
    assert!(size(&one).1 > 1_000);
    assert_eq!(lab.undo_steps(), 0);
}

#[test]
fn media_and_cuts_can_be_seen() {
    let lab = Lab::new();
    let item = lab.video("Clip", 320, 180, 2.0);
    let seen = lab.tool("look", json!({"item": item, "count": 4, "from": 0.5, "to": 1.5})).unwrap();
    assert!(seen.text.contains("0.5 | 0.83") && seen.text.contains("320×180"), "{}", seen.text);
    lab.tool("rough_cut", json!({"clips": [{"item": item, "to": 1}, {"item": item, "from": 1}]})).unwrap();
    let cuts = lab.tool("look", json!({"around_cuts": true})).unwrap();
    assert!(cuts.text.contains("0.88\n1.12") && cuts.text.contains("320×180"), "{}", cuts.text);
    assert_eq!(lab.tool("look", json!({"item": item, "around_cuts": true})).unwrap_err(), ONLY_COMPS);
}

#[test]
fn impossible_requests_say_what_to_change() {
    let lab = Lab::new();
    assert!(lab.tool("look", json!({})).is_err());
    lab.comp("Film", 640, 360, 2.0);
    let error = |input: Value| lab.tool("look", input).unwrap_err();
    assert!(error(json!({"times": [7]})).contains("Die Länge ist 2 s"));
    assert!(error(json!({"from": 1.5, "to": 1})).contains("to muss"));
    assert!(error(json!({"around_cuts": true})).contains("keine Schnitte"));
    assert!(error(json!({"item": 999})).contains("999"));
    assert!(error(json!({"comp": "Gibt es nicht"})).contains("gibt es nicht"));
    let item = lab.video("Weg", 320, 180, 1.0);
    std::fs::remove_file(lab.videos.path().join("Weg.mp4")).unwrap();
    assert_eq!(error(json!({"item": item})), MISSING);
}

#[test]
fn cells_fill_the_sheet_for_every_shape() {
    for size in [(1920, 1080), (1080, 1920), (1080, 1080), (4000, 200)] {
        for count in [1, 2, 5, 9, 16] {
            let side = f64::from(cell_side(count, size));
            let columns = columns(count, size) as f64;
            let width = columns * side * f64::from(size.0) / f64::from(size.0.max(size.1));
            assert!(width <= SHEET_SIDE + 1.0, "{size:?} {count}: {width}");
        }
    }
}
