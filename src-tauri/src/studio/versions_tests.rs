use super::*;
use crate::ai::provider::{Block, Message, Role};

struct Lab {
    root: tempfile::TempDir,
    videos: tempfile::TempDir,
    engine: Engine,
    project: String,
}

fn say(role: Role, text: &str) -> Message {
    Message { role, content: vec![Block::Text { text: text.into() }] }
}

fn thread(id: &str, project: &str) -> Thread {
    let messages = vec![say(Role::User, "Eins"), say(Role::Assistant, "Gut."), say(Role::User, "Zwei"), say(Role::Assistant, "Auch gut.")];
    Thread { meta: ThreadMeta { id: id.into(), project: Some(project.into()), title: "Chat".into(), ..ThreadMeta::default() }, transcript: Talk { messages, ..Talk::default() }, ..Thread::default() }
}

fn lab() -> Lab {
    let (root, videos) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let project = videos.path().join("Mein Café ü.ecproj").to_string_lossy().into_owned();
    let engine = Engine::start().unwrap();
    engine.call("file.saveAs".into(), json!({"path": project})).unwrap();
    threads::save(root.path(), thread("a", &project)).unwrap();
    Lab { root, videos, engine, project }
}

impl Lab {
    fn comp(&self, name: &str) {
        self.engine.call("comp.new".into(), json!({"name": name, "width": 540, "height": 960, "frameRate": 30, "duration": 2, "background": "#c4572e"})).unwrap();
    }

    fn comps(&self) -> Vec<String> {
        let receiver = self.engine.with(|backend| backend.session().unwrap().project.items.values().filter(|item| matches!(item.kind, ItemKind::Comp(_))).map(|item| item.name.clone()).collect());
        receiver.unwrap().recv().unwrap()
    }

    fn version(&self, end: u64) -> Option<Version> {
        create(&self.engine, self.root.path(), "a", end).unwrap()
    }

    fn restore(&self, version: &Version) -> Result<Version, String> {
        restore(&self.engine, self.root.path(), "a", &version.id)
    }
}

#[test]
fn a_version_appears_only_after_a_change() {
    let lab = lab();
    assert_eq!(lab.version(1), None);
    let picture = lab.videos.path().join("Bild.png");
    image::RgbaImage::from_pixel(8, 8, image::Rgba([1, 2, 3, 255])).save(&picture).unwrap();
    lab.engine.call("file.import".into(), json!({"paths": [picture]})).unwrap();
    assert_eq!(lab.version(1), None, "only a file was imported");
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    assert_eq!((first.number, first.end), (1, 2));
    let image = first.image.unwrap();
    let bytes = base64::decode(image.strip_prefix(IMAGE_START).unwrap()).unwrap();
    let picture = image::load_from_memory(&bytes).unwrap();
    assert!(picture.height() <= IMAGE_SIDE && picture.to_rgb8().get_pixel(5, 5)[0] > 150);
    assert_eq!(lab.version(3), None);
    lab.engine.call("time.set".into(), json!({"time": 1.0})).unwrap();
    assert_eq!(lab.version(3), None);
    lab.comp("Zwei");
    assert_eq!(lab.version(4).unwrap().number, 2);
    assert_eq!(threads::load(lab.root.path(), "a").unwrap().versions.len(), 2);
    let text = std::fs::read_to_string(&lab.project).unwrap();
    assert!(text.contains("Zwei"));
}

fn content(engine: &Engine) -> String {
    let text = engine.with(|backend| backend.session().unwrap().project.to_file_json_with_view(&SavedView::default(), false).unwrap());
    text.unwrap().recv().unwrap()
}

