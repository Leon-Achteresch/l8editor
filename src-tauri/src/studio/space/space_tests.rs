use super::level::Bounds;
use super::things::{Gathered, Kind, Thing, gather};
use super::*;
use crate::studio::lab::Lab;
use l8engine_engine::time::Tick;

const SLACK: f64 = 2.0;
const RED: [f32; 3] = [1.0, 0.0, 0.0];
const GREEN: [f32; 3] = [0.0, 1.0, 0.0];
const BLUE: [f32; 3] = [0.0, 0.0, 1.0];
const YELLOW: [f32; 3] = [1.0, 1.0, 0.0];

fn layer(lab: &Lab, command: &str, params: Value) -> u64 {
    lab.call(command, params)["layer"].as_u64().unwrap()
}

fn set(lab: &Lab, layer: u64, path: &str, value: Value) {
    lab.call("prop.set", json!({"layer": layer, "path": format!("transform/{path}"), "value": value}));
}

fn switch(lab: &Lab, layer: u64, switch: &str, value: bool) {
    lab.call("layer.setSwitch", json!({"layers": [layer], "switch": switch, "value": value}));
}

fn comp_id(lab: &Lab) -> u64 {
    lab.call("comp.info", json!({}))["id"].as_u64().unwrap()
}

fn gathered(lab: &Lab, time: f64) -> Gathered {
    let id = ItemId(comp_id(lab));
    let scenery = lab.engine.with(|backend| Scenery::of(backend.session().unwrap())).unwrap().recv().unwrap();
    gather(&scenery, id, Tick::from_seconds_f64(time), &Arc::default()).unwrap()
}

fn painted(lab: &Lab, time: f64, color: [f32; 3]) -> Bounds {
    let id = comp_id(lab);
    let film = lab.engine.with(move |backend| Composition::capture_at(backend.session().unwrap(), Some(&json!(id)), 1_920)).unwrap().recv().unwrap().unwrap();
    let frame = film.frame(time, 1_920, &Arc::default()).unwrap();
    let near = |pixel: &[f32; 4]| (0..3).all(|channel| (pixel[channel] - color[channel]).abs() < 0.5);
    let places = frame.data.iter().enumerate().filter(|(_, pixel)| near(pixel)).map(|(index, _)| (index as u32 % frame.width, index as u32 / frame.width));
    places.fold([f64::INFINITY, f64::INFINITY, 0.0, 0.0], |all, (x, y)| [all[0].min(f64::from(x)), all[1].min(f64::from(y)), all[2].max(f64::from(x) + 1.0), all[3].max(f64::from(y) + 1.0)])
}

fn thing(gathered: &Gathered, layer: u64) -> &Thing {
    gathered.things.iter().find(|thing| thing.layer == Some(layer)).unwrap_or_else(|| panic!("Ebene {layer} fehlt: {:?}", gathered.things))
}

fn matches_pixels(lab: &Lab, time: f64, pairs: &[(u64, [f32; 3])]) -> Gathered {
    let found = gathered(lab, time);
    for (layer, color) in pairs {
        let (told, seen) = (thing(&found, *layer).bounds, painted(lab, time, *color));
        println!("Ebene {layer}: gemessen {told:.1?}, Pixel {seen:.1?}");
        assert!((0..4).all(|side| (told[side] - seen[side]).abs() <= SLACK), "Ebene {layer}: {told:?} statt {seen:?}");
    }
    found
}

