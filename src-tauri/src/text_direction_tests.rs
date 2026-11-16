//! Inspector Source Text uses serialized TextDoc (Ltr/Rtl), whereas layer.setText
//! accepts ltr/rtl. Exercise both real command paths without changing the text engine.
use super::*;

fn backend() -> Backend {
    let mut backend = Backend::headless(l8engine_host::session());
    backend
        .exec(
            "comp.new",
            json!({"name":"Direction", "width":320,"height":180,"duration":5,"frameRate":30}),
        )
        .unwrap();
    backend
        .exec(
            "layer.newText",
            json!({"text":"שלום (L8)!\r\nHello — 123", "font":"Inter","style":"Italic","size":48,"fill":"#ff8000","tracking":12,"justify":"right"}),
        )
        .unwrap();
    backend
        .exec("layer.setText", json!({"range":[0,2],"fauxBold":true}))
        .unwrap();
    let start = "שלום (L8)!\r\n".chars().count();
    backend
        .exec(
            "layer.setText",
            json!({"range":[start,start+1],"direction":"rtl","justify":"center","indentFirst":12,"spaceAfter":8}),
        )
        .unwrap();
    backend
}

fn source(node: &Value) -> Option<&Value> {
    if node["type"] == "text" {
        return Some(node);
    }
    node["children"].as_array()?.iter().find_map(source)
}

fn document(backend: &mut Backend, time: f64) -> Value {
    // Layer selection is transient and deliberately absent after reopening a file.
    let composition = backend.exec("comp.info", json!({})).unwrap();
    let layer = &composition["layers"][0]["id"];
    let tree = backend
        .exec("layer.tree", json!({"layer":layer,"time":time}))
        .unwrap();
    source(&tree["properties"]).unwrap()["document"].clone()
}

fn with_direction(mut document: Value, direction: &str) -> Value {
    document["direction"] = json!(direction);
    if let Some(paragraphs) = document["paragraphs"].as_array_mut() {
        for paragraph in paragraphs {
            paragraph["direction"] = json!(direction);
        }
    }
    document
}

fn set_document(backend: &mut Backend, document: &Value, time: f64) {
    backend
        .exec(
            "prop.set",
            json!({"path":"text/sourceText","time":time,"timeBase":"comp","value":document}),
        )
        .unwrap();
}

#[test]
fn inspector_direction_preserves_styles_matches_native_action_and_roundtrips() {
    let directory = tempfile::tempdir().unwrap();
    for (serialized, command) in [("Rtl", "rtl"), ("Ltr", "ltr")] {
        let mut backend = backend();
        let before = document(&mut backend, 0.0);
        assert!(before["runs"].as_array().unwrap().len() > 1);
        assert_eq!(before["paragraphs"].as_array().unwrap().len(), 2);
        assert_ne!(
            before["paragraphs"][0]["direction"],
            before["paragraphs"][1]["direction"]
        );
        let expected = with_direction(before.clone(), serialized);
        backend
            .exec("layer.setText", json!({"direction":command}))
            .unwrap();
        assert_eq!(document(&mut backend, 0.0), expected);
        backend.exec("edit.undo", json!({})).unwrap();
        assert_eq!(document(&mut backend, 0.0), before);

        set_document(&mut backend, &expected, 0.0);
        assert_eq!(document(&mut backend, 0.0), expected);
        backend.exec("edit.undo", json!({})).unwrap();
        assert_eq!(document(&mut backend, 0.0), before);
        backend.exec("edit.redo", json!({})).unwrap();
        assert_eq!(document(&mut backend, 0.0), expected);

        let path = directory
            .path()
            .join(format!("Direction-{serialized}.ecproj"));
        backend.exec("file.saveAs", json!({"path":path})).unwrap();
        let mut reopened = Backend::headless(l8engine_host::session());
        reopened.exec("file.open", json!({"path":path})).unwrap();
        assert_eq!(document(&mut reopened, 0.0), expected);
    }
}

#[test]
fn inspector_direction_updates_only_the_requested_text_key_and_undo_restores_it() {
    let mut backend = backend();
    let before = document(&mut backend, 0.0);
    for time in [0.0, 2.0] {
        backend
            .exec(
                "prop.addKey",
                json!({"path":"text/sourceText","time":time,"timeBase":"comp","value":before}),
            )
            .unwrap();
    }
    let expected = with_direction(before.clone(), "Rtl");
    set_document(&mut backend, &expected, 2.0);
    assert_eq!(document(&mut backend, 0.0), before);
    assert_eq!(document(&mut backend, 2.0), expected);
    backend.exec("edit.undo", json!({})).unwrap();
    assert_eq!(document(&mut backend, 2.0), before);
    backend.exec("edit.redo", json!({})).unwrap();
    assert_eq!(document(&mut backend, 2.0), expected);
}

#[test]
fn inspector_direction_rejects_invalid_serialized_enums_atomically() {
    let mut backend = backend();
    let before = document(&mut backend, 0.0);
    for invalid in ["rtl", "auto", ""] {
        let mut document = with_direction(before.clone(), invalid);
        document["text"] = json!("must not replace the original");
        assert!(
            backend
                .exec(
                    "prop.set",
                    json!({"path":"text/sourceText","value":document}),
                )
                .is_err()
        );
        assert_eq!(self::document(&mut backend, 0.0), before);
    }
}
