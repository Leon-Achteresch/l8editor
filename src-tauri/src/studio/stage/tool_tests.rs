use super::*;
use crate::ai::agent::ToolHost;
use crate::studio::host::{OTHER_PROJECT, PLAN_ONLY};
use crate::studio::stage::front::{Front, GROUND, deliver, painted};
use crate::studio::stage::job::{Patience, Problem};
use crate::studio::stage::perform::{NO_ANSWER, SILENT};
use crate::studio::{threads, versions};
use std::time::Duration;

const CODE: &str = "export default async function scene() {\n  const speed = 1;\n  return (t) => {};\n}";
const LOUD: &str = "export default async function scene({ stage }) {\n  stage.sound(() => {});\n  return (t) => {};\n}";

fn near(seen: [u8; 4], wanted: [u8; 3]) -> bool {
    seen.iter().zip(wanted).all(|(a, b)| a.abs_diff(b) <= 6)
}

fn wait_for(front: &Front, seconds: f64) -> (f64, f64) {
    let layer = &front.layers()[0];
    let span = (layer["in"].as_f64().unwrap(), layer["out"].as_f64().unwrap());
    assert!((span.1 - span.0 - seconds).abs() < 0.01, "{span:?}");
    span
}

#[test]
fn a_preview_shows_pictures_and_changes_nothing() {
    let front = Front::new();
    let seen = front.lab.tool("code_scene", json!({"action": "preview", "scene": "Titel", "code": CODE, "duration": 2, "times": [0, 1.5]})).unwrap();
    assert!(seen.image.is_some() && seen.text.contains("„Titel“, 320×180, 2 s, 30 B/s"), "{}", seen.text);
    assert!(seen.text.contains("zeilenweise:\n0\n1.5") && seen.text.contains("Bei 1.5 s:\n- Titel [text] „Frisch“: x 13–50 %") && seen.text.contains("Farbe gesetzt"), "{}", seen.text);
    let job = front.last_job();
    assert_eq!((job.indexes, job.samples, job.fonts.len()), (Some(vec![0, 45]), PREVIEW_SAMPLES, 5));
    assert_eq!((front.lab.undo_steps(), front.layers().len()), (0, 0));
    assert!(!front.lab.videos.path().join("Szenen").exists());
    front.scene("preview", json!({"edits": [{"find": "speed = 1", "replace": "speed = 2"}]})).unwrap();
    assert!(front.last_job().code.contains("speed = 2"), "edits build on a scene that was only previewed");
    assert!(front.scene("read", json!({})).unwrap().contains("Noch nicht eingesetzt.\nCode:\nexport default"));
    assert_eq!(front.lab.tool("code_scene", json!({"action": "read"})).unwrap().text, "Code-Szenen: Titel.");
}

#[test]
fn a_render_becomes_a_layer_in_one_undo_step() {
    let front = Front::new();
    front.lab.call("layer.newText", json!({"text": "Oben"}));
    let made = front.scene("render", json!({"code": CODE, "duration": 2, "start": 1})).unwrap();
    assert!(made.contains("ohne Ton") && made.contains("in „Film“, 1–3 s"), "{made}");
    let layers = front.layers();
    assert_eq!(layers.iter().map(|layer| layer["name"].as_str().unwrap()).collect::<Vec<_>>(), ["Oben", "Titel"], "a full scene lies below the titles");
    assert!(near(front.lab.pixel(2.0, 200, 150), GROUND), "{:?}", front.lab.pixel(2.0, 200, 150));
    let files = front.files();
    assert_eq!(files.len(), 2, "{files:?}");
    let folder = front.lab.videos.path();
    let sizes: u64 = files.iter().map(|name| std::fs::metadata(folder.join("Szenen/Titel").join(name)).unwrap().len()).sum();
    assert_eq!(store::bytes_in(folder), sizes);
    assert!(files[0].ends_with(".json") && files[1].ends_with(".mp4") && files[0][..HASH_CHARS] == files[1][..HASH_CHARS]);
    assert!(front.lab.events.lock().unwrap().iter().any(|event| matches!(event, crate::ai::turn_log::TurnEvent::Progress { text, .. } if text == RENDERING)));
    assert_eq!(front.lab.undo_steps(), 1);
    let project = front.lab.engine.with(|backend| backend.session().unwrap().project.clone()).unwrap().recv().unwrap();
    let item = used(&project, "titel").unwrap().films[0];
    let layout = store::layout_at(&project, item, 0.6).unwrap();
    assert_eq!((layout.width, layout.time, layout.objects.len(), layout.objects[0].text.as_deref()), (320, 8.0 / 15.0, 1, Some("Frisch")));
    front.lab.call("edit.undo", json!({}));
    assert_eq!(front.layers().len(), 1);
    assert_eq!(front.files().len(), 2, "undo keeps the files for redo");
}