#[test]
fn boxes_match_the_pixels_of_turned_scaled_and_parented_layers() {
    let lab = Lab::new();
    lab.comp("Film", 1280, 720, 2.0);
    let solid = layer(&lab, "layer.newSolid", json!({"color": "#ff0000", "width": 200, "height": 100}));
    set(&lab, solid, "position", json!([260, 200]));
    set(&lab, solid, "rotation", json!(30));
    set(&lab, solid, "scale", json!([150, 120]));
    let text = layer(&lab, "layer.newText", json!({"text": "Erste Zeile\nund die zweite", "size": 60, "position": [900, 180], "justify": "center", "fill": "#00ff00"}));
    let holder = layer(&lab, "layer.newNull", json!({}));
    set(&lab, holder, "position", json!([400, 520]));
    set(&lab, holder, "rotation", json!(-20));
    set(&lab, holder, "scale", json!([80, 80]));
    let shape = layer(&lab, "layer.newShape", json!({"kind": "rect", "size": [220, 120], "fill": "#0000ff", "position": [0, 0]}));
    lab.call("layer.setParent", json!({"layers": [shape], "parent": holder}));
    set(&lab, shape, "position", json!([160, 40]));
    let round = layer(&lab, "layer.newShape", json!({"kind": "ellipse", "size": [260, 120], "fill": "#ffff00", "position": [0, 0]}));
    set(&lab, round, "position", json!([1050, 520]));
    set(&lab, round, "rotation", json!(35));
    let found = matches_pixels(&lab, 0.5, &[(solid, RED), (text, GREEN), (shape, BLUE), (round, YELLOW)]);
    assert_eq!(thing(&found, text).text.as_deref(), Some("Erste Zeile und die zweite"));
    assert_eq!((thing(&found, solid).kind, thing(&found, text).kind, thing(&found, shape).kind), (Kind::Solid, Kind::Text, Kind::Shape));
    assert!(found.things.iter().all(|thing| thing.covered < 0.01 && thing.outside < 0.01), "{:?}", found.things);
    assert!(found.things.iter().all(|thing| thing.layer != Some(holder)));
}

#[test]
fn masks_and_transparent_scenes_shrink_the_box_to_what_is_seen() {
    let lab = Lab::new();
    let logo = lab.comp("Logo", 600, 600, 2.0);
    let dot = layer(&lab, "layer.newSolid", json!({"color": "#00ff00", "width": 120, "height": 90}));
    set(&lab, dot, "position", json!([200, 450]));
    lab.comp("Film", 1280, 720, 2.0);
    let masked = layer(&lab, "layer.newSolid", json!({"color": "#ff0000", "width": 500, "height": 400}));
    set(&lab, masked, "position", json!([340, 300]));
    lab.call("mask.new", json!({"layer": masked, "vertices": [[100, 80], [330, 80], [330, 260], [100, 260]], "closed": true}));
    let nested = layer(&lab, "layer.addItem", json!({"item": logo, "position": [950, 330], "time": 0}));
    set(&lab, nested, "scale", json!([70, 70]));
    let window = layer(&lab, "layer.newSolid", json!({"color": "#0000ff"}));
    lab.call("mask.new", json!({"layer": window, "vertices": [[600, 500], [800, 500], [800, 650], [600, 650]], "closed": true}));
    let found = matches_pixels(&lab, 0.5, &[(masked, RED), (nested, GREEN), (window, BLUE)]);
    assert!(!thing(&found, window).fills && thing(&found, masked).covered < 0.01);
    assert_eq!(thing(&found, nested).kind, Kind::Scene);
}

#[test]
fn a_scene_that_fills_the_frame_is_opened() {
    let lab = Lab::new();
    let scene = lab.comp("Szene", 1280, 720, 3.0);
    let ground = layer(&lab, "layer.newSolid", json!({"color": "#202020"}));
    let title = layer(&lab, "layer.newText", json!({"text": "Guten Morgen", "size": 90, "position": [500, 300], "justify": "center", "fill": "#ff0000"}));
    let film = lab.comp("Film", 1280, 720, 3.0);
    let shot = layer(&lab, "layer.addItem", json!({"comp": film, "item": scene, "time": 0}));
    set(&lab, shot, "scale", json!([110, 110]));
    let badge = layer(&lab, "layer.newShape", json!({"kind": "ellipse", "size": [160, 160], "fill": "#ffff00", "position": [1100, 560]}));
    let found = matches_pixels(&lab, 1.0, &[(title, RED), (badge, YELLOW)]);
    let order: Vec<Option<u64>> = found.things.iter().map(|thing| thing.layer).collect();
    assert_eq!(order, [Some(badge), Some(title), Some(ground)]);
    assert_eq!(thing(&found, title).comp, Some(ItemId(scene)));
    assert!(thing(&found, ground).fills && thing(&found, badge).comp.is_none());
    assert_eq!((found.shots.len(), found.shots[0].layer, found.shots[0].comp), (1, shot, ItemId(scene)));
}

