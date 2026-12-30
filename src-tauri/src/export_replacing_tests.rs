use super::*;
use crate::agent_wait::{Call, STOPPED, run_blocking};
use serde_json::{Value, json};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

const EARLIER: &[u8] = b"the earlier video";
const PATIENCE: Duration = Duration::from_secs(60);

fn folder() -> tempfile::TempDir {
    tempfile::Builder::new().prefix("l8-replacing-").tempdir().unwrap()
}

fn names(folder: &tempfile::TempDir) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(folder.path())
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

fn call(engine: &Engine, command: &str, params: Value) -> Value {
    engine.call(command.into(), params).unwrap_or_else(|error| panic!("{command}: {error}"))
}

fn engine_with_clip(seconds: f64) -> Engine {
    let engine = Engine::start().unwrap();
    call(&engine, "comp.new", json!({"name": "Clip", "width": 640, "height": 360, "duration": seconds, "frameRate": 30}));
    call(&engine, "layer.newSolid", json!({"color": "#ff0000"}));
    engine
}

fn exports(folder: &tempfile::TempDir, formats: &[(&str, &str)]) -> Value {
    let outputs: Vec<Value> = formats
        .iter()
        .map(|(format, name)| json!({"format": format, "output": folder.path().join(name)}))
        .collect();
    json!({"outputs": outputs})
}

fn started(engine: &Engine) {
    let begun = Instant::now();
    while call(engine, "renderQueue.list", json!({"summary": true}))["progress"]["done"].as_u64().unwrap_or(0) == 0 {
        assert!(begun.elapsed() < PATIENCE);
        std::thread::sleep(Duration::from_millis(5));
    }
}

fn finished(engine: &Engine) -> Value {
    let begun = Instant::now();
    loop {
        let list = call(engine, "renderQueue.list", json!({"summary": true}));
        if list["rendering"] == false {
            return list;
        }
        assert!(begun.elapsed() < PATIENCE, "{list}");
        std::thread::sleep(Duration::from_millis(5));
    }
}

const BOTH: &[(&str, &str)] = &[("h264", "clip.mp4"), ("gif", "clip.gif")];

fn assert_untouched(folder: &tempfile::TempDir, expected: &[&str]) {
    assert_eq!(names(folder), expected);
    for name in ["clip.gif", "clip.mp4"] {
        assert_eq!(std::fs::read(folder.path().join(name)).unwrap(), EARLIER, "{name}");
    }
}

fn with_earlier_videos() -> tempfile::TempDir {
    let folder = folder();
    for (_, name) in BOTH {
        std::fs::write(folder.path().join(name), EARLIER).unwrap();
    }
    folder
}

#[test]
fn stopping_an_export_keeps_the_earlier_videos() {
    let (engine, folder) = (engine_with_clip(120.0), with_earlier_videos());
    call(&engine, "renderQueue.export", exports(&folder, BOTH));
    started(&engine);
    call(&engine, "renderQueue.stop", json!({}));
    let list = finished(&engine);
    assert_eq!(list["items"][0]["status"], "UserStopped", "{list}");
    assert_untouched(&folder, &["clip.gif", "clip.mp4"]);
}

#[test]
fn closing_the_app_ends_a_running_export_and_keeps_the_earlier_videos() {
    let (engine, folder) = (engine_with_clip(120.0), with_earlier_videos());
    call(&engine, "renderQueue.export", exports(&folder, BOTH));
    started(&engine);
    let asked = Instant::now();
    engine.shut_down();
    assert!(asked.elapsed() < SHUT_DOWN_TIMEOUT, "{:?}", asked.elapsed());
    assert_untouched(&folder, &["clip.gif", "clip.mp4"]);
}

#[test]
fn an_export_stopped_by_the_assistant_keeps_the_earlier_videos() {
    let (engine, folder) = (engine_with_clip(120.0), with_earlier_videos());
    call(&engine, "file.saveAs", json!({"path": folder.path().join("clip.ecproj")}));
    for (format, name) in BOTH {
        call(&engine, "renderQueue.add", json!({"format": format, "output": folder.path().join(name)}));
    }
    let given_up = Arc::new(AtomicBool::new(false));
    let (watched, gives_up) = (engine.clone(), given_up.clone());
    let user = std::thread::spawn(move || {
        started(&watched);
        gives_up.store(true, Ordering::Relaxed);
    });
    let request = Call {
        name: "command_run".into(),
        args: json!({"id": "renderQueue.render", "params": {"wait": true}}),
        undo: None,
        epoch: None,
        stopped: Arc::new(move || given_up.load(Ordering::Relaxed)),
    };
    assert!(matches!(run_blocking(&engine, &request), Err(reason) if reason == STOPPED));
    user.join().unwrap();
    finished(&engine);
    assert_untouched(&folder, &["clip.ecproj", "clip.gif", "clip.mp4"]);
}

