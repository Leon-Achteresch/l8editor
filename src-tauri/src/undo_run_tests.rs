use crate::agent_tools::{Tier, tier};
use crate::agent_wait::{Call, run_blocking};
use crate::l8engine::Engine;
use super::*;
use l8engine_automation::tools::Reply;
use serde_json::{Value, json};
use std::time::Duration;

fn json_of(reply: Reply) -> Value {
    match reply {
        Reply::Json(value) => value,
        Reply::Image { info, .. } => info,
    }
}

fn user(engine: &Engine, id: &str, params: Value) -> Value {
    engine.call(id.into(), params).unwrap_or_else(|error| panic!("{id}: {error}"))
}

fn tool(engine: &Engine, undo: &UndoRun, name: &str, args: Value) -> Result<Value, String> {
    assert_ne!(tier(name, &args), Ok(Tier::Confirm), "{name} {args}");
    run_blocking(engine, &Call { name: name.into(), args, undo: Some(undo.clone()), epoch: None, stopped: Arc::new(|| false) }).map(json_of)
}

fn agent(engine: &Engine, undo: &UndoRun, id: &str, params: Value) -> Result<Value, String> {
    tool(engine, undo, "command_run", json!({"id": id, "params": params}))
}

fn note(engine: &Engine, undo: &UndoRun, text: &str) {
    agent(engine, undo, "project.setProjectComment", json!({"comment": text})).unwrap();
}

fn labels(engine: &Engine) -> Vec<String> {
    serde_json::from_value(user(engine, "project.summary", json!({}))["undo"].clone()).unwrap()
}

fn items(engine: &Engine) -> usize {
    user(engine, "project.summary", json!({}))["items"].as_array().unwrap().len()
}

fn states(engine: &Engine) -> Vec<(String, bool)> {
    let list = user(engine, "edit.history.list", json!({}));
    list["states"].as_array().unwrap().iter().map(|state| (state["label"].as_str().unwrap().into(), state["line"] == true)).collect()
}

fn is_analysing(engine: &Engine) -> bool {
    !user(engine, "jobs.list", json!({}))["running"].as_array().unwrap().is_empty()
}

fn wait_until_analysing(engine: &Engine) {
    assert!((0..5000).any(|_| is_analysing(engine) || { std::thread::sleep(Duration::from_millis(1)); false }));
}

fn small() -> Value {
    json!({"width": 16, "height": 16})
}

#[test]
fn undo_a_step_the_user_took_back_stays_in_the_history() {
    let mut kept = vec![];
    for shared in [false, true] {
        let engine = Engine::start().unwrap();
        user(&engine, "comp.new", small());
        let run = UndoRun::labelled(PROGRAM_LABEL);
        note(&engine, &run, "a");
        user(&engine, "layer.newText", json!({"text": "Vom Nutzer"}));
        user(&engine, "edit.undo", json!({}));
        let next = if shared { run } else { UndoRun::labelled(PROGRAM_LABEL) };
        note(&engine, &next, "b");
        let found = states(&engine);
        kept.push(found.iter().any(|(label, line)| !line && label.contains("Text")));
    }
    assert_eq!(kept, [true, true], "the user's undone step is gone from the history");
}

#[test]
fn undo_going_back_past_the_start_keeps_the_older_steps_of_the_user() {
    let mut left = vec![];
    for edits in [1, 25] {
        let engine = Engine::start().unwrap();
        (0..20).for_each(|_| drop(user(&engine, "comp.new", small())));
        let run = UndoRun::labelled(PROGRAM_LABEL);
        (0..edits).for_each(|n| note(&engine, &run, &format!("n{n}")));
        tool(&engine, &run, "undo", json!({"steps": edits + 1})).unwrap();
        while !labels(&engine).is_empty() {
            user(&engine, "edit.undo", json!({}));
        }
        left.push(items(&engine));
    }
    assert_eq!(left, [0, 0], "steps of the user can no longer be undone");
}

#[test]
fn undo_edits_during_a_running_tracking_stay_one_step() {
    let engine = Engine::start().unwrap();
    user(&engine, "comp.new", json!({"width": 640, "height": 360, "duration": 120, "frameRate": 60}));
    user(&engine, "layer.newSolid", json!({}));
    let run = UndoRun::labelled(PROGRAM_LABEL);
    agent(&engine, &run, "track.new", json!({"layer": "#1"})).unwrap();
    agent(&engine, &run, "track.analyze", json!({"layer": "#1"})).unwrap();
    assert!(is_analysing(&engine));
    for n in 0..40 {
        note(&engine, &run, &format!("n{n}"));
        std::thread::sleep(Duration::from_millis(15));
    }
    let found = labels(&engine);
    assert!(keys(&engine) > 1);
    user(&engine, "jobs.cancel", json!({"job": "all"}));
    assert!(found.iter().any(|label| label != PROGRAM_LABEL), "steps of the user were pushed out: {found:?}");
    assert_eq!(found.iter().filter(|label| *label == PROGRAM_LABEL).count(), 1, "{found:?}");
}