#[test]
fn layers_in_space_are_ordered_by_depth_and_placed_by_the_camera() {
    let lab = Lab::new();
    lab.comp("Raum", 1280, 720, 2.0);
    let far = layer(&lab, "layer.newSolid", json!({"color": "#0000ff", "width": 700, "height": 400}));
    let near = layer(&lab, "layer.newSolid", json!({"color": "#ff0000", "width": 260, "height": 200}));
    let turned = layer(&lab, "layer.newSolid", json!({"color": "#00ff00", "width": 200, "height": 160}));
    for solid in [near, far, turned] {
        switch(&lab, solid, "threeD", true);
    }
    lab.call("layer.arrange", json!({"layers": [near], "to": "back"}));
    set(&lab, far, "position", json!([640, 360, 900]));
    set(&lab, near, "position", json!([420, 420, -300]));
    set(&lab, turned, "position", json!([1000, 250, 0]));
    set(&lab, turned, "rotationY", json!(40));
    let camera = layer(&lab, "layer.newCamera", json!({"type": "oneNode"}));
    set(&lab, camera, "position", json!([600, 340, -1500]));
    let found = matches_pixels(&lab, 0.5, &[(near, RED), (turned, GREEN)]);
    let order: Vec<Option<u64>> = found.things.iter().map(|thing| thing.layer).collect();
    assert_eq!(order, [Some(near), Some(turned), Some(far)]);
    let space = |layer: u64| thing(&found, layer).space.clone().unwrap();
    assert_eq!(space(near).position, [420.0, 420.0, -300.0]);
    assert!((space(near).distance - (180.0_f64.powi(2) + 80.0_f64.powi(2) + 1200.0_f64.powi(2)).sqrt()).abs() < 1.0, "{:?}", space(near));
    let yaw = |layer: u64| space(layer).facing.unwrap()[0];
    assert!((yaw(turned).abs() - 40.0).abs() < 0.5 && yaw(near).abs() < 0.5, "{:?}", space(turned));
    assert!(thing(&found, far).covered > 0.05 && thing(&found, near).covered < 0.01, "{:?}", thing(&found, far));
}

#[test]
fn hidden_covered_and_cut_layers_are_told_apart() {
    let lab = Lab::new();
    lab.comp("Film", 1000, 500, 2.0);
    let low = layer(&lab, "layer.newSolid", json!({"color": "#ff0000", "width": 200, "height": 100}));
    set(&lab, low, "position", json!([300, 200]));
    let half = layer(&lab, "layer.newSolid", json!({"color": "#0000ff", "width": 100, "height": 100}));
    set(&lab, half, "position", json!([250, 200]));
    let cut = layer(&lab, "layer.newSolid", json!({"color": "#00ff00", "width": 200, "height": 100}));
    set(&lab, cut, "position", json!([1000, 400]));
    let clear = layer(&lab, "layer.newSolid", json!({"color": "#ffffff"}));
    set(&lab, clear, "opacity", json!(0));
    let off = layer(&lab, "layer.newSolid", json!({"color": "#ffffff"}));
    switch(&lab, off, "video", false);
    let glass = layer(&lab, "layer.newSolid", json!({"color": "#ffff00", "width": 200, "height": 100}));
    set(&lab, glass, "position", json!([300, 200]));
    set(&lab, glass, "opacity", json!(20));
    let away = layer(&lab, "layer.newSolid", json!({"color": "#ffffff", "width": 50, "height": 50}));
    set(&lab, away, "position", json!([-200, 100]));
    let found = gathered(&lab, 0.5);
    let shown: Vec<Option<u64>> = found.things.iter().map(|thing| thing.layer).collect();
    assert_eq!(shown, [Some(glass), Some(cut), Some(half), Some(low)]);
    assert_eq!(found.invisible, [clear]);
    assert!((thing(&found, low).covered - 0.5).abs() < 0.03, "{}", thing(&found, low).covered);
    assert_eq!(thing(&found, low).covered_by, Some(thing(&found, half).key.clone()));
    assert!((thing(&found, cut).outside - 0.5).abs() < 0.01 && (thing(&found, glass).opacity - 0.2).abs() < 0.01);
}