#[test]
fn only_looking_makes_no_version() {
    let lab = lab();
    let clip = crate::reference::clip_tests::sliding_square(320, 180, 1.0, "h264");
    let film = lab.videos.path().join("Clip.mp4");
    std::fs::copy(&clip.path, &film).unwrap();
    let item = lab.engine.call("file.import".into(), json!({"paths": [film.to_string_lossy().replace('\\', "/")]})).unwrap()["items"][0].clone();
    lab.comp("Eins");
    lab.engine.call("layer.addItem".into(), json!({"item": item, "time": 0})).unwrap();
    let title = lab.engine.call("layer.newText".into(), json!({"text": "Hallo", "font": "Georgia"})).unwrap()["layer"].clone();
    lab.engine.call("motion.apply".into(), json!({"preset": "riseIn", "layers": [title]})).unwrap();
    lab.engine.call("transition.apply".into(), json!({"layers": [title], "edge": "end", "kind": "dissolve"})).unwrap();
    lab.engine.call("addon.create".into(), json!({"id": "karaoke", "at": 0, "extend": false})).unwrap();
    let sound = lab.videos.path().join("Ton.wav");
    std::fs::write(&sound, super::super::lab::beats(6.0)).unwrap();
    let sound = lab.engine.call("file.import".into(), json!({"paths": [sound]})).unwrap()["items"][0].clone();
    let music = lab.engine.call("layer.addItem".into(), json!({"item": sound, "time": 0})).unwrap()["layer"].clone();
    lab.engine.call("comp.addMarker".into(), json!({"time": 0.533, "comment": "Schlag"})).unwrap();
    lab.engine.call("audio.normalize".into(), json!({"target": -17.3})).unwrap();
    lab.engine.call("layer.fade".into(), json!({"layers": [music], "out": 0.37, "media": "audio"})).unwrap();
    let extra = lab.engine.call("layer.newSolid".into(), json!({"color": "#123456"})).unwrap()["layer"].clone();
    lab.engine.call("effect.apply".into(), json!({"layers": [extra], "effect": "Gaussian Blur"})).unwrap();
    lab.engine.call("edit.clear".into(), json!({"layers": [extra]})).unwrap();
    lab.engine.call("layer.newShape".into(), json!({"kind": "ellipse", "size": [33.33, 47.1], "position": [100.123, 99.7], "fill": "#c4572e"})).unwrap();
    lab.engine.call("edit.pasteSvg".into(), json!({"svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 9 9\"><path d=\"M1 1 C 2.33 7.1 3.7 1.9 8 8 Z\" fill=\"#7c8c6b\"/></svg>"})).unwrap();
    lab.comp("Zwei");
    lab.version(2).unwrap();
    let before = content(&lab.engine);
    lab.engine.call("file.newProject".into(), json!({})).unwrap();
    lab.engine.call("file.open".into(), json!({"path": lab.project})).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(500));
    lab.engine.call("jobs.wait".into(), json!({})).unwrap();
    lab.engine.call("comp.open".into(), json!({"comp": "Eins"})).unwrap();
    lab.engine.call("time.set".into(), json!({"time": 1.2})).unwrap();
    lab.engine.call("layer.select".into(), json!({"layers": [title]})).unwrap();
    lab.engine.call("comp.info".into(), json!({})).unwrap();
    let after = content(&lab.engine);
    let changed: Vec<(&str, &str)> = before.lines().zip(after.lines()).filter(|(a, b)| a != b && !b.contains("\"path\"")).take(12).collect();
    assert!(changed.is_empty(), "{changed:#?}");
    assert_eq!(lab.version(4), None);
    lab.engine.call("layer.newNull".into(), json!({})).unwrap();
    assert_eq!(lab.version(5).unwrap().number, 2);
}

#[test]
fn going_back_keeps_the_state_before_it() {
    let lab = lab();
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    lab.comp("Zwei");
    lab.version(4).unwrap();
    lab.comp("Ungespeichert");
    let safety = lab.restore(&first).unwrap();
    assert_eq!((safety.number, safety.end), (3, 4));
    assert_eq!(lab.comps(), ["Eins"]);
    assert!(!std::fs::read_to_string(&lab.project).unwrap().contains("Ungespeichert"));
    assert_eq!(lab.version(5), None);
    let again = lab.restore(&safety).unwrap();
    assert_eq!(again.id, first.id);
    assert_eq!(lab.comps().len(), 3);
    assert_eq!(list(&threads::folder(lab.root.path(), "a").unwrap()).unwrap().len(), 3);
}

#[test]
fn another_open_project_is_never_touched() {
    let lab = lab();
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    let other = lab.videos.path().join("Anderes.ecproj").to_string_lossy().into_owned();
    lab.engine.call("file.newProject".into(), json!({})).unwrap();
    lab.comp("Fremd");
    assert_eq!(create(&lab.engine, lab.root.path(), "a", 3), Err(NOT_OPEN.into()));
    lab.engine.call("file.saveAs".into(), json!({"path": other})).unwrap();
    let before = (std::fs::read(&lab.project).unwrap(), std::fs::read(&other).unwrap());
    assert_eq!(lab.restore(&first), Err(NOT_OPEN.into()));
    assert_eq!(create(&lab.engine, lab.root.path(), "a", 3), Err(NOT_OPEN.into()));
    assert_eq!((std::fs::read(&lab.project).unwrap(), std::fs::read(&other).unwrap()), before);
    assert_eq!(lab.comps(), ["Fremd"]);
}

