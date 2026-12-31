use super::desk::{CLAIMED, CLOSING};
use super::*;
use crate::ai::profiles::Endpoint;
use crate::ai::provider::{Block, Role};
use crate::ai::test_server::{Say, serve_by};
use crate::studio::lab::Lab;
use crate::studio::stage::front::{Front, deliver};
use crate::studio::types::{Thread, ThreadMeta};
use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

type Shown = Mutex<Vec<BackgroundEvent>>;

fn said(text: &str) -> Message {
    Message { role: Role::User, content: vec![Block::Text { text: text.into() }] }
}

fn chat(lab: &Lab, id: &str, project: &Path) -> StudioTurn {
    let meta = ThreadMeta { id: id.into(), project: Some(project.to_string_lossy().into_owned()), ..ThreadMeta::default() };
    threads::save(&lab.root(), Thread { meta, ..Thread::default() }).unwrap();
    StudioTurn { thread: id.into(), place: Place::Background, ..lab.turn.clone() }
}

fn other(lab: &Lab, name: &str) -> PathBuf {
    let folder = lab.videos.path().join(name);
    std::fs::create_dir_all(&folder).unwrap();
    let path = folder.join(format!("{name}.ecproj"));
    lab.call("file.save", json!({}));
    lab.call("file.newProject", json!({}));
    lab.comp(name, 320, 180, 2.0);
    lab.call("file.saveAs", json!({"path": path}));
    lab.call("file.open", json!({"path": lab.project()}));
    path
}

fn answers(body: &Value) -> usize {
    body["messages"].as_array().unwrap().iter().filter(|message| message["role"] == "assistant").count()
}

fn builder() -> Endpoint {
    serve_by(|body| if answers(body) == 0 { Say::Call("command_run", json!({"id": "layer.newText", "params": {"text": "Dahinter"}})) } else { Say::Text("Fertig.") })
}

async fn behind(lab: &Lab, requests: &AiRequests, id: &str, turn: &StudioTurn, endpoint: Endpoint, show: &(dyn Fn(BackgroundEvent) + Sync)) -> Result<AgentTurn, String> {
    let confirmations = Confirmations::default();
    let office = Office { main: &lab.engine, studio: &lab.studio, folder: lab.config.path(), requests, confirmations: &confirmations, announce: &|_| Err("Kein Fenster".into()), tell: &|_| {}, show, emit: &|_| {} };
    office.answer(id, async { Ok(Brain::Api(endpoint)) }, "m", turn, vec![said("Bau das")]).await
}

fn run(lab: &Lab, turn: &StudioTurn, endpoint: Endpoint, shown: &Shown) -> Result<AgentTurn, String> {
    tauri::async_runtime::block_on(behind(lab, &AiRequests::default(), "a", turn, endpoint, &|event| shown.lock().unwrap().push(event)))
}

fn states(shown: &Shown) -> Vec<State> {
    shown.lock().unwrap().iter().map(|event| event.state).collect()
}

fn text_of(path: &Path) -> String {
    std::fs::read_to_string(path).unwrap()
}

fn cut_short(lab: &Lab, thread: &str) {
    let folder = threads::folder(&lab.root(), thread).unwrap();
    let file = folder.join("background.json");
    let mut mark: Value = serde_json::from_str(&text_of(&file)).unwrap();
    mark["run"] = json!("früher");
    std::fs::write(file, mark.to_string()).unwrap();
}

