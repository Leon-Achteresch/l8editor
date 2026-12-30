use super::*;
use crate::studio::lab::Lab;

fn layers(lab: &Lab) -> Vec<Value> {
    lab.call("comp.info", json!({}))["layers"].as_array().unwrap().clone()
}

fn spans(lab: &Lab) -> Vec<(f64, f64)> {
    let mut spans: Vec<(f64, f64)> = layers(lab).iter().map(|layer| (layer["in"].as_f64().unwrap(), layer["out"].as_f64().unwrap())).collect();
    spans.sort_by(|a, b| a.0.total_cmp(&b.0));
    spans
}

#[test]
fn clips_follow_each_other_without_gaps_on_one_track() {
    let lab = Lab::new();
    let (first, second) = (lab.video("Eins", 320, 180, 2.0), lab.video("Zwei", 180, 320, 2.0));
    let made = lab
        .tool("rough_cut", json!({"name": "Schnitt", "format": "9:16", "clips": [{"item": first, "from": 0.5, "to": 1.0}, {"item": second, "from": 0.11, "to": 1.37}, {"item": "Eins.mp4", "from": 1.2}]}))
        .unwrap();
    assert!(made.text.starts_with("Komposition") && made.text.contains("1080×1920, 30 B/s, 3 Clips"), "{}", made.text);
    let spans = spans(&lab);
    assert_eq!(spans.len(), 3);
    assert_eq!(spans[0].0, 0.0);
    assert!(spans.windows(2).all(|pair| (pair[0].1 - pair[1].0).abs() < 1e-6), "{spans:?}");
    let info = lab.call("comp.info", json!({}));
    assert_eq!((info["width"].as_u64(), info["height"].as_u64()), (Some(1080), Some(1920)));
    assert!((info["duration"].as_f64().unwrap() - spans[2].1).abs() < 0.001);
    assert_eq!(info["timelineTracks"].as_array().unwrap().len(), 1);
    let start = layers(&lab).iter().find(|layer| layer["in"] == 0.0).unwrap()["start"].as_f64().unwrap();
    assert!((start + 0.5).abs() < 0.02, "{start}");
    assert_eq!(lab.undo_steps(), 1);
}

#[test]
fn pictures_fill_fit_or_get_a_blurred_ground() {
    let lab = Lab::new();
    let item = lab.video("Breit", 320, 180, 1.0);
    let cut = |fit: &str| lab.tool("rough_cut", json!({"format": "9:16", "fit": fit, "clips": [{"item": item}]})).unwrap();
    cut("fill");
    assert!(lab.pixel(0.2, 540, 60)[1] > 200, "white picture reaches the top");
    cut("fit");
    assert!(lab.pixel(0.2, 540, 60)[1] < 20 && lab.pixel(0.2, 540, 960)[1] > 200);
    cut("blur");
    assert_eq!(layers(&lab).len(), 2);
    assert!(lab.pixel(0.2, 540, 60)[1] > 150);
    assert_eq!(lab.call("comp.info", json!({}))["timelineTracks"].as_array().unwrap().len(), 2);
}

#[test]
fn an_existing_composition_keeps_its_titles_and_gets_a_new_cut() {
    let lab = Lab::new();
    let item = lab.video("Clip", 320, 180, 2.0);
    lab.tool("rough_cut", json!({"clips": [{"item": item, "to": 1}]})).unwrap();
    let title = lab.call("layer.newText", json!({"text": "Titel", "size": 40}))["layer"].clone();
    lab.tool("rough_cut", json!({"comp": "Video", "clips": [{"item": item, "from": 1, "to": 1.5}]})).unwrap_or_else(|error| panic!("{error}"));
    assert_eq!(layers(&lab).len(), 3);
    assert_eq!(layers(&lab)[0]["id"], title, "the title stays in front");
    let info = lab.call("comp.info", json!({}));
    assert_eq!(info["duration"], 1.5);
    assert_eq!(info["timelineTracks"].as_array().unwrap().len(), 2);
    lab.tool("rough_cut", json!({"comp": "Video", "replace": true, "clips": [{"item": item, "to": 0.5}, {"item": item, "from": 1.5}]})).unwrap();
    let kept = layers(&lab);
    assert_eq!(kept.len(), 3);
    assert_eq!(kept[0]["id"], title);
    assert_eq!(lab.call("comp.info", json!({}))["duration"], 1.0);
}

