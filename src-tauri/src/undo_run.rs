use l8engine_automation::Backend;
use l8engine_engine::Session;
use l8engine_engine::agents::AgentChange;
pub use l8engine_engine::agents::{ANSWER_LABEL, PROGRAM_LABEL};
use l8engine_engine::project::Project;
use std::panic::{AssertUnwindSafe, catch_unwind, resume_unwind};
use std::sync::{Arc, Mutex, Weak};

pub type UndoStep = Weak<Project>;

#[derive(Clone)]
pub struct UndoRun {
    label: &'static str,
    made: Arc<Mutex<Made>>,
}

#[derive(Default)]
struct Made {
    steps: Vec<UndoStep>,
    mixed: bool,
    rebases: Option<u64>,
}

impl UndoRun {
    pub fn labelled(label: &'static str) -> Self {
        Self { label, made: Arc::default() }
    }

    pub fn join<T>(&self, backend: &mut Backend, work: impl FnOnce(&mut Backend) -> T) -> T {
        if let Some(session) = backend.session() {
            if let Ok(mut made) = self.made.lock() {
                made.meet(session.history.rebases);
            }
            let fresh = self.label == ANSWER_LABEL && self.made.lock().is_ok_and(|made| made.in_history(session).next().is_none());
            session.begin_agent_call(self.label, fresh);
        }
        let result = catch_unwind(AssertUnwindSafe(|| work(backend)));
        if let (Some(session), Ok(mut made)) = (backend.session(), self.made.lock()) {
            made.note(session.end_agent_call());
        }
        result.unwrap_or_else(|panic| resume_unwind(panic))
    }

    pub fn begun(&self) -> Vec<UndoStep> {
        self.made.lock().map(|made| made.steps.clone()).unwrap_or_default()
    }

    pub fn only_step(&self, session: &Session) -> Option<UndoStep> {
        let made = self.made.lock().ok()?;
        let mut kept = made.in_history(session);
        let (step, label) = kept.next()?;
        (kept.next().is_none() && !made.mixed && label == self.label).then(|| step.clone())
    }
}

#[cfg(test)]
#[path = "undo_run_tests.rs"]
mod tests;

impl Made {
    fn meet(&mut self, rebases: u64) {
        self.mixed |= self.rebases.replace(rebases).is_some_and(|known| known != rebases);
    }

    fn in_history<'a>(&'a self, session: &'a Session) -> impl Iterator<Item = (&'a UndoStep, &'a str)> {
        self.steps.iter().filter_map(|step| {
            let kept = session.history.undo.iter().find(|(_, before)| Arc::as_ptr(before) == step.as_ptr())?;
            Some((step, kept.0.as_str()))
        })
    }

    fn owns(&self, step: &UndoStep) -> bool {
        self.steps.iter().any(|known| known.ptr_eq(step))
    }

    fn note(&mut self, change: AgentChange) {
        self.mixed |= change.removed.iter().chain(&change.joined).any(|step| !self.owns(step));
        self.steps.extend(change.begun.filter(|step| !self.owns(step)));
    }
}