#[test]
fn a_new_render_replaces_only_the_source() {
    let front = Front::new();
    front.scene("render", json!({"code": CODE, "duration": 2, "start": 1})).unwrap();
    let layer = front.layers()[0]["id"].clone();
    front.lab.call("prop.set", json!({"layer": layer, "path": "transform/position", "value": [100, 60]}));
    front.lab.call("layer.addItem", json!({"item": "Titel", "time": 3, "out": 4}));
    let before = front.sources();
    front.scene("render", json!({"edits": [{"find": "speed = 1", "replace": "speed = 3"}], "duration": 3})).unwrap();
    let after = front.sources();
    assert!(before != after && after.len() == 1 && std::path::Path::new(&before[0]).is_file(), "the older file stays");
    let info = |id: &Value| front.layers().into_iter().find(|layer| layer["id"] == *id).unwrap();
    assert_eq!((info(&layer)["in"].as_f64(), info(&layer)["out"].as_f64()), (Some(1.0), Some(4.0)), "it ended with the scene and still does");
    let trimmed = front.layers().into_iter().find(|other| other["id"] != layer).unwrap();
    assert_eq!((trimmed["in"].as_f64(), trimmed["out"].as_f64()), (Some(3.0), Some(4.0)), "a trimmed layer keeps its end");
    let place = front.lab.call("prop.get", json!({"layer": layer, "path": "transform/position"}));
    assert_eq!((place["value"][0].as_f64(), place["value"][1].as_f64()), (Some(100.0), Some(60.0)));
    front.lab.call("edit.undo", json!({}));
    assert_eq!(front.sources(), before);
    front.scene("preview", json!({"count": 1})).unwrap();
    assert!(front.last_job().code.contains("speed = 1"), "after undo the scene in the project counts, not the newer draft");
}

#[test]
fn a_restored_version_brings_its_own_file_and_code() {
    let front = Front::new();
    let (engine, root) = (&front.lab.engine, front.lab.root());
    front.scene("render", json!({"code": CODE, "duration": 1})).unwrap();
    let first = versions::create(engine, &root, "chat", 2).unwrap().unwrap();
    let before = front.sources();
    front.scene("render", json!({"code": CODE.replace("speed = 1", "speed = 9")})).unwrap();
    versions::create(engine, &root, "chat", 4).unwrap().unwrap();
    assert_ne!(front.sources(), before);
    versions::restore(engine, &root, "chat", &first.id).unwrap();
    assert_eq!(front.sources().iter().map(|path| path.replace('\\', "/")).collect::<Vec<_>>(), before.iter().map(|path| path.replace('\\', "/")).collect::<Vec<_>>());
    assert!(versions::list(&threads::folder(&root, "chat").unwrap()).unwrap().len() >= 2);
    front.scene("preview", json!({"count": 1})).unwrap();
    assert!(front.last_job().code.contains("speed = 1"));
}

#[test]
fn an_unchanged_scene_is_not_rendered_twice_and_can_be_moved() {
    let front = Front::new();
    front.scene("render", json!({"code": CODE, "duration": 1})).unwrap();
    let again = front.scene("render", json!({"start": 2.5})).unwrap();
    assert!(again.contains("schon gerechnet") && again.contains("2.5–3.5 s"), "{again}");
    assert_eq!((front.jobs.lock().unwrap().len(), front.layers().len(), front.lab.undo_steps()), (1, 1, 1));
    front.scene("render", json!({"quality": "schnell"})).unwrap();
    assert_eq!((front.last_job().samples, wait_for(&front, 1.0)), (FAST_SAMPLES, (2.5, 3.5)));
}

