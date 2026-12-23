use crate::l8engine::Engine;
use l8engine_engine::project::ItemKind;
use serde_json::{Value, json};
use std::path::Path;
use std::time::Duration;

fn user(engine: &Engine, id: &str, params: Value) -> Value {
    engine.call(id.into(), params).unwrap_or_else(|error| panic!("{id}: {error}"))
}

#[test]
fn a_share_with_a_space_before_its_name_counts_as_a_share() {
    use l8engine_engine::effects::linked_file::is_followed;
    for share in [r"\\ beispiel\freigabe\a.cube", "// beispiel/freigabe/a.cube", r" \\ beispiel\freigabe\a.cube", r"\\?\UNC\beispiel\freigabe\a.cube", r"\\.\beispiel\a.cube"] {
        assert!(!is_followed(share), "{share}");
    }
    for local in ["LUT_3D_SIZE 2\n// kein Pfad", "C:/luts/a.cube", "曲／歌手.cube", "look.cube"] {
        assert!(is_followed(local), "{local}");
    }
}

fn picture(path: &Path) {
    image::RgbaImage::from_pixel(16, 16, image::Rgba([255, 0, 0, 255])).save(path).unwrap();
}

fn media(engine: &Engine) -> Vec<(String, bool, bool, Option<bool>)> {
    engine
        .with(|backend| {
            let session = backend.session().unwrap();
            let mut found: Vec<_> = session
                .project
                .items
                .values()
                .filter_map(|item| match &item.kind {
                    ItemKind::Footage(footage) if footage.has_video => {
                        Some((item.name.clone(), footage.missing, session.stored_path(&footage.path).is_ok(), item.proxy.as_ref().map(|proxy| proxy.footage.missing)))
                    }
                    _ => None,
                })
                .collect();
            found.sort();
            found
        })
        .unwrap()
        .recv()
        .unwrap()
}

const NAMES: &[&str] = &[
    "ganz normal.png", "Größe & Maß (50%) #1.png", "AC⧸DC live.png", "曲／歌手.png", "links＼rechts.png", "1∕2.png", "x⧵y.png", "com1 test.png", "a;b,c=d.png", "Folge 1 .. 2.png", ".versteckt.png", "100%25.png", "it's [neu].png", "eins：zwei？.png",
];

#[test]
fn an_ordinary_project_keeps_its_media() {
    let root = tempfile::tempdir().unwrap();
    let folder = root.path().join("OneDrive - Müller & Söhne (Privat) #1").join("Kunde／Projekt");
    let (shots, work) = (folder.join("Medien"), folder.join("Projekte 2026"));
    std::fs::create_dir_all(&shots).unwrap();
    std::fs::create_dir_all(&work).unwrap();
    let at = |name: &str| work.join(name).to_string_lossy().into_owned();
    let engine = Engine::start().unwrap();
    let comp = user(&engine, "comp.new", json!({"width": 16, "height": 16, "duration": 60}))["comp"].clone();
    let files: Vec<String> = NAMES.iter().map(|name| shots.join(name)).inspect(|path| picture(path)).map(|path| path.to_string_lossy().into_owned()).collect();
    for file in &files {
        user(&engine, "file.import", json!({"paths": [file]}));
    }
    let summary = user(&engine, "project.summary", json!({}));
    let ids: Vec<Value> = summary["items"].as_array().unwrap().iter().filter(|item| item["id"] != comp).map(|item| item["id"].clone()).collect();
    assert_eq!(ids.len(), NAMES.len());
    for id in &ids {
        user(&engine, "layer.addItem", json!({"comp": comp, "item": id}));
        user(&engine, "file.setProxy", json!({"item": id, "path": files[0]}));
    }
    user(&engine, "file.saveAs", json!({"path": at("p.ecproj")}));
    user(&engine, "essential.addProperty", json!({"layer": "#1", "path": "transform/opacity"}));
    user(&engine, "essential.exportTemplate", json!({"path": at("t.ectemplate")}));
    for format in ["xml", "fcpxml", "otio", "edl"] {
        user(&engine, "file.exportTimeline", json!({"comp": comp, "path": at(&format!("cut.{format}")), "prerender": "none"}));
    }
    let lost = |engine: &Engine| -> Vec<String> { media(engine).into_iter().filter(|(_, missing, followed, proxy)| *missing || !followed || *proxy == Some(true)).map(|found| format!("{found:?}")).collect() };
    let mut calls = vec![
        ("file.open", json!({"path": at("p.ecproj")})),
        ("file.importProject", json!({"path": at("p.ecproj")})),
        ("essential.importTemplate", json!({"path": at("t.ectemplate"), "addToComp": false})),
        ("templates.create", json!({"path": at("t.ectemplate"), "footageDir": at("aus Vorlage")})),
    ];
    calls.extend(["xml", "fcpxml", "otio", "edl"].map(|format| ("file.importTimeline", json!({"path": at(&format!("cut.{format}"))}))));
    for (command, params) in calls {
        let other = Engine::start().unwrap();
        user(&other, command, params.clone());
        std::thread::sleep(Duration::from_millis(200));
        let shown = if params["path"].as_str().unwrap().ends_with(".edl") { 1 } else { NAMES.len() };
        assert_eq!((lost(&other), media(&other).len()), (vec![], shown), "{command} {params}");
        if command == "file.open" {
            let collected = user(&other, "file.collectFiles", json!({"folder": at("gesammelt")}));
            assert_eq!(collected["missing"].as_array().map_or(0, Vec::len), 0, "{collected}");
        }
    }
}