fn order(lab: &Lab) -> Vec<String> {
    layers(lab).iter().map(|layer| layer["name"].as_str().unwrap().to_string()).collect()
}

fn logo(lab: &Lab) -> Value {
    let picture = lab.videos.path().join("Logo.png");
    image::RgbaImage::from_pixel(40, 40, image::Rgba([10, 200, 30, 255])).save(&picture).unwrap();
    lab.call("file.import", json!({"paths": [picture]}))["items"][0].clone()
}

#[test]
fn a_cut_goes_between_the_titles_and_the_ground_and_spares_the_logo() {
    let lab = Lab::new();
    let (item, logo) = (lab.video("Clip", 320, 180, 2.0), logo(&lab));
    lab.comp("Film", 320, 180, 4.0);
    lab.call("layer.newSolid", json!({"color": "#0000ff", "name": "Grund"}));
    lab.call("layer.addItem", json!({"item": logo, "time": 0}));
    lab.call("layer.newText", json!({"text": "Titel", "name": "Titel"}));
    let before = order(&lab);
    assert_eq!(before.len(), 3);
    let cut = |input: Value| lab.tool("rough_cut", input).unwrap_or_else(|error| panic!("{error}"));
    cut(json!({"comp": "Film", "clips": [{"item": item, "to": 1}]}));
    let placed = order(&lab);
    assert_eq!((&placed[..2], &placed[3]), (&before[..2], &before[2]), "{placed:?}");
    assert_eq!(spans(&lab).iter().filter(|span| **span == (0.0, 1.0)).count(), 1, "the logo does not count as a clip");
    cut(json!({"comp": "Film", "replace": true, "clips": [{"item": item, "from": 1, "to": 1.5}, {"item": item, "to": 1}]}));
    let replaced = order(&lab);
    assert_eq!((replaced.len(), &replaced[..2], &replaced[4]), (5, &before[..2], &before[2]), "{replaced:?}");
    let error = {
        lab.comp("Von Hand", 320, 180, 2.0);
        lab.call("layer.addItem", json!({"item": item, "time": 0}));
        lab.tool("rough_cut", json!({"replace": true, "comp": "Von Hand", "clips": [{"item": item}]})).unwrap_err()
    };
    assert!(error.contains("edit.clear") && layers(&lab).len() == 1, "{error}");
}

#[test]
fn a_new_cut_starts_where_the_old_one_did_and_spares_intro_and_outro() {
    let lab = Lab::new();
    let item = lab.video("Clip", 320, 180, 2.0);
    lab.comp("Film", 320, 180, 5.0);
    let part = |name: &str, from: f64, to: f64| {
        let layer = lab.call("layer.newSolid", json!({"color": "#0000ff", "name": name}))["layer"].clone();
        lab.call("layer.timing", json!({"layers": [layer], "in": from, "out": to}));
    };
    part("Intro", 0.0, 1.0);
    part("Outro", 4.0, 5.0);
    lab.tool("rough_cut", json!({"comp": "Film", "at": 1, "clips": [{"item": item}, {"item": item, "to": 1}]})).unwrap();
    let made = lab.tool("rough_cut", json!({"comp": "Film", "replace": true, "clips": [{"item": item, "to": 1.5}]})).unwrap();
    assert_eq!(spans(&lab), [(0.0, 1.0), (1.0, 2.5), (4.0, 5.0)]);
    assert_eq!(lab.call("comp.info", json!({}))["duration"], 5.0);
    assert!(made.text.contains("reichen bis 5 s"), "{}", made.text);
}

