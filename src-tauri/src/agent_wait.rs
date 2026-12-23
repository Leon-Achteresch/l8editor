use crate::agent_tools::{command_of, run_confined, tier, unpacked};
use crate::l8engine::Engine;
use l8engine_automation::Backend;
use l8engine_automation::tools::Reply;
use l8engine_engine::{Event, Session};
use serde_json::{Value, json};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

const POLL: Duration = Duration::from_millis(100);
const DISCONNECTED: &str = "Engine-Verbindung unterbrochen";
const NO_SESSION: &str = "Keine lokale Engine-Sitzung";
const JOBS_WAIT: &str = "jobs.wait";
const RENDER_QUEUE: &str = "renderQueue.render";
pub const STOPPED: &str = "Abgebrochen.";
pub const REPLACED: &str = "Während des Wartens wurde ein anderes Projekt geöffnet.";
pub const WAIT_IN_STEPS: &str =
    "Warten geht nicht innerhalb mehrerer Schritte. Den Befehl einzeln mit `command_run` und `wait: true` aufrufen, dann kommt das Ergebnis direkt zurück.";

pub enum Begun {
    Done(Reply),
    Waiting(Waiting),
}

pub struct Waiting {
    command: String,
    target: Value,
    reply: Value,
    jobs: Vec<String>,
    epoch: u64,
}

pub fn begin(backend: &mut Backend, name: &str, args: &Value) -> Result<Begun, String> {
    tier(name, args)?;
    let mut params = args.get("params").filter(|params| !params.is_null()).map_or_else(|| json!({}), |params| unpacked(Some(params)));
    let command = command_of(args).filter(|_| matches!(name, "command_run" | "execute_command")).unwrap_or_default();
    let steps = match (name, command) {
        ("batch" | "command_batch", _) => Some(args),
        (_, "engine.batch") => Some(&params),
        _ => None,
    };
    if steps.is_some_and(steps_wait) {
        return Err(WAIT_IN_STEPS.into());
    }
    if steps.is_some() || !params.is_object() || !waits(command, &params) {
        return run_confined(backend, name, args).map(Begun::Done);
    }
    let session = backend.session().ok_or(NO_SESSION)?;
    let epoch = session.script_ui.project_epoch;
    let known = job_ids(session);
    if command == JOBS_WAIT {
        let jobs = known.into_iter().filter(|id| id.starts_with("task:")).collect();
        return Ok(Begun::Waiting(Waiting { command: command.into(), target: Value::Null, reply: Value::Null, jobs, epoch }));
    }
    let mut target = json!({"comp": session.active_comp_id().map(|id| id.0)});
    params["wait"] = json!(false);
    let reply = reply_json(run_confined(backend, "command_run", &json!({"id": command, "params": params}))?);
    for key in ["comp", "layer", "effect"] {
        if let Some(value) = reply.get(key).or_else(|| params.get(key)) {
            target[key] = value.clone();
        }
    }
    let session = backend.session().ok_or(NO_SESSION)?;
    let jobs = job_ids(session).into_iter().filter(|id| !known.contains(id)).collect();
    Ok(Begun::Waiting(Waiting { command: command.into(), target, reply, jobs, epoch }))
}

pub fn finish(engine: &Engine, begun: Begun, stopped: impl Fn() -> bool) -> Result<Reply, String> {
    let waiting = match begun {
        Begun::Done(reply) => return Ok(reply),
        Begun::Waiting(waiting) => Arc::new(waiting),
    };
    let mut stopping = false;
    loop {
        let current = waiting.clone();
        let result = engine.with(move |backend| result(backend, &current))?.recv().map_err(|_| DISCONNECTED)?;
        if let Some(result) = result {
            return if stopping { Err(STOPPED.into()) } else { result.map(Reply::Json) };
        }
        if !stopping && stopped() {
            if waiting.command == JOBS_WAIT {
                return Err(STOPPED.into());
            }
            let current = waiting.clone();
            engine.post(move |backend| stop(backend, &current))?;
            stopping = true;
        }
        std::thread::sleep(POLL);
    }
}

pub async fn settle(engine: &Engine, begun: Begun, stopped: impl Fn() -> bool + Send + 'static) -> Result<Reply, String> {
    let abandoned = Abandoned::default();
    let (engine, gone) = (engine.clone(), abandoned.0.clone());
    tokio::task::spawn_blocking(move || finish(&engine, begun, || gone.load(Ordering::Relaxed) || stopped()))
        .await
        .map_err(|_| DISCONNECTED.to_string())?
}

