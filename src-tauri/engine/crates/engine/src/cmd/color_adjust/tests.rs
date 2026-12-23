use serde_json::{Value, json};

use crate::Session;

fn session() -> (Session, u64) {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"width": 64, "height": 36, "duration": 5, "frameRate": 25})).unwrap();
    let id = s.execute_checked("layer.newSolid", json!({"color": "#808080"})).unwrap()["layer"].as_u64().unwrap();
    (s, id)
}

fn state(s: &mut Session, id: u64) -> Value {
    s.execute_checked("color.state", json!({"layer": id})).unwrap()
}

fn average(s: &Session) -> [f64; 3] {
    let (_, _, rgba) = s.render_rgba8(s.active_comp_id().unwrap(), s.time(), 64).unwrap();
    let count = (rgba.len() / 4) as f64;
    [0, 1, 2].map(|channel| rgba.chunks_exact(4).map(|pixel| f64::from(pixel[channel])).sum::<f64>() / count)
}

#[test]
fn the_first_change_adds_one_correction_and_later_ones_reuse_it() {
    let (mut s, id) = session();
    let before = s.project.clone();
    assert_eq!(state(&mut s, id)["present"], false);
    let grey = average(&s);
    s.execute_checked("color.adjust", json!({"layers": [id], "values": {"exposure": 1.0}, "merge": "drag"})).unwrap();
    s.execute_checked("color.adjust", json!({"layers": [id], "values": {"exposure": 1.5}, "merge": "drag"})).unwrap();
    let now = state(&mut s, id);
    assert_eq!((now["present"].clone(), now["values"]["exposure"].clone(), now["values"]["saturation"].clone()), (json!(true), json!(1.5), json!(100.0)));
    assert_eq!(s.active_comp().unwrap().layers.get(0).unwrap().effects().unwrap().groups().count(), 1);
    assert!(average(&s)[0] > grey[0] + 20.0);
    assert!(s.undo());
    assert!(s.project.same_content(&before));
}

#[test]
fn several_clips_change_together_and_locked_ones_stay() {
    let (mut s, first) = session();
    let second = s.execute_checked("layer.newSolid", json!({"color": "#404040"})).unwrap()["layer"].as_u64().unwrap();
    let locked = s.execute_checked("layer.newSolid", json!({"color": "#404040"})).unwrap()["layer"].as_u64().unwrap();
    s.execute_checked("layer.setSwitch", json!({"layers": [locked], "switch": "lock", "value": true})).unwrap();
    s.execute_checked("color.adjust", json!({"layers": [first, second, locked], "values": {"temperature": 40, "tint": -10}})).unwrap();
    assert_eq!(state(&mut s, second)["values"]["temperature"], 40.0);
    assert_eq!(state(&mut s, locked)["present"], false);
    assert!(s.execute_checked("color.adjust", json!({"layers": [locked], "values": {"tint": 5}})).is_err());
    let empty = s.execute_checked("layer.newNull", json!({})).unwrap()["layer"].as_u64().unwrap();
    s.execute_checked("color.reset", json!({"layers": [first, second]})).unwrap();
    assert_eq!(state(&mut s, first)["present"], false);
    assert!(s.execute_checked("color.reset", json!({"layers": [first]})).is_err());
    assert!(s.execute_checked("color.adjust", json!({"layers": [empty], "values": {"tint": 5}})).is_err());
}

#[test]
fn an_animated_value_gets_a_key_at_the_playhead() {
    let (mut s, id) = session();
    s.execute_checked("color.adjust", json!({"layers": [id], "values": {"exposure": 0.0}})).unwrap();
    let path = "effects/#1/basicCorrection/tone/exposure";
    s.execute_checked("prop.addKey", json!({"layer": id, "path": path, "time": 0.0, "value": 0.0})).unwrap();
    s.execute_checked("time.set", json!({"time": 2.0})).unwrap();
    s.execute_checked("color.adjust", json!({"layers": [id], "values": {"exposure": 2.0}})).unwrap();
    let now = state(&mut s, id);
    assert_eq!((now["values"]["exposure"].clone(), now["animated"].clone()), (json!(2.0), json!(["exposure"])));
    s.execute_checked("time.set", json!({"time": 0.0})).unwrap();
    assert_eq!(state(&mut s, id)["values"]["exposure"], 0.0);
}

#[test]
fn a_lut_file_colours_the_picture_and_can_be_removed() {
    let (mut s, id) = session();
    let dir = tempfile::tempdir().unwrap();
    let folder = dir.path().join("LUT_pack");
    std::fs::create_dir(&folder).unwrap();
    let path = folder.join("Rot.cube");
    let mut cube = String::from("LUT_3D_SIZE 2\n");
    for index in 0..8 {
        cube.push_str(&format!("{} 0 0\n", if index % 2 == 0 { "0.5" } else { "1" }));
    }
    std::fs::write(&path, cube).unwrap();
    let path = path.to_string_lossy().to_string();
    s.execute_checked("color.adjust", json!({"layers": [id], "lut": path})).unwrap();
    assert_eq!(state(&mut s, id)["lut"], json!(path));
    let red = average(&s);
    assert!(red[0] > red[1] + 60.0, "{red:?}");
    s.execute_checked("color.adjust", json!({"layers": [id], "lut": null})).unwrap();
    assert_eq!(state(&mut s, id)["lut"], Value::Null);
    let grey = average(&s);
    assert!((grey[0] - grey[1]).abs() < 2.0, "{grey:?}");
    let broken = folder.join("Kaputt.cube");
    std::fs::write(&broken, "hello").unwrap();
    for lut in [json!(broken.to_string_lossy()), json!(folder.join("Fehlt.cube").to_string_lossy()), json!("C:/secret.txt"), json!(5)] {
        assert!(s.execute_checked("color.adjust", json!({"layers": [id], "lut": lut})).is_err());
    }
}

#[test]
fn comparing_renders_both_versions_and_leaves_the_project_alone() {
    let (mut s, id) = session();
    s.execute_checked("color.adjust", json!({"layers": [id], "values": {"exposure": 2.0}})).unwrap();
    let before = s.project.clone();
    let pictures = s.execute_checked("color.compare", json!({"layers": [id], "maxSide": 64})).unwrap();
    assert!(pictures["before"]["src"].as_str().unwrap().starts_with("data:image/png;base64,"));
    assert_ne!(pictures["before"]["src"], pictures["after"]["src"]);
    assert_eq!((pictures["after"]["width"].clone(), pictures["after"]["height"].clone()), (json!(64), json!(36)));
    assert!(std::sync::Arc::ptr_eq(&before, &s.project));
}

#[test]
fn unknown_controls_and_values_out_of_range_are_rejected() {
    let (mut s, id) = session();
    let before = s.project.clone();
    for values in [json!({"glow": 5}), json!({"exposure": 9}), json!({"contrast": "viel"}), json!({})] {
        assert!(s.execute_checked("color.adjust", json!({"layers": [id], "values": values})).is_err());
    }
    assert!(s.project.same_content(&before));
}
