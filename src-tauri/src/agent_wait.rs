use crate::agent_tools::{command_of, run_confined, tier, unpacked};
use crate::l8engine::Engine;
use crate::undo_run::UndoRun;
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

pub type Stopped = Arc<dyn Fn() -> bool + Send + Sync>;

#[derive(Clone)]
pub struct Call {
    pub name: String,
    pub args: Value,
    pub undo: Option<UndoRun>,
    pub stopped: Stopped,
}

enum Begun {
    Done(Reply),
    LoadingModel(u64),
    Waiting(Waiting),
}

struct Waiting {
    command: String,
    target: Value,
    reply: Value,
    jobs: Vec<String>,
    epoch: u64,
}

pub async fn run(engine: &Engine, call: Call) -> Result<Reply, String> {
    let abandoned = Abandoned::default();
    let (engine, gone, stopped) = (engine.clone(), abandoned.0.clone(), call.stopped);
    let call = Call { stopped: Arc::new(move || gone.load(Ordering::Relaxed) || stopped()), ..call };
    tokio::task::spawn_blocking(move || run_blocking(&engine, &call)).await.map_err(|_| DISCONNECTED.to_string())?
}

pub fn run_blocking(engine: &Engine, call: &Call) -> Result<Reply, String> {
    let mut epoch = None;
    let waiting = loop {
        let current = call.clone();
        match ask(engine, move |backend| begin(backend, &current, epoch))?? {
            Begun::Done(reply) => return Ok(reply),
            Begun::Waiting(waiting) => break Arc::new(waiting),
            Begun::LoadingModel(asked_in) => {
                epoch = Some(asked_in);
                std::thread::sleep(POLL);
            }
        }
    };
    let mut stopping = false;
    loop {
        let (current, undo) = (waiting.clone(), call.undo.clone());
        if let Some(result) = ask(engine, move |backend| result(backend, undo.as_ref(), &current))? {
            return if stopping { Err(STOPPED.into()) } else { result.map(Reply::Json) };
        }
        if !stopping && (call.stopped)() {
            if waiting.command == JOBS_WAIT {
                return Err(STOPPED.into());
            }
            let current = waiting.clone();
            ask(engine, move |backend| stop(backend, &current))?;
            stopping = true;
        }
        std::thread::sleep(POLL);
    }
}

#[derive(Default)]
struct Abandoned(Arc<AtomicBool>);

impl Drop for Abandoned {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

fn ask<T: Send + 'static>(engine: &Engine, work: impl FnOnce(&mut Backend) -> T + Send + 'static) -> Result<T, String> {
    engine.with(work)?.recv().map_err(|_| DISCONNECTED.to_string())
}

fn joined<T>(undo: Option<&UndoRun>, backend: &mut Backend, work: impl FnOnce(&mut Backend) -> T) -> T {
    match undo {
        Some(run) => run.join(backend, work),
        None => work(backend),
    }
}

fn begin(backend: &mut Backend, call: &Call, epoch: Option<u64>) -> Result<Begun, String> {
    if (call.stopped)() {
        return Err(STOPPED.into());
    }
    if let Some(session) = backend.session() {
        if epoch.is_some_and(|epoch| epoch != session.script_ui.project_epoch) {
            return Err(REPLACED.into());
        }
        let others: Vec<String> = session.held_jobs().into_iter().filter(|id| !session.awaited_jobs.contains(id)).collect();
        poll(session, &others);
    }
    joined(call.undo.as_ref(), backend, |backend| start(backend, &call.name, &call.args))
}

fn start(backend: &mut Backend, name: &str, args: &Value) -> Result<Begun, String> {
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
    let held = session.held_jobs();
    if command == JOBS_WAIT {
        let jobs = held.into_iter().filter(|id| id.starts_with("task:")).collect();
        return Ok(Begun::Waiting(Waiting { command: command.into(), target: Value::Null, reply: Value::Null, jobs, epoch }));
    }
    let mut target = json!({"comp": session.active_comp_id().map(|id| id.0)});
    params["wait"] = json!(false);
    let started = run_confined(backend, "command_run", &json!({"id": command, "params": params})).map(reply_json);
    let session = backend.session().ok_or(NO_SESSION)?;
    let needs_model = command.starts_with("roto.") || command.starts_with("objectMatte.");
    if started.is_err() && needs_model && session.roto_model_loading() {
        return Ok(Begun::LoadingModel(epoch));
    }
    let reply = started?;
    for key in ["comp", "layer", "effect"] {
        if let Some(value) = reply.get(key).or_else(|| params.get(key)) {
            target[key] = value.clone();
        }
    }
    let jobs: Vec<String> = session.held_jobs().into_iter().filter(|id| !held.contains(id)).collect();
    session.awaited_jobs.extend(jobs.iter().cloned());
    Ok(Begun::Waiting(Waiting { command: command.into(), target, reply, jobs, epoch }))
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

fn release(session: &mut Session, waiting: &Waiting) {
    if waiting.command != JOBS_WAIT {
        session.awaited_jobs.retain(|id| !waiting.jobs.contains(id));
    }
}

fn poll(session: &mut Session, jobs: &[String]) -> Option<String> {
    let seen = session.events.len();
    for job in jobs {
        session.poll_job(job);
    }
    session.events.iter().skip(seen).rev().find_map(|event| match event {
        Event::Toast { message, .. } => Some(message.clone()),
        _ => None,
    })
}

fn result(backend: &mut Backend, undo: Option<&UndoRun>, waiting: &Waiting) -> Option<Result<Value, String>> {
    let Some(session) = backend.session() else { return Some(Err(NO_SESSION.into())) };
    if session.script_ui.project_epoch != waiting.epoch {
        release(session, waiting);
        return Some(Err(REPLACED.into()));
    }
    let (own, jobs) = match waiting.command.as_str() {
        JOBS_WAIT => (None, waiting.jobs.iter().filter(|id| !session.awaited_jobs.contains(id)).cloned().collect()),
        _ => (undo, waiting.jobs.clone()),
    };
    let message = joined(own, backend, |backend| backend.session().and_then(|session| poll(session, &jobs)));
    let session = backend.session()?;
    if session.held_jobs().iter().any(|id| waiting.jobs.contains(id)) {
        return None;
    }
    release(session, waiting);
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
