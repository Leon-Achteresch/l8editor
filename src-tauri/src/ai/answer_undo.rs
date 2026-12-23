use crate::l8engine::Engine;
use crate::undo_run::{ANSWER_LABEL, UndoStep};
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

#[derive(Default)]
pub struct AnswerSteps(Mutex<HashMap<String, UndoStep>>);

impl AnswerSteps {
    pub fn remember(&self, id: &str, step: UndoStep) {
        if let Ok(mut steps) = self.0.lock() {
            steps.insert(id.to_string(), step);
        }
    }

    pub async fn undo(&self, engine: &Engine, id: &str) -> Result<(), String> {
        let step = self.0.lock().map_err(|_| NOT_ON_TOP.to_string())?.get(id).cloned().ok_or(NOT_ON_TOP)?;
        let undone = reply(engine.with(move |backend| {
            if !backend.session().is_some_and(|session| on_top(session, &step)) {
                return Err(NOT_ON_TOP.to_string());
            }
            crate::agent_tools::run_confined(backend, "undo", &json!({})).map(|_| ())
        })?)
        .await?;
        if undone.is_ok() {
            self.0.lock().map_err(|_| NOT_ON_TOP.to_string())?.remove(id);
        }
        undone
    }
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