#[test]
fn missing_and_damaged_versions_leave_the_video_alone() {
    let lab = lab();
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    lab.comp("Zwei");
    let folder = threads::folder(lab.root.path(), "a").unwrap();
    let before = std::fs::read(&lab.project).unwrap();
    std::fs::write(file_of(&folder, &first.id), "{\"halb").unwrap();
    assert_eq!(lab.restore(&first), Err(VERSION_DAMAGED.into()));
    std::fs::remove_file(file_of(&folder, &first.id)).unwrap();
    assert_eq!(lab.restore(&first), Err(VERSION_GONE.into()));
    assert_eq!(restore(&lab.engine, lab.root.path(), "a", "unbekannt"), Err(VERSION_GONE.into()));
    assert_eq!(std::fs::read(&lab.project).unwrap(), before);
    assert_eq!(lab.comps().len(), 2);
}

#[test]
fn a_deleted_project_file_comes_back_and_a_deleted_folder_is_named() {
    let lab = lab();
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    std::fs::remove_file(&lab.project).unwrap();
    lab.restore(&first).unwrap();
    assert!(Path::new(&lab.project).is_file());
    let folder = lab.videos.path().join("Unterordner");
    std::fs::create_dir(&folder).unwrap();
    let moved = folder.join("Film.ecproj").to_string_lossy().into_owned();
    lab.engine.call("file.saveAs".into(), json!({"path": moved})).unwrap();
    threads::save(lab.root.path(), thread("a", &moved)).unwrap();
    std::fs::remove_dir_all(&folder).unwrap();
    assert_eq!(create(&lab.engine, lab.root.path(), "a", 3), Err(FOLDER_GONE.into()));
}

#[test]
fn a_damaged_list_is_rebuilt_from_the_files() {
    let lab = lab();
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    let folder = threads::folder(lab.root.path(), "a").unwrap();
    std::fs::write(folder.join(FILE), "{").unwrap();
    let found = list(&folder).unwrap();
    assert_eq!((found.len(), &found[0].id, found[0].number), (1, &first.id, 1));
    let again = list(&folder).unwrap();
    assert_eq!((again.len(), &again[0].id), (1, &first.id), "the history stays");
    assert_eq!(std::fs::read_to_string(folder.join("versions.damaged")).unwrap(), "{");
    lab.comp("Zwei");
    assert_eq!(lab.version(4).unwrap().number, 2);
}

#[test]
fn relative_media_survives_going_back_and_a_variant() {
    let lab = lab();
    let picture = lab.videos.path().join("Bild.png");
    image::RgbaImage::from_pixel(8, 8, image::Rgba([1, 2, 3, 255])).save(&picture).unwrap();
    lab.engine.call("file.import".into(), json!({"paths": [picture]})).unwrap();
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    lab.comp("Zwei");
    lab.restore(&first).unwrap();
    let missing = |engine: &Engine| engine.call("footage.missing".into(), json!({})).unwrap().to_string();
    let none = missing(&lab.engine);
    let variant = fork(lab.root.path(), "a", &first.id, "Mein Café ü").unwrap();
    let copy = variant.meta.project.clone().unwrap();
    assert!(copy.ends_with("Mein Café ü 2.ecproj"), "{copy}");
    lab.engine.call("file.open".into(), json!({"path": copy})).unwrap();
    assert_eq!(missing(&lab.engine), none);
    assert_eq!(lab.comps(), ["Eins"]);
}

#[test]
fn a_variant_is_a_chat_of_its_own() {
    let lab = lab();
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    let variant = fork(lab.root.path(), "a", &first.id, "Variante / B").unwrap();
    assert_eq!(variant.transcript.messages.len(), 2);
    assert!(variant.versions.is_empty() && variant.queue.is_empty() && variant.meta.id != "a");
    assert_eq!(variant.meta.title, "Variante / B");
    let copy = variant.meta.project.unwrap();
    assert!(copy.ends_with("Variante B.ecproj"));
    threads::delete(lab.root.path(), "a").unwrap();
    assert!(Path::new(&copy).is_file() && Path::new(&lab.project).is_file());
    assert_eq!(threads::load(lab.root.path(), &variant.meta.id).unwrap().transcript.messages.len(), 2);
    assert!(fork(lab.root.path(), "a", &first.id, "x").is_err());
}