#[test]
fn another_chat_works_while_the_open_project_stays_untouched() {
    let lab = Lab::new();
    lab.comp("Vorn", 320, 180, 1.0);
    let project = other(&lab, "Zweit");
    lab.studio.guard(&lab.engine).unwrap();
    let turn = chat(&lab, "zweit", &project);
    let (shown, tried) = (Shown::default(), Mutex::new(Vec::new()));
    let watch = |event: BackgroundEvent| {
        if event.state == State::Running {
            for command in ["file.open", "file.saveAs", "file.saveCopy", "file.saveCopyAsXml"] {
                tried.lock().unwrap().push(lab.engine.call(command.into(), json!({"path": project})).unwrap_err());
            }
            assert_eq!(lab.studio.desk.capacity().running, 1);
        }
        shown.lock().unwrap().push(event);
    };
    let turned = tauri::async_runtime::block_on(behind(&lab, &AiRequests::default(), "a", &turn, builder(), &watch)).unwrap();
    assert_eq!((turned.error, turned.undoable), (None, false));
    let made = turned.background.unwrap();
    let version = made.version.unwrap();
    assert_eq!((made.problem, version.end, made.asked), (None, 4, said("Bau das")));
    assert_eq!(states(&shown), [State::Opening, State::Running, State::Saving, State::Done]);
    assert!(tried.lock().unwrap().iter().all(|error| error.contains(CLAIMED)), "{tried:?}");
    assert!(text_of(&project).contains("Dahinter") && lab.undo_steps() == 0);
    assert_eq!(lab.call("project.summary", json!({}))["path"], json!(lab.project()));
    assert_eq!(threads::load(&lab.root(), "zweit").unwrap().versions.len(), 2, "the untouched state and the answer");
    lab.call("file.open", json!({"path": project}));
    assert_eq!(run(&lab, &turn, builder(), &Shown::default()).unwrap_err(), PROJECT_BUSY, "the open project never gets a second engine");
}

#[test]
fn stopping_keeps_what_was_built_and_stopping_early_changes_nothing() {
    let lab = Lab::new();
    let project = other(&lab, "Zweit");
    let turn = chat(&lab, "zweit", &project);
    let before = text_of(&project);
    let requests = AiRequests::default();
    let stop_once = |after_building: bool| {
        let built = Arc::new(AtomicBool::new(!after_building));
        let seen = built.clone();
        let endpoint = serve_by(move |body| {
            if answers(body) == 0 {
                return Say::Call("command_run", json!({"id": "layer.newText", "params": {"text": "Dahinter"}}));
            }
            seen.store(true, Ordering::SeqCst);
            Say::Nothing
        });
        tauri::async_runtime::block_on(async {
            let stop = async {
                while !built.load(Ordering::SeqCst) {
                    tokio::time::sleep(Duration::from_millis(5)).await;
                }
                while !requests.cancel("a") {
                    tokio::task::yield_now().await;
                }
                std::future::pending().await
            };
            tokio::select! {
                biased;
                turned = behind(&lab, &requests, "a", &turn, endpoint, &|_| {}) => turned,
                turned = stop => turned,
            }
        })
    };
    assert_eq!(stop_once(false).unwrap_err(), CANCELLED);
    assert_eq!(text_of(&project), before);
    let stopped = stop_once(true).unwrap();
    assert_eq!(stopped.error.as_deref(), Some(CANCELLED));
    assert!(stopped.background.unwrap().version.is_some() && text_of(&project).contains("Dahinter"));
}

#[test]
fn ending_the_app_saves_nothing_half_and_brings_the_question_back() {
    let lab = Lab::new();
    let project = other(&lab, "Zweit");
    let turn = chat(&lab, "zweit", &project);
    let before = text_of(&project);
    let asked = Thread { queue: vec![json!({"id": "q", "state": "running", "text": "Bau das"})], ..threads::load(&lab.root(), "zweit").unwrap() };
    let show = |event: BackgroundEvent| {
        if event.state == State::Running {
            let mut asked = asked.clone();
            asked.transcript.messages = vec![said("Bau das")];
            threads::save(&lab.root(), asked).unwrap();
        }
        if event.state == State::Saving {
            lab.studio.desk.close();
        }
    };
    let ended = tauri::async_runtime::block_on(behind(&lab, &AiRequests::default(), "a", &turn, builder(), &show)).unwrap();
    assert_eq!(ended.background.unwrap().problem.as_deref(), Some(CLOSING));
    assert_eq!(text_of(&project), before);
    cut_short(&lab, "zweit");
    let back = threads::load(&lab.root(), "zweit").unwrap();
    assert_eq!((back.transcript.messages.len(), &back.queue[0]["state"]), (0, &json!("stopped")));
    assert_eq!(threads::load(&lab.root(), "zweit").unwrap(), back);
}