#[test]
fn media_on_other_drives_stay_linked() {
    let root = tempfile::tempdir().unwrap();
    let shot = root.path().join("bild.png");
    picture(&shot);
    let engine = Engine::start().unwrap();
    user(&engine, "file.import", json!({"paths": [shot.to_string_lossy()]}));
    let item = user(&engine, "project.summary", json!({}))["items"][0]["id"].clone();
    user(&engine, "file.setProxy", json!({"item": item, "path": shot.to_string_lossy()}));
    let path = root.path().join("p.ecproj");
    user(&engine, "file.saveAs", json!({"path": path.to_string_lossy()}));
    let mut document: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    let places: &[&'static str] = if cfg!(windows) {
        &[r"Z:\Videos 2026\Ein Clip.mp4", "Z:/Videos/clip.mp4", r"\\?\D:\sehr\lang\clip.mp4", r"..\Medien\clip.mp4", r"C:\Users\Jörg\OneDrive - Firma\clip.mp4"]
    } else {
        &["/media/Videos 2026/Ein Clip.mp4", "../Medien/clip.mp4"]
    };
    for &place in places.iter().chain(&["Medien/clip.mp4"]) {
        fn patch(value: &mut Value, to: &str) {
            match value {
                Value::String(text) if text.ends_with(".png") && text.contains(['/', '\\']) || matches!(value, Value::String(text) if text.ends_with("clip.mp4") || text.ends_with("Clip.mp4")) => *value = json!(to),
                Value::Array(list) => list.iter_mut().for_each(|value| patch(value, to)),
                Value::Object(map) => map.values_mut().for_each(|value| patch(value, to)),
                _ => {}
            }
        }
        patch(&mut document, place);
        std::fs::write(&path, document.to_string()).unwrap();
        let (file, wanted) = (path.to_string_lossy().into_owned(), place);
        let other = Engine::start().unwrap();
        let found = other
            .with(move |backend| {
                let session = backend.session().unwrap();
                session.execute("file.open", json!({"path": file})).unwrap();
                let item = session.project.items.values().next().unwrap();
                let ItemKind::Footage(footage) = &item.kind else { panic!() };
                (footage.path.clone(), footage.missing, session.stored_path(&footage.path).is_ok(), item.proxy.as_ref().map(|proxy| (proxy.footage.path.clone(), proxy.footage.missing)))
            })
            .unwrap()
            .recv()
            .unwrap();
        assert!(!found.1 && found.2 && found.3.is_some_and(|proxy| !proxy.1), "{wanted}");
    }
}

#[test]
fn every_built_in_template_keeps_its_media() {
    let list = Engine::start().unwrap();
    let ids: Vec<String> = user(&list, "templates.list", json!({})).as_array().unwrap().iter().map(|template| template["id"].as_str().unwrap().to_string()).filter(|id| !id.starts_with("user/")).collect();
    let mut lost = vec![];
    for id in &ids {
        user(&list, "templates.create", json!({"id": id}));
        lost.extend(media(&list).into_iter().filter(|found| found.1 || !found.2).map(|found| (id.clone(), found)));
    }
    assert!(lost.is_empty() && !ids.is_empty());
}