#[test]
fn the_answer_has_a_table_and_a_picture_and_changes_nothing() {
    let mut lab = Lab::new();
    lab.comp("Werbung", 1080, 1920, 4.0);
    layer(&lab, "layer.newSolid", json!({"color": "#141414"}));
    let title = layer(&lab, "layer.newText", json!({"text": "Frisch gebrüht", "size": 110, "position": [540, 400], "justify": "center", "fill": "#ffffff"}));
    let plate = layer(&lab, "layer.newShape", json!({"kind": "rect", "size": [300, 300], "fill": "#d8452e", "position": [1000, 1500]}));
    lab.call("prop.addKey", json!({"layer": plate, "path": "transform/position", "value": [700, 1500], "time": 0}));
    lab.call("prop.addKey", json!({"layer": plate, "path": "transform/position", "value": [300, 1500], "time": 2}));
    lab.call("time.set", json!({"time": 1.0}));
    lab.turn.plan = true;
    let state = |lab: &Lab| lab.engine.with(|backend| { let session = backend.session().unwrap(); (session.time(), session.revision, session.state.selected_layers.clone()) }).unwrap().recv().unwrap();
    let before = state(&lab);
    let started = std::time::Instant::now();
    let one = lab.tool("space", json!({"times": [1.0]})).unwrap();
    println!("{} ms\n{}", started.elapsed().as_millis(), one.text);
    assert!(one.text.contains("„Werbung“") && one.text.contains("1080×1920 px, bei 1 s"), "{}", one.text);
    assert!(one.text.contains(&format!("Ebene {title} Text „Frisch gebrüht“")) && one.text.contains("füllt das Bild"));
    assert!(one.text.contains("Überlappt: nichts Störendes.") && one.text.contains("Frei: F1 x") && one.text.contains("helle Schrift"));
    let several = lab.tool("space", json!({"times": [0, 1, 2]})).unwrap();
    println!("{}", several.text);
    assert!(several.text.contains("wandert nach links, 200 px/s"), "{}", several.text);
    for output in [&one, &several] {
        let picture = image::load_from_memory(&base64::decode(output.image.as_ref().unwrap()).unwrap()).unwrap();
        assert!(picture.width() <= 1_280 && picture.height() <= 1_280 && picture.width().max(picture.height()) > 1_000, "{}×{}", picture.width(), picture.height());
    }
    assert_eq!(state(&lab), before);
    assert_eq!(lab.undo_steps(), 0);
}

#[test]
fn overlaps_and_cut_texts_are_named() {
    let lab = Lab::new();
    lab.comp("Film", 1280, 720, 2.0);
    let title = layer(&lab, "layer.newText", json!({"text": "Verdeckter Titel", "size": 90, "position": [500, 300], "justify": "center", "fill": "#ffffff"}));
    let plate = layer(&lab, "layer.newShape", json!({"kind": "rect", "size": [300, 300], "fill": "#d8452e", "position": [400, 280]}));
    let wide = layer(&lab, "layer.newText", json!({"text": "Rechts abgeschnitten", "size": 80, "position": [1100, 600], "justify": "center", "fill": "#ffffff"}));
    let told = lab.tool("space", json!({})).unwrap().text;
    println!("{told}");
    let number = |layer: u64| told.lines().find(|line| line.contains(&format!(" Ebene {layer} "))).unwrap().split(' ').next().unwrap().to_string();
    let fact = |start: &str| told.lines().find(|line| line.starts_with(start)).unwrap().to_string();
    assert!(fact("Überlappt").contains(&format!("Schrift {} ist zu", number(title))) && fact("Überlappt").contains(&format!("von {} verdeckt", number(plate))), "{told}");
    assert!(fact("Angeschnitten").contains(&format!("{} rechts", number(wide))), "{told}");
}

#[test]
fn media_and_impossible_requests_are_answered() {
    let lab = Lab::new();
    let clip = lab.video("Clip", 640, 360, 2.0);
    let told = lab.tool("space", json!({"item": clip, "times": [0.2, 1.0]})).unwrap();
    println!("{}", told.text);
    assert!(told.text.contains("„Clip.mp4“, 640×360 px") && told.text.contains("Hauptmotiv") && told.text.contains("Frei: F1"), "{}", told.text);
    let error = |input: Value| lab.tool("space", input).unwrap_err();
    assert!(error(json!({"item": clip, "times": [9]})).contains("Die Länge ist 2 s"));
    assert!(error(json!({"item": 999})).contains("999"));
    assert!(error(json!({"track": true})).contains("item"));
    assert!(error(json!({"item": clip, "track": true, "times": [0.0, 0.1]})).contains("Zu kurz"));
}