#[test]
fn a_locked_project_file_never_costs_the_answer() {
    let lab = Lab::new();
    let project = other(&lab, "Zweit");
    let turn = chat(&lab, "zweit", &project);
    let before = text_of(&project);
    let answer = |stays_locked: bool| {
        let show = |event: BackgroundEvent| {
            if event.state == State::Saving {
                std::fs::remove_file(&project).unwrap();
                std::fs::create_dir(&project).unwrap();
                let locked = project.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(600));
                    if !stays_locked {
                        std::fs::remove_dir(locked).unwrap();
                    }
                });
            }
        };
        tauri::async_runtime::block_on(behind(&lab, &AiRequests::default(), "a", &turn, builder(), &show)).unwrap().background.unwrap()
    };
    let late = answer(false);
    assert!(late.problem.is_none() && late.version.is_some() && text_of(&project).contains("Dahinter"), "{:?}", late.problem);
    std::fs::write(&project, &before).unwrap();
    let kept = answer(true);
    let version = kept.version.unwrap();
    assert!(kept.problem.unwrap().contains(&format!("als Version {} in diesem Chat", version.number)));
    std::fs::remove_dir(&project).unwrap();
    std::fs::write(&project, &before).unwrap();
    lab.call("file.open", json!({"path": project}));
    versions::restore(&lab.engine, &lab.root(), "zweit", &version.id).unwrap();
    assert!(text_of(&project).contains("Dahinter"));
}

#[test]
fn quitting_while_the_work_is_saved_never_builds_it_twice() {
    let lab = Lab::new();
    let project = other(&lab, "Zweit");
    let turn = chat(&lab, "zweit", &project);
    let show = |event: BackgroundEvent| {
        if event.state == State::Saving {
            let (studio, (holds, held)) = (lab.studio.clone(), std::sync::mpsc::channel());
            std::thread::spawn(move || {
                studio.alone("zweit", || {
                    holds.send(()).unwrap();
                    std::thread::sleep(Duration::from_secs(1));
                    let desk = studio.desk.clone();
                    std::thread::spawn(move || desk.close());
                    while !studio.desk.is_closing() {
                        std::thread::sleep(Duration::from_millis(5));
                    }
                });
            });
            held.recv().unwrap();
        }
    };
    let ended = tauri::async_runtime::block_on(behind(&lab, &AiRequests::default(), "a", &turn, builder(), &show)).unwrap().background.unwrap();
    assert!(ended.problem.is_none() && ended.version.is_some() && text_of(&project).contains("Dahinter"), "{:?}", ended.problem);
    assert!(!threads::folder(&lab.root(), "zweit").unwrap().join("background.json").exists(), "the question is answered");
}

#[test]
fn dropped_files_reach_the_project_at_the_end_even_from_a_subagent() {
    let lab = Lab::new();
    let clip = crate::reference::clip_tests::sliding_square(64, 36, 0.5, "h264");
    let file = lab.videos.path().join("Clip.mp4");
    std::fs::copy(&clip.path, &file).unwrap();
    let files = vec![file.to_string_lossy().into_owned()];
    let project = other(&lab, "Zweit");
    let before = text_of(&project);
    let turn = StudioTurn { files: files.clone(), ..chat(&lab, "zweit", &project) };
    let (meanwhile, watched) = (std::sync::Arc::new(Mutex::new(String::new())), project.clone());
    let seen = meanwhile.clone();
    let endpoint = serve_by(move |body| {
        if answers(body) == 0 {
            return Say::Call("command_run", json!({"id": "layer.newText", "params": {"text": "Dahinter"}}));
        }
        *seen.lock().unwrap() = text_of(&watched);
        Say::Text("Fertig.")
    });
    assert_eq!(run(&lab, &turn, endpoint, &Shown::default()).unwrap().background.unwrap().problem, None);
    assert!(*meanwhile.lock().unwrap() == before, "a crash now leaves the project as it was");
    assert!(text_of(&project).contains("Clip.mp4") && text_of(&project).contains("Dahinter"));
    let versions = threads::load(&lab.root(), "zweit").unwrap().versions;
    let original = threads::folder(&lab.root(), "zweit").unwrap().join("versions").join(format!("{}.ecproj", versions[0].id));
    assert!(versions.len() == 2 && text_of(&original) == before);
    let project = other(&lab, "Dritt");
    let parent = Some(crate::studio::types::Parent { thread: "zweit".into(), call: "a".into() });
    let meta = ThreadMeta { id: "kind".into(), project: Some(project.to_string_lossy().into_owned()), parent, ..ThreadMeta::default() };
    threads::save(&lab.root(), Thread { meta, ..Thread::default() }).unwrap();
    let turn = StudioTurn { files, thread: "kind".into(), ..turn };
    let made = run(&lab, &turn, serve_by(|_| Say::Text("Gesehen.")), &Shown::default()).unwrap().background.unwrap();
    assert_eq!((made.version, made.problem), (None, None));
    assert!(text_of(&project).contains("Clip.mp4"), "the number in a handed over scene stays right");
}