#[test]
fn a_chat_without_project_has_no_versions() {
    let lab = lab();
    let mut loose = thread("lose", "");
    loose.meta.project = None;
    threads::save(lab.root.path(), loose).unwrap();
    assert_eq!(create(&lab.engine, lab.root.path(), "lose", 1), Err(NO_PROJECT.into()));
    assert!(create(&lab.engine, lab.root.path(), "gibt-es-nicht", 1).is_err());
}

#[test]
fn a_change_made_while_going_back_is_kept() {
    let lab = lab();
    lab.comp("Eins");
    let first = lab.version(2).unwrap();
    lab.comp("Zwei");
    let folder = threads::folder(lab.root.path(), "a").unwrap();
    let bytes = std::fs::read(file_of(&folder, &first.id)).unwrap();
    let path = lab.project.clone();
    let saved = in_engine(&lab.engine, move |backend| save_open(backend, &path)).unwrap();
    let previous = std::fs::read(&lab.project).unwrap();
    lab.comp("Gerade eben");
    let (path, old) = (lab.project.clone(), previous.clone());
    assert_eq!(in_engine(&lab.engine, move |backend| replace_open(backend, &path, &bytes, &old, &saved.content)), Err(EDITED_MEANWHILE.into()));
    assert_eq!(lab.comps().len(), 3);
    assert_eq!(std::fs::read(&lab.project).unwrap(), previous);
}

#[test]
fn a_variant_of_the_original_starts_before_the_request() {
    let lab = lab();
    lab.comp("Original");
    prepare(&lab.engine, lab.root.path(), "a", 3).unwrap();
    let original = list(&threads::folder(lab.root.path(), "a").unwrap()).unwrap().remove(0);
    assert_eq!((original.number, original.end), (0, 3));
    let variant = fork(lab.root.path(), "a", &original.id, "Ursprung").unwrap();
    assert_eq!(variant.transcript.messages.len(), 2);
}

#[test]
fn going_back_ends_on_the_whole_video() {
    let lab = lab();
    lab.comp("Szene");
    lab.engine.call("layer.newSolid".into(), json!({"color": "#123456"})).unwrap();
    let scene = lab.engine.call("comp.info".into(), json!({})).unwrap()["id"].clone();
    lab.comp("Film");
    lab.engine.call("layer.addItem".into(), json!({"item": scene, "time": 0})).unwrap();
    lab.engine.call("comp.open".into(), json!({"comp": scene})).unwrap();
    let first = lab.version(2).unwrap();
    lab.comp("Zwei");
    lab.engine.call("comp.open".into(), json!({"comp": scene})).unwrap();
    lab.restore(&first).unwrap();
    assert_eq!(lab.engine.call("comp.info".into(), json!({})).unwrap()["name"], "Film");
}

#[test]
fn the_open_version_is_found_without_touching_the_project() {
    let lab = lab();
    let seen = Mutex::default();
    let now = || current(&lab.engine, lab.root.path(), "a", &seen).unwrap();
    let state = || {
        let state = lab.engine.with(|backend| {
            let session = backend.session().unwrap();
            (session.is_dirty(), session.history.undo.len())
        });
        (state.unwrap().recv().unwrap(), std::fs::read(&lab.project).unwrap(), list(&threads::folder(lab.root.path(), "a").unwrap()).unwrap().len())
    };
    lab.comp("Eins");
    assert_eq!(now(), None);
    let first = lab.version(2).unwrap();
    assert_eq!(now(), Some(first.id.clone()));
    lab.comp("Zwei");
    let before = state();
    assert_eq!((now(), now()), (None, None));
    assert_eq!(state(), before);
    lab.engine.call("file.save".into(), json!({})).unwrap();
    assert_eq!(now(), None, "saved by hand after a change");
    lab.engine.call("edit.undo".into(), json!({})).unwrap();
    assert_eq!(now(), Some(first.id.clone()), "undone back to the version");
    lab.engine.call("edit.redo".into(), json!({})).unwrap();
    let second = lab.version(4).unwrap();
    lab.engine.call("file.newProject".into(), json!({})).unwrap();
    assert_eq!(current(&lab.engine, lab.root.path(), "a", &seen), Err(NOT_OPEN.into()));
    lab.engine.call("file.open".into(), json!({"path": lab.project})).unwrap();
    assert_eq!(current(&lab.engine, lab.root.path(), "a", &Mutex::default()).unwrap(), Some(second.id), "after a restart");
}