#[test]
fn sound_travels_with_the_picture_and_goes_with_it() {
    let front = Front::new();
    let made = front.scene("render", json!({"code": LOUD, "duration": 1, "start": 1})).unwrap();
    assert!(made.contains("mit Ton"), "{made}");
    assert_eq!((front.layers().len(), front.files().len()), (2, 3));
    let sound = front.layers().into_iter().find(|layer| layer["name"] == "Titel Ton").unwrap();
    assert_eq!((sound["in"].as_f64(), sound["out"].as_f64()), (Some(1.0), Some(2.0)));
    let film = front.layers()[0]["id"].clone();
    front.lab.call("layer.timing", json!({"layers": [film], "delta": 1}));
    assert!(front.layers().iter().all(|layer| layer["in"] == 2.0), "both move together");
    front.scene("render", json!({"start": 3})).unwrap();
    assert!(front.layers().iter().all(|layer| layer["in"] == 3.0));
    front.scene("render", json!({"code": CODE})).unwrap();
    assert_eq!((front.layers().len(), front.sources().len()), (1, 1), "without sound the old one goes");
    front.scene("render", json!({"code": LOUD})).unwrap();
    assert!(front.layers().len() == 2 && front.layers().iter().all(|layer| layer["in"] == 3.0));
}

#[test]
fn only_sound_is_an_audio_layer_that_later_renders_replace() {
    let front = Front::new();
    assert_eq!(front.scene("render", json!({"code": CODE, "duration": 2, "only": "sound"})).unwrap_err(), NO_SOUND);
    assert!(!front.lab.videos.path().join("Szenen").exists());
    let made = front.scene("render", json!({"code": LOUD, "duration": 2, "only": "sound"})).unwrap();
    assert!(made.contains("nur Ton"), "{made}");
    assert_eq!(front.last_job().indexes, Some(vec![]));
    assert_eq!((front.layers().len(), front.files().iter().filter(|name| name.ends_with(".wav")).count()), (1, 1));
    let before = front.sources();
    front.scene("render", json!({"duration": 4, "only": "sound"})).unwrap();
    assert!(front.sources().len() == 1 && front.sources() != before);
    wait_for(&front, 4.0);
    assert!(front.scene("render", json!({"only": "bild"})).unwrap_err().contains("sound"));
}

#[test]
fn a_transparent_scene_lies_on_top_and_shows_what_is_below() {
    let front = Front::new();
    front.lab.call("layer.newSolid", json!({"color": "#0000ff"}));
    front.scene("render", json!({"code": CODE, "duration": 1, "transparent": true})).unwrap();
    assert_eq!(front.layers()[0]["name"], "Titel");
    assert!(front.files().iter().any(|name| name.ends_with(".mov")));
    assert!(near(front.lab.pixel(0.0, 250, 150), [0, 0, 255]) && near(front.lab.pixel(0.0, 20, 20), [250, 250, 250]));
}

#[test]
fn a_smaller_scene_keeps_its_size_and_its_centre() {
    let front = Front::new();
    front.scene("render", json!({"code": CODE, "duration": 1, "width": 101, "height": 60})).unwrap();
    assert_eq!((front.last_job().width, front.last_job().height), (102, 60));
    front.scene("render", json!({"width": 200, "height": 100})).unwrap();
    assert!(near(front.lab.pixel(0.5, 250, 130), GROUND) && !near(front.lab.pixel(0.5, 300, 90), GROUND));
}

#[test]
fn an_error_in_the_scene_names_the_line_and_leaves_nothing() {
    let front = Front::new();
    front.plays(|job, spec| async move {
        let size = (spec.width, spec.height);
        assert!(job.frame(0, size, &painted(&spec, 0, size)).await.unwrap());
        job.done(Some(Problem { message: "titel is not defined".into(), line: Some(2) }), vec!["bis hier".into()]);
    });
    let error = front.scene("render", json!({"code": CODE, "duration": 1})).unwrap_err();
    assert!(error.contains("Zeile 2: titel is not defined\n2 | const speed = 1;") && error.contains("bis hier"), "{error}");
    assert!(!front.lab.videos.path().join("Szenen").exists(), "the unfinished film is gone before the AI hears of the error");
    assert_eq!((front.layers().len(), front.lab.undo_steps()), (0, 0));
    front.plays(deliver);
    front.scene("render", json!({"edits": [{"find": "speed", "replace": "tempo"}]})).unwrap();
}