#[test]
#[ignore = "braucht L8_SPACE_CLIP als Video und L8_SPACE_OUT als Ordner"]
fn shows_a_real_video() {
    let folder = PathBuf::from(std::env::var("L8_SPACE_OUT").unwrap());
    let lab = Lab::new();
    for path in std::env::var("L8_SPACE_CLIP").unwrap().split(';') {
        let name = PathBuf::from(path).file_stem().unwrap().to_string_lossy().into_owned();
        let item = lab.call("file.import", json!({"paths": [path]}))["items"][0].clone();
        let times: Value = serde_json::from_str(&std::env::var("L8_SPACE_TIMES").unwrap_or_else(|_| "[]".into())).unwrap();
        for track in [false, true] {
            if track && std::env::var("L8_SPACE_TRACK").is_err() {
                continue;
            }
            let started = std::time::Instant::now();
            let told = lab.tool("space", json!({"item": item, "times": times, "track": track}));
            println!("== {name}, track {track}, {} ms", started.elapsed().as_millis());
            match told {
                Ok(told) => {
                    println!("{}", told.text);
                    std::fs::write(folder.join(format!("{name}{}.png", if track { "-kamera" } else { "" })), base64::decode(&told.image.unwrap()).unwrap()).unwrap();
                }
                Err(error) => println!("FEHLER {error}"),
            }
        }
    }
}

fn save(output: &ToolOutput, name: &str) {
    let folder = PathBuf::from(std::env::var("L8_SPACE_OUT").unwrap());
    std::fs::write(folder.join(name), base64::decode(output.image.as_ref().unwrap()).unwrap()).unwrap();
    println!("== {name}\n{}", output.text);
}

#[test]
#[ignore = "braucht L8_SPACE_CLIP als Video und L8_SPACE_OUT als Ordner"]
fn shows_sample_compositions() {
    let lab = Lab::new();
    let item = lab.call("file.import", json!({"paths": [std::env::var("L8_SPACE_CLIP").unwrap()]}))["items"][0].clone();
    let scene = lab.comp("Szene Maschine", 1080, 1920, 4.0);
    let clip = layer(&lab, "layer.addItem", json!({"item": item, "time": 0}));
    set(&lab, clip, "scale", json!([178, 178]));
    layer(&lab, "layer.newText", json!({"text": "Frisch gebrüht\njeden Morgen", "size": 120, "position": [540, 330], "justify": "center", "fill": "#ffffff"}));
    let film = lab.comp("Kaffee-Werbung", 1080, 1920, 4.0);
    layer(&lab, "layer.addItem", json!({"comp": film, "item": scene, "time": 0}));
    let badge = layer(&lab, "layer.newShape", json!({"kind": "ellipse", "size": [360, 360], "fill": "#d8452e", "position": [980, 1420]}));
    set(&lab, badge, "rotation", json!(-12));
    layer(&lab, "layer.newText", json!({"text": "nur 3,90 €", "size": 70, "position": [930, 1440], "justify": "center", "fill": "#fff3e2"}));
    let plate = layer(&lab, "layer.newSolid", json!({"color": "#141414", "width": 620, "height": 130}));
    lab.call("prop.addKey", json!({"layer": plate, "path": "transform/position", "value": [-200, 1700], "time": 0}));
    lab.call("prop.addKey", json!({"layer": plate, "path": "transform/position", "value": [400, 1700], "time": 2}));
    save(&lab.tool("space", json!({"times": [2.5]})).unwrap(), "komposition.png");
    save(&lab.tool("space", json!({"times": [0.5, 1, 1.5, 2.5]})).unwrap(), "komposition-zeiten.png");
    lab.comp("Karten im Raum", 1920, 1080, 4.0);
    layer(&lab, "layer.newSolid", json!({"color": "#1b1f2a"}));
    for (color, position, turn) in [("#3b82f6", [560, 560, 700], 25), ("#22c55e", [1330, 520, 300], -30), ("#f59e0b", [900, 640, -350], 8)] {
        let card = layer(&lab, "layer.newSolid", json!({"color": color, "width": 560, "height": 360}));
        switch(&lab, card, "threeD", true);
        set(&lab, card, "position", json!(position));
        set(&lab, card, "rotationY", json!(turn));
    }
    let title = layer(&lab, "layer.newText", json!({"text": "Drei Ebenen Tiefe", "size": 110, "position": [960, 250], "justify": "center", "fill": "#ffffff"}));
    switch(&lab, title, "threeD", true);
    let camera = layer(&lab, "layer.newCamera", json!({"type": "oneNode"}));
    lab.call("prop.addKey", json!({"layer": camera, "path": "transform/position", "value": [700, 420, -2300], "time": 0}));
    lab.call("prop.addKey", json!({"layer": camera, "path": "transform/position", "value": [1200, 480, -2000], "time": 3}));
    save(&lab.tool("space", json!({"times": [1.5]})).unwrap(), "raum-3d.png");
}

