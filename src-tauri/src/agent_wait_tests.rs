use super::*;
use crate::agent_tools::{Tier, call};
use crate::undo_run::PROGRAM_LABEL;
use std::time::Instant;

fn run(engine: &Engine, id: &str, params: Value) -> Result<Value, String> {
    let args = json!({"id": id, "params": params});
    assert_ne!(tier("command_run", &args), Ok(Tier::Confirm), "{id}");
    call(engine, "command_run", &args, false, || {}).map(reply_json)
}

fn clip(engine: &Engine, seconds: f64) -> Value {
    run(engine, "comp.new", json!({"width": 640, "height": 360, "duration": seconds, "frameRate": 60})).unwrap();
    run(engine, "layer.newSolid", json!({"color": "#808080"})).unwrap()["layer"].clone()
}

fn detection(layer: &Value, wait: bool) -> Value {
    json!({"layer": layer, "mode": "detect", "wait": wait})
}

fn running(engine: &Engine) -> usize {
    engine.call("jobs.list".into(), json!({})).unwrap()["running"].as_array().unwrap().len()
}

fn cancelled_while_waiting(engine: &Engine, id: &str, params: Value) -> Result<Value, String> {
    let (busy, command) = (engine.clone(), id.to_string());
    let started = Instant::now();
    let worker = std::thread::spawn(move || (run(&busy, &command, params), started.elapsed()));
    std::thread::sleep(Duration::from_millis(100));
    let asked = Instant::now();
    engine.call("jobs.cancel".into(), json!({"job": "all"})).unwrap();
    let waited = asked.elapsed();
    let (reply, took) = worker.join().unwrap();
    assert!(took.as_millis() < 400 || waited < took / 2, "{id} took {took:?}, the app waited {waited:?}");
    reply
}

#[test]
fn a_waiting_analysis_leaves_the_app_usable_and_can_be_cancelled() {
    let engine = Engine::start().unwrap();
    let layer = clip(&engine, 120.0);
    assert_eq!(cancelled_while_waiting(&engine, "layer.sceneEditDetection", detection(&layer, true)), Err("cancelled".into()));
    assert_eq!(running(&engine), 0);
}

#[test]
fn waiting_for_jobs_leaves_the_app_usable_and_ends_with_them() {
    let engine = Engine::start().unwrap();
    let layer = clip(&engine, 120.0);
    run(&engine, "layer.sceneEditDetection", detection(&layer, false)).unwrap();
    let done = cancelled_while_waiting(&engine, "jobs.wait", json!({})).unwrap();
    assert_eq!(done["finished"][0]["status"], "cancelled");
}

#[test]
fn the_result_of_an_analysis_comes_back_in_the_same_call() {
    let engine = Engine::start().unwrap();
    let layer = clip(&engine, 0.2);
    assert_eq!(run(&engine, "layer.sceneEditDetection", detection(&layer, true)), Ok(json!({"cuts": [], "layers": [layer]})));

    let stabilized = run(&engine, "track.warpStabilizer", json!({"layer": layer, "wait": true})).unwrap();
    assert_eq!((&stabilized["running"], &stabilized["status"]["running"]), (&json!(false), &json!(false)), "{stabilized}");
    assert_eq!(stabilized["status"]["analyzed"], true, "{stabilized}");
    assert!(stabilized["message"].as_str().is_some_and(|message| message.starts_with("Warp Stabilizer")), "{stabilized}");

    let text = json!({"id": "warp.analyze", "params": json!({"layer": layer, "wait": true}).to_string()});
    let again = call(&engine, "command_run", &text, false, || {}).map(reply_json).unwrap();
    assert_eq!(again["status"]["analyzed"], true, "{again}");
}

#[test]
fn waiting_inside_several_steps_is_refused_before_anything_runs() {
    let engine = Engine::start().unwrap();
    let layer = clip(&engine, 0.2);
    let label = json!({"id": "project.setProjectComment", "params": {"comment": "changed"}});
    let detect = |wait: Value| json!({"id": "layer.sceneEditDetection", "params": {"layer": layer, "mode": "detect", "wait": wait}});
    let steps = |last: Value| json!({"steps": [label, last]});
    let refused = [
        ("batch", steps(detect(json!(true)))),
        ("batch", steps(detect(json!("$1.done")))),
        ("command_batch", steps(json!({"id": "jobs.wait"}))),
        ("command_batch", json!({"steps": steps(detect(json!(true)))["steps"].to_string()})),
        ("command_run", json!({"id": "engine.batch", "params": steps(detect(json!(true)))})),
    ];
    for (tool, args) in refused {
        assert_eq!(call(&engine, tool, &args, false, || {}).map(reply_json), Err(WAIT_IN_STEPS.into()), "{tool} {args}");
    }
    assert!(!engine.call("project.summary".into(), json!({})).unwrap().to_string().contains("changed"));
    let started = call(&engine, "command_batch", &steps(detect(json!(false))), false, || {}).map(reply_json).unwrap();
    assert_eq!(started["completed"], 2, "{started}");
}

