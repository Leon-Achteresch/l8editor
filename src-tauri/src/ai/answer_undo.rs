use crate::l8engine::Engine;
use crate::undo_run::{ANSWER_LABEL, UndoStep};
use l8engine_engine::agents::{ANSWERS_LABEL, SHARED_LABEL};
use l8engine_engine::Session;
use serde_json::json;
use std::collections::HashMap;
use std::sync::mpsc::Receiver;
use std::sync::{Arc, Mutex};

pub const NOT_ON_TOP: &str = "Diese Antwort lässt sich nicht mehr einzeln zurücknehmen, weil danach weitere Änderungen folgten.";
const DISCONNECTED: &str = "Engine-Verbindung unterbrochen";

pub(crate) async fn reply<T: Send + 'static>(receiver: Receiver<T>) -> Result<T, String> {
    tokio::task::spawn_blocking(move || receiver.recv())
        .await
        .map_err(|_| DISCONNECTED.to_string())?
        .map_err(|_| DISCONNECTED.to_string())
}

pub async fn project_epoch(engine: &Engine) -> Result<Option<u64>, String> {
    reply(engine.with(|backend| backend.session().map(|session| session.script_ui.project_epoch))?).await
}

fn on_top(session: &Session, step: &UndoStep) -> bool {
    session
        .history
        .undo
        .last()
        .is_some_and(|(label, before)| label == ANSWER_LABEL && std::ptr::eq(Arc::as_ptr(before), step.as_ptr()))
}

fn undone(session: &Session, step: &UndoStep) -> Option<bool> {
    let is_step = |state: &Arc<_>| std::ptr::eq(Arc::as_ptr(state), step.as_ptr());
    let history = &session.history;
    if let Some((label, _)) = history.undo.iter().rev().find(|(_, before)| is_step(before)) {
        return Some(![ANSWER_LABEL, SHARED_LABEL, ANSWERS_LABEL].contains(&label.as_str()));
    }
    let left_behind = history.redo.iter().chain(history.branches.iter().flat_map(|branch| &branch.steps));
    left_behind.map(|(_, state)| state).chain([&session.project]).any(is_step).then_some(true)
}

#[derive(Default)]
pub struct AnswerSteps(Mutex<HashMap<String, Option<UndoStep>>>);

impl AnswerSteps {
    pub fn remember(&self, id: &str, step: UndoStep) {
        if let Ok(mut steps) = self.0.lock() {
            steps.insert(id.to_string(), Some(step));
        }
    }

    pub async fn undo(&self, engine: &Engine, id: &str) -> Result<(), String> {
        let step = self.0.lock().map_err(|_| NOT_ON_TOP.to_string())?.get(id).cloned().flatten().ok_or(NOT_ON_TOP)?;
        reply(engine.with(move |backend| {
            if !backend.session().is_some_and(|session| on_top(session, &step)) {
                return Err(NOT_ON_TOP.to_string());
            }
            crate::agent_tools::run_confined(backend, "undo", &json!({})).map(|_| ())
        })?)
        .await?
    }

    pub fn mark_replaced(&self, begun: &[UndoStep]) {
        if let Ok(mut steps) = self.0.lock() {
            for known in steps.values_mut() {
                known.take_if(|known| begun.iter().any(|step| step.ptr_eq(known)));
            }
        }
    }

    pub async fn undone(&self, engine: &Engine) -> Result<HashMap<String, bool>, String> {
        let steps = self.0.lock().map_err(|_| DISCONNECTED.to_string())?.clone();
        reply(engine.with(move |backend| {
            let session = backend.session();
            session.map(|session| steps.iter().filter_map(|(id, step)| Some((id.clone(), step.as_ref().map_or(Some(true), |step| undone(session, step))?))).collect()).unwrap_or_default()
        })?)
        .await
    }
}

#[tauri::command]
pub async fn ai_undone_answers(engine: tauri::State<'_, Engine>, steps: tauri::State<'_, AnswerSteps>) -> Result<HashMap<String, bool>, String> {
    steps.undone(&engine).await
}

#[tauri::command]
pub async fn ai_undo_answer(
    app: tauri::AppHandle,
    engine: tauri::State<'_, Engine>,
    steps: tauri::State<'_, AnswerSteps>,
    id: String,
) -> Result<(), String> {
    steps.undo(&engine, &id).await?;
    let _ = crate::agent_tools::notify_changed(&app);
    Ok(())
}