#[test]
fn a_silent_scene_and_a_missing_window_end_the_job() {
    let short = |answer: u64, silence: u64| Patience { answer: Duration::from_millis(answer), silence: Duration::from_millis(silence) };
    let front = Front::patient(short(5_000, 400));
    front.plays(|_, _| std::future::pending());
    assert_eq!(front.scene("preview", json!({"code": CODE, "duration": 1})).unwrap_err(), SILENT);
    front.wait_until("the frame is closed", || front.cancelled.lock().unwrap().len() == 1);
    let front = Front::patient(short(400, 5_000));
    let mut stage = crate::studio::stage::job::Stage::default();
    stage.patience = short(400, 5_000);
    stage.connect(|_, _| Ok(()));
    let mut lab = front.lab;
    lab.studio.stage = std::sync::Arc::new(stage);
    let call = json!({"action": "preview", "scene": "Titel", "code": CODE, "duration": 1});
    assert_eq!(lab.tool("code_scene", call.clone()).unwrap_err(), NO_ANSWER);
    lab.studio.stage = std::sync::Arc::default();
    assert_eq!(lab.tool("code_scene", call).unwrap_err(), NO_ANSWER, "without any window it says so at once");
}

#[test]
fn a_stopped_answer_closes_the_frame_and_leaves_nothing() {
    let front = Front::new();
    front.plays(|job, spec| async move {
        let size = (spec.width, spec.height);
        for index in 0..5 {
            assert!(job.frame(index, size, &painted(&spec, index, size)).await.unwrap());
        }
        std::future::pending::<()>().await;
    });
    let call = json!({"action": "render", "scene": "Titel", "code": CODE, "duration": 1});
    let ended = front.lab.host(async |host| tokio::time::timeout(Duration::from_secs(4), host.run("code_scene", &call)).await.is_ok());
    assert!(!ended);
    let id = front.last_job().id;
    assert_eq!(*front.cancelled.lock().unwrap(), std::slice::from_ref(&id));
    assert!(front.lab.studio.stage.job(&id).is_err());
    front.wait_until("the unfinished film is deleted", || !front.lab.videos.path().join("Szenen").exists());
    front.plays(deliver);
    front.scene("render", json!({})).unwrap();
}

#[test]
fn a_project_switched_during_the_job_is_left_alone() {
    let front = Front::new();
    let engine = front.lab.engine.clone();
    front.plays(move |job, spec| {
        let engine = engine.clone();
        async move {
            tauri::async_runtime::spawn_blocking(move || engine.call("file.newProject".into(), json!({})).unwrap()).await.unwrap();
            deliver(job, spec).await;
        }
    });
    let error = front.scene("render", json!({"code": CODE, "duration": 1})).unwrap_err();
    assert_eq!(error, OTHER_PROJECT);
    front.wait_until("nothing stays in the old project", || !front.lab.videos.path().join("Szenen").exists());
}

#[test]
fn a_plan_may_look_but_not_render() {
    let mut front = Front::new();
    front.lab.turn.plan = true;
    front.scene("preview", json!({"code": CODE, "duration": 1})).unwrap();
    front.scene("read", json!({})).unwrap();
    assert!(front.scene("guide", json!({})).is_ok() && front.scene("guide", json!({"example": "logo"})).is_ok());
    assert!(front.scene("guide", json!({"example": "x"})).unwrap_err().contains("titel, app, produkt, daten, logo"));
    assert_eq!(front.scene("render", json!({})).unwrap_err(), PLAN_ONLY);
    assert_eq!(front.lab.undo_steps(), 0);
}

#[test]
fn impossible_requests_say_what_to_change() {
    let front = Front::new();
    let error = |input: Value| front.scene("preview", input).unwrap_err();
    assert!(error(json!({})).contains("code fehlt"));
    assert!(error(json!({"code": CODE, "duration": 2, "times": [3]})).contains("2 s lang"));
    assert!(error(json!({"code": CODE, "duration": 2, "comp": "Nirgends"})).contains("gibt es nicht"));
    assert!(error(json!({"code": CODE, "duration": 2, "media": {"logo": 999}})).contains("999"));
    assert!(error(json!({"code": CODE, "duration": 2, "fonts": ["Gibt Es Nicht 42:700"], "media": {}})).contains("Ähnlich:"));
    assert!(front.scene("render", json!({"start": -1})).unwrap_err().contains("start"));
    assert!(front.lab.tool("code_scene", json!({"action": "loeschen"})).unwrap_err().contains("guide, preview, read, render"));
    assert!(front.jobs.lock().unwrap().is_empty());
}