#[test]
fn a_finished_export_replaces_the_earlier_videos_and_leaves_nothing_else() {
    let (engine, folder) = (engine_with_clip(0.2), with_earlier_videos());
    call(&engine, "renderQueue.export", exports(&folder, BOTH));
    let list = finished(&engine);
    assert_eq!(list["items"][0]["status"], "Done", "{list}");
    assert!(list["items"][0]["keptOutputs"].is_null(), "{list}");
    assert_eq!(names(&folder), ["clip.gif", "clip.mp4"]);
    assert!(BOTH.iter().all(|(_, name)| std::fs::read(folder.path().join(name)).unwrap() != EARLIER));
}

#[test]
fn files_in_the_way_are_named_before_an_export_or_the_queue_replaces_them() {
    let (engine, folder) = (engine_with_clip(0.2), with_earlier_videos());
    let found = |params: Value| call(&engine, "l8.existingOutputs", params);
    let path = |name: &str| json!(folder.path().join(name));
    let outputs = exports(&folder, &[("h264", "clip.mp4"), ("prores", "new.mov")])["outputs"].clone();
    let comp = call(&engine, "comp.info", json!({}))["id"].clone();
    assert_eq!(found(json!({"comp": comp, "outputs": outputs})), json!({"count": 1, "paths": [path("clip.mp4")]}));
    let jobs = json!([{"comp": comp, "outputs": outputs}, {"comp": comp, "outputs": exports(&folder, &[("gif", "clip.gif")])["outputs"]}]);
    assert_eq!(found(json!({"jobs": jobs})), json!({"count": 2, "paths": [path("clip.mp4"), path("clip.gif")]}));

    assert_eq!(found(json!({})), json!({"count": 0, "paths": []}));
    call(&engine, "renderQueue.add", json!({"format": "gif", "output": path("clip.gif")}));
    assert_eq!(found(json!({})), json!({"count": 1, "paths": [path("clip.gif")]}));

    for frame in [0, 2, 5, 6, 99] {
        std::fs::write(folder.path().join(format!("frame_{frame:05}.png")), EARLIER).unwrap();
    }
    let frames = json!({"comp": comp, "outputs": exports(&folder, &[("png", "frame_[#####].png")])["outputs"]});
    assert_eq!(found(frames.clone()), json!({"count": 3, "paths": [path("frame_00000.png"), path("frame_00002.png"), path("frame_00005.png")]}));
    let mut resumed = frames;
    resumed["settings"] = json!({"skipExisting": true});
    assert_eq!(found(resumed), json!({"count": 0, "paths": []}));
    let video = json!({"comp": comp, "outputs": outputs, "settings": {"skipExisting": true}});
    assert_eq!(found(video)["count"], 1, "only frames are skipped");
    assert_eq!(call(&engine, "renderQueue.list", json!({}))["items"].as_array().unwrap().len(), 1, "asking queues nothing");
}

#[cfg(windows)]
#[test]
fn a_video_open_in_a_player_stays_and_the_list_names_the_new_file() {
    use std::os::windows::fs::OpenOptionsExt;
    let (engine, folder) = (engine_with_clip(0.2), with_earlier_videos());
    let _player = std::fs::OpenOptions::new().read(true).share_mode(1).open(folder.path().join("clip.gif")).unwrap();
    call(&engine, "renderQueue.export", exports(&folder, BOTH));
    let list = finished(&engine);
    let item = &list["items"][0];
    assert_eq!(item["status"], "Done", "{list}");
    let (wanted, path) = (folder.path().join("clip.gif"), folder.path().join("clip_1.gif"));
    assert_eq!(item["keptOutputs"], json!([{"wanted": wanted, "path": path}]));
    assert_eq!(std::fs::read(&wanted).unwrap(), EARLIER);
    assert!(std::fs::read(&path).unwrap().starts_with(b"GIF89a"));
    assert_ne!(std::fs::read(folder.path().join("clip.mp4")).unwrap(), EARLIER);
    assert_eq!(names(&folder), ["clip.gif", "clip.mp4", "clip_1.gif"]);
}