#[test]
fn undo_two_agents_taking_turns_keep_the_steps_of_the_user() {
    let engine = Engine::start().unwrap();
    user(&engine, "comp.new", small());
    let (chat, program) = (UndoRun::labelled(ANSWER_LABEL), UndoRun::labelled(PROGRAM_LABEL));
    for n in 0..20 {
        note(&engine, &chat, &format!("c{n}"));
        note(&engine, &program, &format!("p{n}"));
    }
    assert_eq!(labels(&engine), ["New Composition", "AI Agent + MCP"]);
}

fn clip(engine: &Engine, seconds: f64) -> Value {
    user(engine, "comp.new", json!({"width": 640, "height": 360, "duration": seconds, "frameRate": 60}));
    user(engine, "layer.newSolid", json!({"color": "#808080"}))["layer"].clone()
}

#[test]
fn wait_an_analysis_is_applied_only_by_the_call_that_waits() {
    for asker in ["nobody", "app", "program"] {
        let engine = Engine::start().unwrap();
        let layer = clip(&engine, 2.0);
        let (chat, program) = (UndoRun::labelled(ANSWER_LABEL), UndoRun::labelled(PROGRAM_LABEL));
        note(&engine, &chat, "a");
        let own = labels(&engine).len() - 1;
        let (busy, run, target) = (engine.clone(), chat.clone(), layer.clone());
        let worker = std::thread::spawn(move || agent(&busy, &run, "track.warpStabilizer", json!({"layer": target, "wait": true})));
        while !worker.is_finished() {
            match asker {
                "app" => drop(user(&engine, "warp.status", json!({"layer": layer}))),
                "program" => drop(agent(&engine, &program, "warp.status", json!({"layer": layer}))),
                _ => {}
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        let reply = worker.join().unwrap().unwrap();
        assert_eq!(labels(&engine)[own..], [ANSWER_LABEL], "{asker}");
        assert_eq!((&reply["running"], &reply["status"]["analyzed"]), (&json!(false), &json!(true)), "{asker} {reply}");
        assert!(reply["message"].as_str().is_some_and(|message| message.starts_with("Warp Stabilizer")), "{asker} {reply}");
    }
}

#[test]
fn wait_a_job_started_by_someone_else_is_not_taken_over() {
    let engine = Engine::start().unwrap();
    let first = clip(&engine, 0.5);
    let second = user(&engine, "layer.newSolid", json!({"color": "#404040"}))["layer"].clone();
    let chat = UndoRun::labelled(ANSWER_LABEL);
    let own = labels(&engine).len();
    let (busy, run, target) = (engine.clone(), chat.clone(), first.clone());
    let worker = std::thread::spawn(move || agent(&busy, &run, "track.warpStabilizer", json!({"layer": target, "wait": true})));
    wait_until_analysing(&engine);
    let next = second.clone();
    engine
        .with(move |backend| {
            let session = backend.session().unwrap();
            while session.is_warp_analyzing() {
                std::thread::sleep(Duration::from_millis(2));
            }
            session.execute("track.warpStabilizer", json!({"layer": next})).unwrap();
        })
        .unwrap()
        .recv()
        .unwrap();
    let reply = worker.join().unwrap().unwrap();
    assert_eq!((&reply["layer"], &reply["running"]), (&first, &json!(false)), "{reply}");
    while is_analysing(&engine) {
        std::thread::sleep(Duration::from_millis(5));
    }
    user(&engine, "warp.status", json!({"layer": second}));
    let found = labels(&engine)[own..].to_vec();
    assert_eq!((found.len(), &found[0], &found[2], &found[3]), (4, &ANSWER_LABEL.into(), &ANSWER_LABEL.into(), &"Warp Stabilizer Analysis".into()), "{found:?}");
}

#[test]
fn wait_each_caller_gets_its_own_result_and_cancels_only_its_own_job() {
    let engine = Engine::start().unwrap();
    let layers: Vec<Value> = (0..3).map(|n| user_layer(&engine, n)).collect();
    let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let workers: Vec<_> = layers
        .iter()
        .enumerate()
        .map(|(n, layer)| {
            let (engine, layer, stop) = (engine.clone(), layer.clone(), stop.clone());
            std::thread::spawn(move || {
                let stopped: crate::agent_wait::Stopped = if n == 0 { Arc::new(move || stop.load(std::sync::atomic::Ordering::Relaxed)) } else { Arc::new(|| false) };
                let args = json!({"id": "layer.sceneEditDetection", "params": {"layer": layer, "mode": "detect", "wait": true}});
                run_blocking(&engine, &Call { name: "command_run".into(), args, undo: None, epoch: None, stopped }).map(json_of)
            })
        })
        .collect();
    wait_until_analysing(&engine);
    stop.store(true, std::sync::atomic::Ordering::Relaxed);
    let replies: Vec<_> = workers.into_iter().map(|worker| worker.join().unwrap()).collect();
    assert_eq!(replies[0], Err(crate::agent_wait::STOPPED.into()));
    for n in [1, 2] {
        assert_eq!(replies[n].as_ref().unwrap()["layers"], json!([layers[n]]));
    }
}

fn user_layer(engine: &Engine, n: usize) -> Value {
    if n == 0 {
        user(engine, "comp.new", json!({"width": 640, "height": 360, "duration": 20, "frameRate": 60}));
    }
    user(engine, "layer.newSolid", json!({"color": "#808080"}))["layer"].clone()
}

fn keys(engine: &Engine) -> usize {
    let tree = user(engine, "layer.tree", json!({"layer": "#1"})).to_string();
    tree.matches("\"time\"").count()
}

#[test]
fn undo_an_edit_of_the_user_during_a_tracking_of_the_agent_stays_apart() {
    for wait in [true, false] {
        let engine = Engine::start().unwrap();
        user(&engine, "comp.new", json!({"width": 640, "height": 360, "duration": 10, "frameRate": 60}));
        user(&engine, "layer.newSolid", json!({}));
        let chat = UndoRun::labelled(ANSWER_LABEL);
        agent(&engine, &chat, "track.new", json!({"layer": "#1"})).unwrap();
        let (busy, run) = (engine.clone(), chat.clone());
        let worker = std::thread::spawn(move || agent(&busy, &run, "track.analyze", json!({"layer": "#1", "wait": wait})).map(|_| ()));
        wait_until_analysing(&engine);
        let before = keys(&engine);
        user(&engine, "project.setProjectComment", json!({"comment": "Vom Nutzer"}));
        worker.join().unwrap().unwrap();
        while is_analysing(&engine) {
            agent(&engine, &chat, "track.status", json!({"layer": "#1"})).ok();
            std::thread::sleep(Duration::from_millis(50));
        }
        agent(&engine, &chat, "track.status", json!({"layer": "#1"})).ok();
        let full = keys(&engine);
        assert!(full > before, "wait {wait}: {before} {full}");
        assert_eq!(labels(&engine)[2..], [ANSWER_LABEL.to_string(), "Project Comment".into()], "wait {wait}");
        for step in ["edit.undo", "edit.redo"] {
            user(&engine, step, json!({}));
            assert_eq!(keys(&engine), full, "wait {wait} {step}");
        }
    }
}

#[test]
fn undo_reading_calls_change_nothing_about_the_steps_of_the_user() {
    let engine = Engine::start().unwrap();
    user(&engine, "comp.new", small());
    let layer = user(&engine, "layer.newSolid", json!({}))["layer"].clone();
    let run = UndoRun::labelled(PROGRAM_LABEL);
    let drag = |value: u32| drop(user(&engine, "prop.set", json!({"layer": layer, "path": "transform/opacity", "value": value, "merge": "drag"})));
    note(&engine, &run, "a");
    let own = labels(&engine).len();
    for value in 1..10 {
        drag(value);
        tool(&engine, &run, "get_project", json!({})).unwrap();
        agent(&engine, &run, "jobs.list", json!({})).unwrap();
    }
    assert_eq!(labels(&engine).len(), own + 1, "{:?}", labels(&engine));
    user(&engine, "edit.undo", json!({}));
    tool(&engine, &run, "get_project", json!({})).unwrap();
    user(&engine, "edit.redo", json!({}));
    assert_eq!(labels(&engine).len(), own + 1);
    drag(50);
    note(&engine, &run, "b");
    drag(60);
    let last = labels(&engine).split_off(own + 1);
    assert_eq!((last.len(), last[1].as_str()), (3, PROGRAM_LABEL), "{last:?}");
}
