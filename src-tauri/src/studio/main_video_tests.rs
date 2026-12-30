use super::*;
use crate::studio::lab::Lab;
use serde_json::json;

fn active(lab: &Lab) -> (String, f64) {
    let shown = lab.engine.with(|backend| {
        let session = backend.session().unwrap();
        (session.project.item(session.active_comp_id().unwrap()).unwrap().name.clone(), session.time().seconds())
    });
    shown.unwrap().recv().unwrap()
}

fn nested(lab: &Lab) -> [u64; 3] {
    let scene = lab.comp("1 Hook", 320, 180, 1.0);
    lab.call("layer.newSolid", json!({"color": "#ff0000"}));
    let part = lab.comp("Teil", 320, 180, 1.0);
    lab.call("layer.addItem", json!({"item": scene, "time": 0}));
    let film = lab.comp("Film", 320, 180, 3.0);
    lab.call("layer.addItem", json!({"item": part, "time": 1}));
    [scene, part, film]
}

fn settle(lab: &Lab) -> bool {
    tauri::async_runtime::block_on(lab.memory.settle(&lab.engine))
}

#[test]
fn an_answer_ends_on_the_whole_video_where_the_user_was() {
    let lab = Lab::new();
    nested(&lab);
    lab.call("time.set", json!({"time": 2.0}));
    lab.tool("command_run", json!({"id": "comp.open", "params": {"comp": "1 Hook"}})).unwrap();
    lab.tool("command_run", json!({"id": "layer.newText", "params": {"text": "Hallo"}})).unwrap();
    assert_eq!(active(&lab).0, "1 Hook");
    assert!(settle(&lab));
    assert_eq!(active(&lab), ("Film".to_string(), 2.0));
    assert!(!settle(&lab), "nothing is left to do");
}

#[test]
fn the_time_mark_of_the_user_comes_back_unless_he_moved_it_himself() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 3.0);
    lab.call("time.set", json!({"time": 1.0}));
    let look_at = |time: f64| lab.tool("command_run", json!({"id": "time.set", "params": {"time": time}})).unwrap();
    look_at(2.0);
    look_at(2.5);
    assert!(settle(&lab));
    assert_eq!(active(&lab).1, 1.0);
    look_at(2.0);
    lab.call("time.set", json!({"time": 0.5}));
    assert!(!settle(&lab));
    assert_eq!(active(&lab).1, 0.5);
}

#[test]
fn a_new_video_starts_at_its_beginning() {
    let lab = Lab::new();
    let run = |id: &str, params: serde_json::Value| lab.tool("command_run", json!({"id": id, "params": params})).unwrap();
    let scene = lab.comp("Szene", 320, 180, 1.0);
    lab.call("time.set", json!({"time": 0.5}));
    run("comp.new", json!({"name": "Film", "duration": 3}));
    run("layer.addItem", json!({"item": scene, "time": 0}));
    run("time.set", json!({"time": 2.5}));
    assert!(settle(&lab));
    assert_eq!(active(&lab), ("Film".to_string(), 0.0));
    run("time.set", json!({"time": 2.5}));
    run("comp.open", json!({"comp": "Szene"}));
    assert!(settle(&lab));
    assert_eq!(active(&lab), ("Film".to_string(), 0.0));
}

#[test]
fn of_several_videos_the_known_one_wins() {
    let lab = Lab::new();
    let [scene, part, film] = nested(&lab);
    let short = lab.comp("Kurz", 180, 320, 2.0);
    lab.call("layer.addItem", json!({"item": scene, "time": 0}));
    let main = |from: u64, preferred: &[u64]| {
        let preferred: Vec<ItemId> = preferred.iter().copied().map(ItemId).collect();
        lab.engine.with(move |backend| main_of(&backend.session().unwrap().project, ItemId(from), &preferred).0).unwrap().recv().unwrap()
    };
    assert_eq!(main(scene, &[]), film, "the longest one");
    assert_eq!(main(scene, &[short]), short);
    assert_eq!(main(scene, &[part, short]), short, "a scene is never the video");
    assert_eq!(main(part, &[short]), film);
    assert_eq!(main(short, &[film]), short);
}

#[test]
fn an_export_without_a_choice_takes_the_whole_video() {
    let lab = Lab::new();
    nested(&lab);
    lab.call("comp.open", json!({"comp": "1 Hook"}));
    let made: serde_json::Value = serde_json::from_str(&lab.tool("export_video", json!({})).unwrap().text).unwrap();
    assert!(made["path"].as_str().unwrap().ends_with("Film.mp4"), "{made}");
    assert!((made["seconds"].as_f64().unwrap() - 3.0).abs() < 0.1, "{made}");
    let chosen: serde_json::Value = serde_json::from_str(&lab.tool("export_video", json!({"comp": "1 Hook"})).unwrap().text).unwrap();
    assert!(chosen["path"].as_str().unwrap().ends_with("1 Hook.mp4"), "{chosen}");
}
