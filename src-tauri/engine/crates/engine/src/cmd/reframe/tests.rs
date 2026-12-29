use l8engine_project::ItemId;
use l8engine_time::Tick;
use serde_json::{Value, json};

use crate::Session;

fn session() -> Session {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"name": "Film", "width": 1920, "height": 1080, "duration": 10, "frameRate": 30})).unwrap();
    s
}

fn solid(s: &mut Session, name: &str, size: [u32; 2], position: [f64; 2]) -> u64 {
    let id =
        s.execute_checked("layer.newSolid", json!({"name": name, "width": size[0], "height": size[1], "color": "#ff0000"})).unwrap()["layer"].as_u64().unwrap();
    s.execute_checked("prop.set", json!({"layer": id, "path": "transform/position", "value": position})).unwrap();
    id
}

fn bounds(s: &Session, name: &str, seconds: f64) -> [f64; 4] {
    let cid = s.active_comp_id().unwrap();
    let comp = s.project.comp(cid).unwrap();
    let layer = comp.layers.iter().find(|layer| layer.name == name).unwrap_or_else(|| panic!("no {name}"));
    super::layer_bounds(s, cid, comp, layer, Tick::from_seconds_f64(seconds)).unwrap()
}

fn size(s: &Session, id: &Value) -> (u32, u32) {
    let comp = s.project.comp(ItemId(id.as_u64().unwrap())).unwrap();
    (comp.width, comp.height)
}

#[test]
fn pictures_fill_every_format_and_small_things_stay_inside() {
    let mut s = session();
    solid(&mut s, "Bild", [1920, 1080], [960.0, 540.0]);
    solid(&mut s, "Logo", [300, 100], [1700.0, 100.0]);
    solid(&mut s, "Balken", [1200, 150], [960.0, 900.0]);
    let before = s.project.clone();
    let result = s.execute_checked("comp.reframe", json!({"formats": ["9:16", "1:1", "4:5"]})).unwrap();
    let comps = result["comps"].as_array().unwrap().clone();
    assert_eq!(comps.iter().map(|id| size(&s, id)).collect::<Vec<_>>(), vec![(1080, 1920), (1080, 1080), (1080, 1350)]);
    for id in &comps {
        s.execute_checked("comp.open", json!({"comp": id})).unwrap();
        let (width, height) = size(&s, id);
        let (width, height) = (f64::from(width), f64::from(height));
        let picture = bounds(&s, "Bild", 5.0);
        assert!(picture[0] <= 0.01 && picture[1] <= 0.01 && picture[2] >= width - 0.01 && picture[3] >= height - 0.01, "{picture:?}");
        for name in ["Logo", "Balken"] {
            let b = bounds(&s, name, 5.0);
            assert!(b[0] >= 0.0 && b[1] >= 0.0 && b[2] <= width && b[3] <= height, "{name} {b:?} in {width}x{height}");
        }
        assert!(bounds(&s, "Logo", 5.0)[0] > width / 2.0);
    }
    assert!(s.undo());
    assert!(s.project.same_content(&before));
}

#[test]
fn things_that_belong_together_keep_their_arrangement() {
    let mut s = session();
    solid(&mut s, "Kasten", [600, 120], [500.0, 850.0]);
    solid(&mut s, "Strich", [600, 10], [500.0, 915.0]);
    s.execute_checked("comp.reframe", json!({"formats": ["9:16"]})).unwrap();
    let (box_bounds, line) = (bounds(&s, "Kasten", 5.0), bounds(&s, "Strich", 5.0));
    assert!((line[1] - box_bounds[3]).abs() < 0.5, "{box_bounds:?} {line:?}");
    assert!((line[0] - box_bounds[0]).abs() < 0.5);
}

#[test]
fn animated_positions_move_as_a_whole() {
    let mut s = session();
    let id = solid(&mut s, "Ball", [200, 200], [0.0, 540.0]);
    s.execute_checked("prop.addKey", json!({"layer": id, "path": "transform/position", "time": 0, "value": [400, 540]})).unwrap();
    s.execute_checked("prop.addKey", json!({"layer": id, "path": "transform/position", "time": 10, "value": [1500, 540]})).unwrap();
    s.execute_checked("comp.reframe", json!({"formats": ["9:16"]})).unwrap();
    let (start, end) = (bounds(&s, "Ball", 0.0), bounds(&s, "Ball", 10.0));
    let width = start[2] - start[0];
    assert!(((end[0] - start[0]) / width - 5.5).abs() < 0.05, "{start:?} {end:?}");
    assert!(bounds(&s, "Ball", 5.0)[0] > 0.0);
}