#[test]
fn a_full_composition_stays_a_short_table() {
    let lab = Lab::new();
    lab.comp("Voll", 1920, 1080, 2.0);
    for index in 0..30_u32 {
        let place = json!([160 + index % 6 * 320, 140 + index / 6 * 190]);
        if index % 3 == 0 {
            layer(&lab, "layer.newText", json!({"text": format!("Zeile {index}"), "size": 60, "position": place, "justify": "center", "fill": "#ffffff"}));
        } else {
            layer(&lab, "layer.newShape", json!({"kind": "rect", "size": [200, 110], "fill": "#3b82f6", "position": place}));
        }
    }
    lab.tool("space", json!({"times": [0.5]})).unwrap();
    let started = std::time::Instant::now();
    let told = lab.tool("space", json!({"times": [1]})).unwrap().text;
    println!("30 Ebenen in {} ms, {} Zeilen", started.elapsed().as_millis(), told.lines().count());
    assert!(told.lines().count() <= 40 && told.contains("Zeile 27"), "{told}");
}

#[test]
fn a_code_scene_lists_its_objects_through_the_layer() {
    let lab = Lab::new();
    lab.video("Quelle", 640, 360, 2.0);
    let folder = lab.videos.path().join("Szenen/Intro");
    std::fs::create_dir_all(&folder).unwrap();
    let film = folder.join("abc.mp4");
    std::fs::copy(lab.videos.path().join("Quelle.mp4"), &film).unwrap();
    let object = |name: &str, place: [f64; 4], distance: f64, visible: f64| json!({"name": name, "kind": "text", "box": place, "world": [0.5, 1.0, -2.0], "size": [1, 1, 1], "distance": distance, "visible": visible, "text": name});
    let objects = json!([object("Hinten", [320.0, 180.0, 200.0, 100.0], 12.0, 0.5), object("Vorn", [64.0, 36.0, 128.0, 72.0], 6.0, 1.0), object("Weg", [0.0, 0.0, 10.0, 10.0], 3.0, 0.0)]);
    let scene = json!({"name": "Intro", "code": "", "duration": 2, "comp": null, "width": null, "height": null, "transparent": false, "media": {}, "fonts": [], "camera": null});
    std::fs::write(folder.join("abc.json"), json!({"scene": scene, "width": 640, "height": 360, "fps": 30, "seconds": 2, "layout": [{"time": 0, "objects": []}, {"time": 1, "objects": objects}]}).to_string()).unwrap();
    let item = lab.call("file.import", json!({"paths": [film]}))["items"][0].clone();
    lab.comp("Film", 1280, 720, 4.0);
    let shot = layer(&lab, "layer.addItem", json!({"item": item, "time": 1}));
    set(&lab, shot, "position", json!([640, 360]));
    set(&lab, shot, "scale", json!([100, 100]));
    let plate = layer(&lab, "layer.newSolid", json!({"color": "#0000ff", "width": 128, "height": 36}));
    set(&lab, plate, "position", json!([448, 234]));
    let found = gathered(&lab, 2.0);
    let objects: Vec<&Thing> = found.things.iter().filter(|thing| thing.kind == Kind::CodeObject).collect();
    assert_eq!(objects.iter().map(|object| object.name.as_str()).collect::<Vec<_>>(), ["Vorn", "Hinten"]);
    assert_eq!(objects[0].bounds.map(f64::round), [384.0, 216.0, 512.0, 288.0]);
    assert!((objects[0].covered - 0.5).abs() < 0.05 && objects[0].covered_by == Some(thing(&found, plate).key.clone()), "{:?}", objects[0]);
    assert!((objects[1].covered - 0.5).abs() < 0.05 && objects[1].covered_by.is_none(), "{:?}", objects[1]);
    let whole = found.things.iter().find(|thing| thing.kind == Kind::CodeScene).unwrap();
    assert_eq!(whole.layer, Some(shot));
    let told = lab.tool("space", json!({"times": [2]})).unwrap().text;
    println!("{told}");
    assert!(told.contains("Objekt mit Text „Vorn“") && told.contains("im Raum 0.5, 1, -2, Abstand 6"), "{told}");
}
