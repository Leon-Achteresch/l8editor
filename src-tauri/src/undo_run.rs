use crate::ai::answer_undo::{Mark, fold};
use l8engine_automation::Backend;
use l8engine_engine::project::Project;
use std::sync::{Arc, Mutex, Weak};

pub const RUN_LABEL: &str = "MCP";

#[derive(Clone, Default)]
pub struct UndoRun(Arc<Mutex<Option<Open>>>);

struct Open {
    start: Mark,
    left: Weak<Project>,
}

impl Open {
    fn continues_at(&self, now: &Mark) -> bool {
        let untouched = std::ptr::eq(self.left.as_ptr(), Arc::as_ptr(&now.project));
        let on_top = now.history.undo.last().is_some_and(|(label, before)| label == RUN_LABEL && Arc::ptr_eq(before, &self.start.project));
        untouched && on_top && self.start.epoch == now.epoch
    }
}

impl UndoRun {
    pub fn join<T>(&self, backend: &mut Backend, work: impl FnOnce(&mut Backend) -> T) -> T {
        let before = backend.session().map(|session| Mark::of(session));
        let result = work(backend);
        if let (Some(before), Some(session), Ok(mut open)) = (before, backend.session(), self.0.lock()) {
            if Arc::ptr_eq(&session.project, &before.project) {
                return result;
            }
            let start = open.take().filter(|run| run.continues_at(&before)).map_or_else(|| before.clone(), |run| run.start);
            if !before.knows(&session.project) && fold(session, start.clone(), RUN_LABEL).is_some() {
                *open = Some(Open { start, left: Arc::downgrade(&session.project) });
            }
        }
        result
    }
}