#[test]
fn a_new_video_starts_behind_with_its_files() {
    let lab = Lab::new();
    let folder = lab.videos.path().join("Neu");
    std::fs::create_dir_all(&folder).unwrap();
    let clip = crate::reference::clip_tests::sliding_square(64, 36, 0.5, "h264");
    let file = lab.videos.path().join("Clip.mp4");
    std::fs::copy(&clip.path, &file).unwrap();
    let project = folder.join("Neu.ecproj");
    let turn = StudioTurn { files: vec![file.to_string_lossy().into_owned()], ..chat(&lab, "neu", &project) };
    let endpoint = serve_by(|body| match answers(body) {
        0 => Say::Call("command_run", json!({"id": "comp.new", "params": {"name": "Film", "width": 320, "height": 180, "frameRate": 30, "duration": 1}})),
        _ => Say::Text("Fertig."),
    });
    let turned = run(&lab, &turn, endpoint.clone(), &Shown::default()).unwrap();
    let made = turned.background.unwrap();
    assert!(matches!(&made.asked.content[0], Block::Text { text } if text.starts_with("Studio-Kontext:") && text.contains("Clip.mp4") && text.contains("\"kind\":\"video\"")), "{:?}", made.asked);
    assert!(project.is_file() && made.version.is_some());
    let broken = lab.videos.path().join("kaputt.mp4");
    std::fs::write(&broken, "nichts").unwrap();
    let shown = Shown::default();
    let error = run(&lab, &StudioTurn { files: vec![broken.to_string_lossy().into_owned()], ..turn.clone() }, endpoint.clone(), &shown).unwrap_err();
    assert!(error.contains("„kaputt.mp4“ ist beschädigt"), "{error}");
    assert_eq!(states(&shown), [State::Opening, State::Failed]);
    std::fs::remove_file(&project).unwrap();
    assert!(run(&lab, &turn, endpoint, &Shown::default()).unwrap_err().contains("nicht mehr da"), "a lost project is never replaced by an empty one");
}

#[test]
fn scenes_of_several_chats_are_drawn_one_after_the_other() {
    let front = Front::new();
    let lab = &front.lab;
    let (drawing, most) = (Arc::new(AtomicUsize::new(0)), Arc::new(AtomicUsize::new(0)));
    let (now, peak) = (drawing.clone(), most.clone());
    front.plays(move |job, spec| {
        let (now, peak) = (now.clone(), peak.clone());
        async move {
            peak.fetch_max(now.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
            tokio::time::sleep(Duration::from_millis(200)).await;
            now.fetch_sub(1, Ordering::SeqCst);
            deliver(job, spec).await;
        }
    });
    let turns = ["Eins", "Zwei"].map(|name| chat(lab, name, &other(lab, name)));
    let endpoint = serve_by(|body| match answers(body) {
        0 | 1 => Say::Call("code_scene", json!({"action": "preview", "scene": "Titel", "code": "export default async function scene() {}", "duration": 1, "count": 1})),
        _ => Say::Text("Gesehen."),
    });
    let requests = AiRequests::default();
    let (one, two) = tauri::async_runtime::block_on(async { tokio::join!(behind(lab, &requests, "a", &turns[0], endpoint.clone(), &|_| {}), behind(lab, &requests, "b", &turns[1], endpoint.clone(), &|_| {})) });
    for turned in [one.unwrap(), two.unwrap()] {
        let failed = turned.messages.iter().flat_map(|message| &message.content).any(|block| matches!(block, Block::ToolResult { is_error: true, .. }));
        assert!(!failed && turned.error.is_none(), "{:?}", turned.messages);
    }
    assert_eq!((most.load(Ordering::SeqCst), front.jobs.lock().unwrap().len()), (1, 4));
}