fn filmed(front: &Front) -> Value {
    let folder = front.lab.videos.path();
    let (pattern, clip) = (folder.join("Muster.png"), folder.join("Schwenk.mp4"));
    let shade = |x: u32, y: u32| (((x / 14).wrapping_mul(73) ^ (y / 14).wrapping_mul(151)).wrapping_mul(2_654_435_761) >> 24) as u8;
    image::RgbImage::from_fn(640, 360, |x, y| image::Rgb([shade(x, y); 3])).save(&pattern).unwrap();
    let mut backend = l8engine_automation::Backend::headless(l8engine_host::session());
    let mut run = |command: &str, input: Value| backend.exec(command, input).unwrap();
    run("comp.new", json!({"name": "Schwenk", "width": 320, "height": 180, "duration": 2, "frameRate": 30}));
    let item = run("file.import", json!({"paths": [pattern]}))["items"][0].clone();
    let layer = run("layer.addItem", json!({"item": item, "time": 0}))["layer"].clone();
    for (time, position) in [(0, [120, 80]), (2, [200, 100])] {
        run("prop.addKey", json!({"layer": layer, "path": "transform/position", "value": position, "time": time}));
    }
    run("renderQueue.export", json!({"outputs": [{"format": "h264", "output": clip}], "wait": true}));
    front.lab.call("file.import", json!({"paths": [clip]}))["items"][0].clone()
}

#[test]
fn a_camera_seen_in_a_preview_is_the_one_in_the_video_even_after_a_restart() {
    let front = Front::new();
    let item = filmed(&front);
    let wish = json!({"item": item, "from": 0.5});
    front.lab.tool("space", json!({"item": item, "track": true})).unwrap();
    front.scene("preview", json!({"code": CODE, "duration": 1, "times": [0], "transparent": true, "camera": wish})).unwrap();
    let seen = front.last_job().camera.unwrap();
    crate::studio::space::camera::forget_solved();
    let told = front.scene("preview", json!({"times": [0]})).unwrap();
    assert!(front.last_job().camera.unwrap() == seen && !told.contains("neu gelöst"), "{told}");
    crate::studio::space::camera::forget_solved();
    front.scene("render", json!({})).unwrap();
    assert!(front.last_job().camera.unwrap() == seen, "the first render uses what the preview showed");
    let count = front.jobs.lock().unwrap().len();
    crate::studio::space::camera::forget_solved();
    assert!(front.scene("render", json!({})).unwrap().contains("schon gerechnet"));
    assert_eq!(front.jobs.lock().unwrap().len(), count);
    let told = front.scene("preview", json!({"times": [0], "camera": {"item": item, "from": 0.25}})).unwrap();
    assert!(front.last_job().camera.unwrap() != seen && told.contains("neu gelöst"), "{told}");
}

#[test]
fn a_scene_takes_over_the_camera_of_a_video() {
    let front = Front::new();
    let item = filmed(&front);
    front.scene("preview", json!({"code": CODE, "duration": 1, "times": [0], "transparent": true, "camera": {"item": item, "from": 0.5}})).unwrap();
    let camera = front.last_job().camera.unwrap();
    assert_eq!((camera.fov.len(), camera.position.len(), camera.quaternion.len()), (30, 30, 30));
    let still = front.lab.call("file.import", json!({"paths": [front.lab.videos.path().join("Muster.png")]}))["items"][0].clone();
    let error = front.scene("preview", json!({"code": CODE, "duration": 1, "times": [0], "camera": {"item": still}})).unwrap_err();
    assert!(error.contains("nur bei Videos"), "{error}");
}

