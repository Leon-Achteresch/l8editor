use super::*;
use serde_json::json;

fn first() -> Scene {
    Scene::merged(None, &json!({"scene": "Titel", "code": "const a = 1;\r\nconst b = 2;", "duration": 3, "transparent": true, "media": {"logo": 4}})).unwrap()
}

fn wrong(before: Option<Scene>, mut input: Value) -> String {
    input["scene"] = json!("Titel");
    Scene::merged(before, &input).unwrap_err()
}

#[test]
fn a_change_keeps_everything_it_does_not_name() {
    let scene = first();
    assert_eq!(scene.code, "const a = 1;\nconst b = 2;");
    let next = Scene::merged(Some(scene.clone()), &json!({"scene": "Titel", "edits": [{"find": "a = 1;\r\nconst b", "replace": "c = 1;\nconst d"}, {"find": "c = 1", "replace": "c = 5"}]})).unwrap();
    assert_eq!(next, Scene { code: "const c = 5;\nconst d = 2;".into(), ..scene.clone() });
    let longer = Scene::merged(Some(scene.clone()), &json!({"scene": "Titel", "duration": "4,5", "transparent": false, "camera": {"item": 7}})).unwrap();
    assert_eq!((longer.duration, longer.transparent, longer.camera.unwrap()), (4.5, false, CameraWish { item: json!(7), from: 0.0 }));
}

#[test]
fn only_clear_removes_the_size_and_the_camera_again() {
    let input = |more: Value| Scene::merged(Some(Scene { width: Some(400), height: Some(200), camera: Some(CameraWish { item: json!(7), from: 1.0 }), ..first() }), &more).unwrap();
    let removed = input(json!({"scene": "Titel", "clear": ["width", "height", "camera"]}));
    assert_eq!((removed.width, removed.height, removed.camera), (None, None, None));
    for untouched in [json!({"scene": "Titel"}), json!({"scene": "Titel", "width": null, "height": null, "camera": null, "clear": null})] {
        let kept = input(untouched);
        assert!(kept.width == Some(400) && kept.height == Some(200) && kept.camera.is_some());
    }
}

#[test]
fn an_edit_must_match_exactly_once() {
    let edit = |find: &str| wrong(Some(first()), json!({"edits": [{"find": find, "replace": "x"}]}));
    assert!(edit("const z").contains("kommt im Code nicht vor"));
    assert!(edit("const ").contains("2-mal"));
    assert!(edit("").contains("braucht find"));
    assert!(wrong(None, json!({"edits": [{"find": "a", "replace": "b"}]})).contains("früheren Stand"));
    assert_eq!(wrong(Some(first()), json!({"code": "x", "edits": [{"find": "a", "replace": "b"}]})), BOTH);
}

#[test]
fn missing_and_impossible_values_say_what_to_send() {
    assert_eq!(Scene::merged(None, &json!({"code": "x"})).unwrap_err(), NO_NAME);
    assert_eq!(wrong(None, json!({"duration": 2})), NO_CODE);
    assert_eq!(wrong(None, json!({"code": "x"})), NO_DURATION);
    assert!(wrong(None, json!({"code": "x", "duration": 61})).contains("0.2 bis 60"));
    assert!(wrong(None, json!({"code": "x", "duration": 0.1})).contains("0.2 bis 60"));
    assert!(wrong(None, json!({"code": "x".repeat(MOST_CODE_BYTES + 1), "duration": 2})).contains("200 KB"));
    assert!(wrong(None, json!({"code": "x", "duration": 2, "width": 9_000})).contains("4096"));
    assert!(wrong(None, json!({"code": "x", "duration": 2, "camera": {"from": 2}})).contains("item"));
}

#[test]
fn names_that_share_a_folder_are_one_scene() {
    assert!(same_scene("Titel: Eins", "titel eins") && !same_scene("Titel", "Titel 2"));
}
