use crate::l8engine::Engine;
use l8engine_engine::{History, Session};
use l8engine_engine::project::Project;
use std::sync::Arc;

pub const ANSWER_LABEL: &str = "AI Agent";

type Mark = (Arc<Project>, History);
type OnFold = Box<dyn FnOnce() + Send>;

pub struct AnswerUndo {
    engine: Engine,
    mark: Option<Mark>,
    on_fold: Option<OnFold>,
}

impl AnswerUndo {
    pub async fn begin(engine: &Engine, on_fold: impl FnOnce() + Send + 'static) -> Result<Self, String> {
        let receiver = engine.with(|backend| backend.session().map(|session| (session.project.clone(), session.history.clone())))?;
        let mark = tokio::task::spawn_blocking(move || receiver.recv())
            .await
            .map_err(|_| "Engine-Verbindung unterbrochen".to_string())?
            .map_err(|_| "Engine-Verbindung unterbrochen".to_string())?;
        Ok(Self { engine: engine.clone(), mark, on_fold: Some(Box::new(on_fold)) })
    }
}

impl Drop for AnswerUndo {
    fn drop(&mut self) {
        let (Some(mark), Some(on_fold)) = (self.mark.take(), self.on_fold.take()) else { return };
        let _ = self.engine.post(move |backend| {
            if backend.session().is_some_and(|session| fold(session, mark)) {
                on_fold();
            }
        });
    }
}

fn fold(session: &mut Session, (before, history): Mark) -> bool {
    if Arc::ptr_eq(&session.project, &before) || session.history.undo.is_empty() {
        return false;
    }
    let mut folded = history;
    folded.record(ANSWER_LABEL, before, session.prefs.general.undo_levels.max(1) as usize);
    session.history = folded;
    true
}