#[test]
fn a_used_camera_survives_a_restart() {
    let front = Front::new();
    let item = filmed(&front);
    let wish = json!({"item": item, "from": 0.5});
    front.lab.tool("space", json!({"item": item, "track": true})).unwrap();
    front.scene("render", json!({"code": CODE, "duration": 1, "transparent": true, "camera": wish})).unwrap();
    let used = front.last_job().camera.unwrap();
    crate::studio::space::camera::forget_solved();
    let told = front.scene("render", json!({"edits": [{"find": "speed = 1", "replace": "speed = 2"}]})).unwrap();
    assert!(front.last_job().camera.unwrap() == used && !told.contains("neu gelöst"), "{told}");
    front.scene("render", json!({"duration": 0.5})).unwrap();
    assert_eq!(front.last_job().camera.unwrap().position, used.position[..15]);
    front.scene("preview", json!({"duration": 1, "times": [0]})).unwrap();
    assert!(front.last_job().camera.unwrap() == used, "a shorter version in between forgets nothing");
    let other = json!({"action": "preview", "scene": "Andere", "code": CODE, "duration": 1, "times": [0], "camera": wish});
    front.lab.tool("code_scene", other).unwrap();
    assert!(front.last_job().camera.unwrap() != used, "without the kept camera the object would jump");
    let told = front.scene("preview", json!({"times": [0], "camera": {"item": item, "from": 0.25}})).unwrap();
    assert!(told.contains("neu gelöst"), "{told}");
    front.scene("preview", json!({"times": [0], "clear": ["camera"]})).unwrap();
    assert!(front.last_job().camera.is_none());
}

fn guarded(front: &Front, guard: impl Fn() -> Result<(), String> + Send + Sync + 'static) {
    front.lab.engine.with(|backend| backend.session().unwrap().edit_guard = Some(std::sync::Arc::new(move |_, _| guard()))).unwrap().recv().unwrap();
}

fn fails_at(front: &Front, edit: usize) {
    let count = std::sync::atomic::AtomicUsize::new(0);
    guarded(front, move || if count.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1 == edit { Err("Nein".into()) } else { Ok(()) });
}

#[test]
fn a_stop_while_the_engine_places_the_scene_keeps_its_files() {
    let front = Front::new();
    let placing = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let begun = placing.clone();
    guarded(&front, move || {
        begun.store(true, std::sync::atomic::Ordering::Relaxed);
        std::thread::sleep(Duration::from_millis(300));
        Ok(())
    });
    let call = json!({"action": "render", "scene": "Titel", "code": CODE, "duration": 1});
    front.lab.host(async |host| {
        let stop = async {
            while !placing.load(std::sync::atomic::Ordering::Relaxed) {
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
        };
        tokio::select! {
            _ = host.run("code_scene", &call) => panic!("the stop came too late"),
            () = stop => {}
        }
    });
    assert_eq!((front.layers().len(), front.files().len()), (1, 2));
    assert!(std::path::Path::new(&front.sources()[0]).is_file());
}

#[test]
fn a_placement_that_fails_halfway_changes_nothing() {
    let front = Front::new();
    fails_at(&front, 2);
    assert!(front.scene("render", json!({"code": CODE, "duration": 1})).unwrap_err().contains("Nein"));
    assert_eq!((front.sources().len(), front.layers().len(), front.lab.undo_steps()), (0, 0, 0));
    assert!(!front.lab.videos.path().join("Szenen").exists());
    front.scene("render", json!({"code": CODE, "duration": 1})).unwrap();
    let before = (front.sources(), front.layers());
    fails_at(&front, 2);
    assert!(front.scene("render", json!({"duration": 2})).is_err());
    assert_eq!((front.sources(), front.layers()), before);
    assert!(std::path::Path::new(&before.0[0]).is_file() && front.files().len() == 2);
}

#[test]
fn a_locked_draft_file_does_not_hide_the_placed_scene() {
    let front = Front::new();
    let drafts = threads::folder(&front.lab.root(), "chat").unwrap().join("scenes.json");
    let blocked = drafts.clone();
    front.plays(move |job, spec| {
        let blocked = blocked.clone();
        async move {
            std::fs::remove_file(&blocked).unwrap();
            std::fs::create_dir(&blocked).unwrap();
            deliver(job, spec).await;
        }
    });
    let told = front.scene("render", json!({"code": CODE, "duration": 1})).unwrap();
    assert!(told.contains("Eingesetzt: Ebene") && told.contains(NOT_KEPT), "{told}");
    assert_eq!(front.layers().len(), 1);
    std::fs::remove_dir(&drafts).unwrap();
    assert!(front.scene("read", json!({})).unwrap().contains("speed = 1"), "the code comes from the placed scene");
}