#[test]
fn a_cut_of_compositions_can_be_replaced_and_continued() {
    let lab = Lab::new();
    let scenes: Vec<u64> = (0..2)
        .map(|index| {
            let scene = lab.comp(&format!("Szene {index}"), 320, 180, 2.0);
            lab.call("layer.newSolid", json!({"color": "#ff0000"}));
            scene
        })
        .collect();
    lab.tool("rough_cut", json!({"clips": [{"item": scenes[0]}, {"item": scenes[1]}]})).unwrap();
    lab.tool("rough_cut", json!({"comp": "Video", "replace": true, "clips": [{"item": scenes[1], "to": 1}]})).unwrap_or_else(|error| panic!("{error}"));
    assert_eq!(spans(&lab), [(0.0, 1.0)]);
    lab.tool("rough_cut", json!({"comp": "Video", "clips": [{"item": scenes[0], "to": 1}]})).unwrap_or_else(|error| panic!("{error}"));
    assert_eq!(spans(&lab), [(0.0, 1.0), (1.0, 2.0)]);
}

#[test]
fn stills_zoom_volume_and_mute_are_possible() {
    let lab = Lab::new();
    let picture = lab.videos.path().join("Bild.png");
    image::RgbaImage::from_pixel(200, 100, image::Rgba([10, 200, 30, 255])).save(&picture).unwrap();
    let still = lab.call("file.import", json!({"paths": [picture]}))["items"][0].clone();
    lab.tool("rough_cut", json!({"format": "1:1", "sound": "mute", "clips": [{"item": still, "to": 2, "zoom": 1.2, "volume": -6}, {"item": still}]})).unwrap();
    assert_eq!(spans(&lab), [(0.0, 2.0), (2.0, 5.0)]);
    assert!(lab.pixel(1.0, 20, 20)[1] > 150);
}

#[test]
fn a_wrong_list_changes_nothing_and_names_the_clip() {
    let lab = Lab::new();
    let item = lab.video("Clip", 320, 180, 1.0);
    let error = |input: Value| lab.tool("rough_cut", input).unwrap_err();
    assert!(error(json!({"clips": []})).contains("clips"));
    assert!(error(json!({"clips": [{"item": item}, {"item": 999}]})).starts_with("clips[1]"));
    let late = error(json!({"clips": [{"item": item, "from": 5, "to": 6}]}));
    assert!(late.contains("clips[0]") && late.contains("1 s lang"), "{late}");
    assert!(error(json!({"clips": [{"item": item}], "format": "3:2"})).contains("9:16"));
    assert!(error(json!({"clips": [{"item": item}], "fit": "stretch"})).contains("blur"));
    assert!(error(json!({"clips": [{"item": item}], "comp": "Fehlt"})).contains("Fehlt"));
    let project = lab.engine.tool("get_project".into(), json!({})).unwrap();
    let l8engine_automation::tools::Reply::Json(project) = project else { panic!() };
    assert_eq!(project["items"].as_array().unwrap().iter().filter(|item| item["type"] == "Composition").count(), 0);
}

#[test]
fn two_hundred_cuts_stay_exact() {
    let lab = Lab::new();
    let item = lab.video("Clip", 320, 180, 2.0);
    let clips: Vec<Value> = (0..200).map(|index| json!({"item": item, "from": f64::from(index % 10) * 0.1, "to": f64::from(index % 10) * 0.1 + 0.317})).collect();
    lab.tool("rough_cut", json!({"clips": clips})).unwrap();
    let spans = spans(&lab);
    assert_eq!(spans.len(), 200);
    assert!(spans.windows(2).all(|pair| (pair[0].1 - pair[1].0).abs() < 1e-6));
    assert_eq!(lab.undo_steps(), 1);
}
