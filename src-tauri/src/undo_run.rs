use l8engine_automation::Backend;
use l8engine_engine::project::Project;
use l8engine_engine::{History, Session};
use std::sync::{Arc, Mutex, Weak};

pub const ANSWER_LABEL: &str = "AI Agent";
pub const PROGRAM_LABEL: &str = "MCP";

pub type UndoStep = Weak<Project>;

struct Mark {
    project: Arc<Project>,
    history: History,
    epoch: u64,
}

struct Open {
    start: Mark,
    own: History,
    left: Weak<Project>,
    top: Option<UndoStep>,
    recorded: bool,
}

#[derive(Default)]
struct Steps {
    open: Option<Open>,
    recorded: Vec<UndoStep>,
}

#[derive(Clone)]
pub struct UndoRun {
    label: &'static str,
    steps: Arc<Mutex<Steps>>,
}

impl Mark {
    fn of(session: &Session) -> Self {
        Self { project: session.project.clone(), history: session.history.clone(), epoch: session.script_ui.project_epoch }
    }

    fn knows(&self, state: &Arc<Project>) -> bool {
        let branches = self.history.branches.iter().flat_map(|branch| &branch.steps);
        self.history.undo.iter().chain(&self.history.redo).chain(branches).any(|(_, known)| Arc::ptr_eq(known, state))
    }
}

impl Open {
    fn continues_at(&self, now: &Mark) -> bool {
        self.start.epoch == now.epoch && self.left.as_ptr() == Arc::as_ptr(&now.project) && self.top.as_ref().map(Weak::as_ptr) == top(&now.history).map(Arc::as_ptr)
    }
}

impl UndoRun {
    pub fn labelled(label: &'static str) -> Self {
        Self { label, steps: Arc::default() }
    }

    pub fn join<T>(&self, backend: &mut Backend, work: impl FnOnce(&mut Backend) -> T) -> T {
        let Some(session) = backend.session() else { return work(backend) };
        let shown = Mark::of(session);
        let open = self.steps.lock().ok().and_then(|mut steps| steps.open.take()).filter(|open| open.continues_at(&shown));
        match &open {
            Some(open) => session.history = open.own.clone(),
            None => session.history.merge_key = None,
        }
        let before = shape(&session.history);
        let result = work(backend);
        if let (Some(session), Ok(mut steps)) = (backend.session(), self.steps.lock()) {
            let stepped = shape(&session.history) != before;
            self.record(&mut steps, session, shown, open, stepped);
        }
        result
    }

    fn record(&self, steps: &mut Steps, session: &mut Session, shown: Mark, open: Option<Open>, stepped: bool) {
        let own = session.history.clone();
        if !stepped && (open.is_none() || Arc::ptr_eq(&session.project, &shown.project)) {
            session.history = shown.history;
            steps.open = open.map(|open| Open { own, ..open });
            return;
        }
        let continued = open.is_some();
        let (start, recorded) = open.map_or((shown, false), |open| (open.start, open.recorded));
        let untouched = Arc::ptr_eq(&session.project, &start.project);
        let started = top(&own).is_some_and(|state| Arc::ptr_eq(state, &session.project));
        let replaced = session.script_ui.project_epoch != start.epoch;
        let purged = own.undo.is_empty() && own.redo.is_empty() && own.branches.is_empty();
        let elsewhere = if untouched { !continued && !started } else { start.knows(&session.project) };
        if replaced || purged || elsewhere {
            return;
        }
        if !untouched {
            session.history = start.history.clone();
            session.history.record(self.label, start.project.clone(), session.prefs.general.undo_levels.max(1) as usize);
            if !steps.recorded.iter().any(|step| step.as_ptr() == Arc::as_ptr(&start.project)) {
                steps.recorded.push(Arc::downgrade(&start.project));
            }
        } else if !started {
            session.history = start.history.clone();
        }
        let (left, top) = (Arc::downgrade(&session.project), top(&session.history).map(Arc::downgrade));
        steps.open = Some(Open { start, own, left, top, recorded: recorded || !untouched });
    }

    pub fn only_step(&self, session: &Session) -> Option<UndoStep> {
        let steps = self.steps.lock().ok()?;
        let undoable = |step: &&UndoStep| session.history.undo.iter().any(|(_, before)| Arc::as_ptr(before) == step.as_ptr());
        let mut kept = steps.recorded.iter().filter(undoable);
        let step = kept.next()?;
        kept.next().is_none().then(|| step.clone())
    }
}

fn top(history: &History) -> Option<&Arc<Project>> {
    history.undo.last().map(|(_, before)| before)
}

fn shape(history: &History) -> (Option<*const Project>, usize, usize, usize) {
    (top(history).map(Arc::as_ptr), history.undo.len(), history.redo.len(), history.branches.len())
}