#[test]
fn a_stopped_answer_ends_its_analysis_but_not_the_jobs_it_only_waited_for() {
    let engine = Engine::start().unwrap();
    let layer = clip(&engine, 120.0);
    let give_up = |id: &str, params: Value| {
        let call = Call { name: "command_run".into(), args: json!({"id": id, "params": params}), undo: None, epoch: None, stopped: Arc::new(|| false) };
        tauri::async_runtime::block_on(async {
            assert!(tokio::time::timeout(POLL / 2, super::run(&engine, call)).await.is_err(), "{id}");
        });
        std::thread::sleep(POLL * 4);
    };
    give_up("layer.sceneEditDetection", detection(&layer, true));
    assert_eq!(running(&engine), 0);
    run(&engine, "layer.sceneEditDetection", detection(&layer, false)).unwrap();
    give_up("jobs.wait", json!({}));
    assert_eq!(running(&engine), 1);
    engine.call("jobs.cancel".into(), json!({"job": "all"})).unwrap();
}

#[test]
fn an_answer_given_up_while_the_engine_is_busy_starts_nothing() {
    let engine = Engine::start().unwrap();
    let busy = engine.with(|_| std::thread::sleep(POLL * 3)).unwrap();
    let args = json!({"id": "comp.new", "params": {"width": 64, "height": 36}});
    let call = Call { name: "command_run".into(), args, undo: None, epoch: None, stopped: Arc::new(|| false) };
    tauri::async_runtime::block_on(async {
        assert!(tokio::time::timeout(POLL, super::run(&engine, call)).await.is_err());
    });
    busy.recv().unwrap();
    assert!(labels(&engine).is_empty());
}

fn labels(engine: &Engine) -> Vec<String> {
    serde_json::from_value(engine.call("project.summary".into(), json!({})).unwrap()["undo"].clone()).unwrap()
}

#[test]
fn an_analysis_is_part_of_the_step_of_whoever_started_it() {
    let engine = Engine::start().unwrap();
    let layer = clip(&engine, 0.2);
    let other = run(&engine, "layer.newSolid", json!({"color": "#404040"})).unwrap()["layer"].clone();
    let own = labels(&engine);
    let undo = UndoRun::labelled(PROGRAM_LABEL);
    let program = |id: &str, params: Value| {
        let call = Call { name: "command_run".into(), args: json!({"id": id, "params": params}), undo: Some(undo.clone()), epoch: None, stopped: Arc::new(|| false) };
        run_blocking(&engine, &call).map(reply_json).unwrap()
    };
    program("track.warpStabilizer", json!({"layer": layer, "wait": true}));
    program("project.setProjectComment", json!({"comment": "a"}));
    assert_eq!(labels(&engine), [own.clone(), vec![PROGRAM_LABEL.into()]].concat());

    engine.call("track.warpStabilizer".into(), json!({"layer": other})).unwrap();
    std::thread::sleep(Duration::from_secs(2));
    program("jobs.list", json!({}));
    program("project.setProjectComment", json!({"comment": "b"}));
    let steps = labels(&engine);
    assert_eq!((steps.len(), &steps[steps.len() - 2..]), (own.len() + 4, ["Warp Stabilizer Analysis", PROGRAM_LABEL].map(String::from).as_slice()));
}

#[test]
fn opening_another_project_ends_the_wait() {
    let engine = Engine::start().unwrap();
    let layer = clip(&engine, 120.0);
    let busy = engine.clone();
    let worker = std::thread::spawn(move || run(&busy, "layer.sceneEditDetection", detection(&layer, true)));
    std::thread::sleep(POLL);
    engine.call("file.newProject".into(), json!({})).unwrap();
    assert_eq!(worker.join().unwrap(), Err(REPLACED.into()));
}