#[derive(Default)]
struct Abandoned(Arc<AtomicBool>);

impl Drop for Abandoned {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

fn waits(command: &str, params: &Value) -> bool {
    command == JOBS_WAIT || params.get("wait").and_then(Value::as_bool).unwrap_or(command == RENDER_QUEUE)
}

fn steps_wait(args: &Value) -> bool {
    unpacked(args.get("steps")).as_array().into_iter().flatten().any(|step| {
        let params = unpacked(step.get("params"));
        let referenced = params.get("wait").is_some_and(Value::is_string);
        command_of(step).is_some_and(|id| referenced || waits(id, &params) || (id == "engine.batch" && steps_wait(&params)))
    })
}

fn job_ids(session: &Session) -> Vec<String> {
    session.jobs().into_iter().map(|job| job.id).collect()
}

fn reply_json(reply: Reply) -> Value {
    match reply {
        Reply::Json(value) => value,
        Reply::Image { info, .. } => info,
    }
}

fn stop(backend: &mut Backend, waiting: &Waiting) {
    if let Some(session) = backend.session().filter(|session| session.script_ui.project_epoch == waiting.epoch) {
        for job in &waiting.jobs {
            session.cancel_job(job);
        }
    }
}

fn take_results(session: &mut Session) -> Option<String> {
    let seen = session.events.len();
    session.poll_jobs();
    session.poll_track();
    session.poll_mask_track();
    session.poll_warp(false);
    session.poll_camera(false);
    session.poll_roto(false);
    session.poll_render();
    session.events.iter().skip(seen).rev().find_map(|event| match event {
        Event::Toast { message, .. } => Some(message.clone()),
        _ => None,
    })
}

fn result(backend: &mut Backend, waiting: &Waiting) -> Option<Result<Value, String>> {
    let Some(session) = backend.session() else { return Some(Err(NO_SESSION.into())) };
    if session.script_ui.project_epoch != waiting.epoch {
        return Some(Err(REPLACED.into()));
    }
    let message = take_results(session);
    if job_ids(session).iter().any(|id| waiting.jobs.contains(id)) {
        return None;
    }
    if waiting.command == JOBS_WAIT {
        return Some(Ok(json!({"finished": session.job_log})));
    }
    if let Some(task) = waiting.reply["job"].as_str() {
        let record = session.job_log.iter().rev().find(|record| record.id == task);
        return Some(match record {
            Some(record) if record.status == "done" => Ok(record.result.clone()),
            Some(record) => Err(if record.message.is_empty() { &record.status } else { &record.message }.clone()),
            None => Err(STOPPED.into()),
        });
    }
    Some(analysed(backend, waiting, message))
}

fn analysed(backend: &mut Backend, waiting: &Waiting, message: Option<String>) -> Result<Value, String> {
    let mut query = |id: &str, params: &Value| run_confined(backend, "command_run", &json!({"id": id, "params": params})).map(reply_json);
    let mut reply = waiting.reply.clone();
    if reply.get("rendering").is_some() {
        let started: Vec<Value> = reply["items"].as_array().into_iter().flatten().map(|item| item.get("id").unwrap_or(item).clone()).collect();
        let mut items = query("renderQueue.list", &json!({}))?["items"].take();
        if let Some(items) = items.as_array_mut() {
            items.retain(|item| started.contains(&item["id"]));
        }
        reply["items"] = items;
        reply["rendering"] = json!(false);
    }
    let status = match status_of(&waiting.command) {
        Some(id) => query(id, &waiting.target)?,
        None => json!({"running": false}),
    };
    for key in ["running", "progress", "frozen"] {
        if reply.get(key).is_some() {
            reply[key] = status[key].clone();
        }
    }
    if status_of(&waiting.command).is_some() {
        reply["status"] = status;
    }
    if let Some(message) = message {
        reply["message"] = json!(message);
    }
    Ok(reply)
}

fn status_of(command: &str) -> Option<&'static str> {
    match command {
        "track.warpStabilizer" | "warp.analyze" => Some("warp.status"),
        "track.camera" | "camera.analyze" | "camera.deletePoints" => Some("camera.solveStatus"),
        "roto.propagate" | "roto.freeze" => Some("roto.status"),
        "objectMatte.propagate" | "objectMatte.freeze" => Some("objectMatte.status"),
        _ => None,
    }
}

#[cfg(test)]
#[path = "agent_wait_tests.rs"]
mod tests;