#[test]
fn a_blurred_copy_fills_the_rest_of_the_frame_without_doubling_the_sound() {
    let mut s = session();
    solid(&mut s, "Inhalt", [1920, 1080], [960.0, 540.0]);
    s.execute_checked("layer.precompose", json!({"name": "Szene"})).unwrap();
    s.execute_checked("comp.reframe", json!({"formats": ["9:16"], "fill": "blur"})).unwrap();
    let comp = s.active_comp().unwrap();
    assert_eq!(comp.layers.len(), 2);
    let copy = comp.layers.get(1).unwrap();
    assert!(!copy.switches.audio && copy.effects().unwrap().groups().count() == 1);
    let front = bounds(&s, "Szene", 5.0);
    assert!((front[2] - front[0] - 1080.0).abs() < 0.5 && (front[1] + front[3] - 1920.0).abs() < 0.5, "{front:?}");
    let back = bounds(&s, "Szene (Hintergrund)", 5.0);
    assert!(back[1] <= 0.01 && back[3] >= 1919.9, "{back:?}");
}

#[test]
fn the_focus_chooses_which_part_of_the_picture_stays() {
    for (focus, expected) in [(0.0, 0.0), (1.0, 1080.0)] {
        let mut s = session();
        solid(&mut s, "Bild", [1920, 1080], [960.0, 540.0]);
        s.execute_checked("comp.reframe", json!({"formats": ["9:16"], "focus": focus})).unwrap();
        let picture = bounds(&s, "Bild", 5.0);
        assert!((if focus == 0.0 { picture[0] } else { picture[2] } - expected).abs() < 0.5, "{focus}: {picture:?}");
    }
}

#[test]
fn three_dimensional_scenes_are_nested_whole() {
    let mut s = session();
    let id = solid(&mut s, "Karte", [400, 300], [960.0, 540.0]);
    s.execute_checked("layer.setSwitch", json!({"layers": [id], "switch": "threeD", "value": true})).unwrap();
    let result = s.execute_checked("comp.reframe", json!({"formats": ["9:16"]})).unwrap();
    assert_eq!(result["nested"], true);
    let comp = s.active_comp().unwrap();
    assert_eq!((comp.width, comp.height, comp.layers.len()), (1080, 1920, 1));
    let whole = bounds(&s, "Film", 5.0);
    assert!(whole[1] <= 0.01 && whole[3] >= 1919.9, "{whole:?}");
}

#[test]
fn copies_keep_tracks_and_groups_and_bad_requests_change_nothing() {
    let mut s = session();
    let a = solid(&mut s, "A", [100, 100], [300.0, 300.0]);
    let b = solid(&mut s, "B", [100, 100], [900.0, 300.0]);
    s.execute_checked(
        "comp.setTimelineTracks",
        json!({"tracks": [{"id": "v", "name": "V", "kind": "video", "layers": [a]}, {"id": "w", "name": "W", "kind": "video", "layers": [b]}]}),
    )
    .unwrap();
    s.execute_checked("clip.group", json!({"layers": [a, b]})).unwrap();
    let before = s.project.clone();
    for params in [
        json!({}),
        json!({"formats": []}),
        json!({"formats": ["16:9"]}),
        json!({"formats": ["9:0"]}),
        json!({"formats": ["1:1"], "fill": "stretch"}),
        json!({"formats": ["1:1"], "focus": 3}),
    ] {
        assert!(s.execute_checked("comp.reframe", params).is_err());
        assert!(s.project.same_content(&before));
    }
    s.execute_checked("comp.reframe", json!({"formats": ["1:1"]})).unwrap();
    let comp = s.active_comp().unwrap();
    let ids: Vec<_> = comp.layers.iter().map(|layer| layer.id).collect();
    assert!(comp.timeline_tracks.iter().flat_map(|track| &track.layers).chain(comp.clip_groups.iter().flatten()).all(|id| ids.contains(id)));
    assert_eq!((comp.timeline_tracks[0].layers.len(), comp.clip_groups[0].len()), (1, 2));
}

#[test]
fn formats_name_the_new_composition_and_backgrounds_share_a_track() {
    let mut s = session();
    let clips: Vec<u64> = ["Eins", "Zwei"]
        .iter()
        .enumerate()
        .map(|(index, name)| {
            let inner = solid(&mut s, name, [1920, 1080], [960.0, 540.0]);
            let clip = s.execute_checked("layer.precompose", json!({"name": format!("Szene {name}"), "layers": [inner]})).unwrap()["layer"].as_u64().unwrap();
            let start = index as f64 * 4.0;
            s.execute_checked("layer.timing", json!({"layers": [clip], "in": start, "out": start + 4.0})).unwrap();
            clip
        })
        .collect();
    s.execute_checked("comp.setTimelineTracks", json!({"tracks": [{"id": "v", "name": "V", "kind": "video", "layers": clips}]})).unwrap();
    let film = s.active_comp_id().unwrap();
    for expected in ["Film 9x16", "Film 9x16 (2)"] {
        s.execute_checked("comp.reframe", json!({"comp": film.0, "formats": ["9:16"], "fill": "blur"})).unwrap();
        assert_eq!(s.project.item(s.active_comp_id().unwrap()).unwrap().name, expected);
    }
    let tracks: Vec<_> = s.active_comp().unwrap().timeline_tracks.iter().map(|track| (track.name.as_str(), track.layers.len())).collect();
    assert_eq!(tracks, [("V", 2), ("Hintergrund", 2)]);
}
