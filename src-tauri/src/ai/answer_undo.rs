use crate::l8engine::Engine;
use l8engine_engine::project::Project;
use l8engine_engine::{History, Session};
use serde_json::json;
use std::collections::HashMap;
use std::sync::mpsc::Receiver;
use std::sync::{Arc, Mutex, Weak};

pub const ANSWER_LABEL: &str = "AI Agent";
pub const NOT_ON_TOP: &str = "Diese Antwort lässt sich nicht mehr einzeln zurücknehmen, weil danach weitere Änderungen folgten.";
const DISCONNECTED: &str = "Engine-Verbindung unterbrochen";

#[derive(Clone)]
pub(crate) struct Mark {
    pub(crate) project: Arc<Project>,
    pub(crate) history: History,
    pub(crate) epoch: u64,
}

type OnFold = Box<dyn FnOnce() + Send>;
pub type AnswerStep = Weak<Project>;

pub struct AnswerUndo {
    engine: Engine,
    mark: Option<Mark>,
    on_fold: Option<OnFold>,
}

impl Mark {
    pub(crate) fn of(session: &Session) -> Self {
        Self { project: session.project.clone(), history: session.history.clone(), epoch: session.script_ui.project_epoch }
    }

    pub(crate) fn knows(&self, state: &Arc<Project>) -> bool {
        let branches = self.history.branches.iter().flat_map(|branch| &branch.steps);
        self.history.undo.iter().chain(&self.history.redo).chain(branches).any(|(_, known)| Arc::ptr_eq(known, state))
    }
}

impl AnswerUndo {
    pub async fn begin(engine: &Engine, on_fold: impl FnOnce() + Send + 'static) -> Result<Self, String> {
        let receiver = engine.with(|backend| backend.session().map(|session| Mark::of(session)))?;
        let mark = reply(receiver).await?;
        Ok(Self { engine: engine.clone(), mark, on_fold: Some(Box::new(on_fold)) })
    }

    pub async fn finish(mut self) -> Result<Option<AnswerStep>, String> {
        let Some(fold) = self.fold_work() else { return Ok(None) };
        reply(self.engine.with(fold)?).await
    }

    fn fold_work(&mut self) -> Option<impl FnOnce(&mut l8engine_automation::Backend) -> Option<AnswerStep> + Send + 'static> {
        let (mark, on_fold) = (self.mark.take()?, self.on_fold.take()?);
        Some(move |backend: &mut l8engine_automation::Backend| {
            let step = backend.session().and_then(|session| fold(session, mark, ANSWER_LABEL))?;
            on_fold();
            Some(step)
        })
    }
}

impl Drop for AnswerUndo {
    fn drop(&mut self) {
        if let Some(fold) = self.fold_work() {
            let _ = self.engine.post(move |backend| {
                fold(backend);
            });
        }
    }
}

pub(crate) async fn reply<T: Send + 'static>(receiver: Receiver<T>) -> Result<T, String> {
    tokio::task::spawn_blocking(move || receiver.recv())
        .await
        .map_err(|_| DISCONNECTED.to_string())?
        .map_err(|_| DISCONNECTED.to_string())
}

pub async fn project_epoch(engine: &Engine) -> Result<Option<u64>, String> {
    reply(engine.with(|backend| backend.session().map(|session| session.script_ui.project_epoch))?).await
}

pub(crate) fn fold(session: &mut Session, mark: Mark, label: &str) -> Option<AnswerStep> {
    let Mark { project: before, history, epoch } = mark;
    let replaced = session.script_ui.project_epoch != epoch;
    if replaced || Arc::ptr_eq(&session.project, &before) || session.history.undo.is_empty() {
        return None;
    }
    let step = Arc::downgrade(&before);
    let mut folded = history;
    folded.record(label, before, session.prefs.general.undo_levels.max(1) as usize);
    session.history = folded;
    Some(step)
}

fn on_top(session: &Session, step: &AnswerStep) -> bool {
    session
        .history
        .undo
        .last()
        .is_some_and(|(label, before)| label == ANSWER_LABEL && std::ptr::eq(Arc::as_ptr(before), step.as_ptr()))
}

#[derive(Default)]
pub struct AnswerSteps(Mutex<HashMap<String, AnswerStep>>);

impl AnswerSteps {
    pub fn remember(&self, id: &str, step: AnswerStep) {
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
