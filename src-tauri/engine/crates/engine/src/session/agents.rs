use std::collections::BTreeMap;
use std::sync::{Arc, Weak};

use l8engine_project::Project;

use crate::{Event, History, Session};

pub const ANSWER_LABEL: &str = "AI Agent";
pub const PROGRAM_LABEL: &str = "MCP";
pub const SHARED_LABEL: &str = "AI Agent + MCP";
pub const ANSWERS_LABEL: &str = "AI Agent, several answers";

const ROOM: usize = 3;
const KEPT_OUTCOMES: usize = 50;

type Step = (String, Arc<Project>);

#[derive(Clone)]
pub struct AgentTrail {
    own: History,
    base: Option<Weak<Project>>,
    end: Weak<Project>,
}

#[derive(Default)]
pub struct Agents {
    call: Option<AgentCall>,
    origins: BTreeMap<&'static str, Origin>,
    runs: u64,
    outcomes: Vec<(String, String)>,
    pub(crate) batching: bool,
}

struct AgentCall {
    outer: History,
    tail: usize,
    project: Arc<Project>,
    label: &'static str,
    fresh: bool,
    epoch: u64,
    before: Shape,
}

#[derive(Debug, Default)]
pub struct AgentChange {
    pub begun: Option<Weak<Project>>,
    pub joined: Option<Weak<Project>>,
    pub removed: Vec<Weak<Project>>,
}

#[derive(Clone, Default)]
pub(crate) struct Origin {
    run: u64,
    pub(crate) owner: Option<&'static str>,
    since: Option<Weak<Project>>,
    start: Option<Weak<Project>>,
    streams: bool,
    undone: bool,
}

impl Origin {
    fn awaits_a_step(&self) -> bool {
        self.streams && self.owner.is_some() && self.since.is_none()
    }
}

struct Shape {
    states: Vec<Weak<Project>>,
    counts: [usize; 2],
}

impl PartialEq for Shape {
    fn eq(&self, other: &Self) -> bool {
        self.counts == other.counts && self.states.len() == other.states.len() && self.states.iter().zip(&other.states).all(|(one, other)| one.ptr_eq(other))
    }
}

pub(crate) fn is_agent(label: &str) -> bool {
    [ANSWER_LABEL, PROGRAM_LABEL, SHARED_LABEL, ANSWERS_LABEL].contains(&label)
}

fn shared_label(one: &str, other: &str) -> &'static str {
    if [one, other].iter().all(|label| [ANSWER_LABEL, ANSWERS_LABEL].contains(label)) { ANSWERS_LABEL } else { SHARED_LABEL }
}

fn is_state(state: &Weak<Project>, project: &Arc<Project>) -> bool {
    std::ptr::eq(state.as_ptr(), Arc::as_ptr(project))
}

fn shape(history: &History) -> Shape {
    let states = history.undo.iter().chain(&history.redo).map(|(_, state)| Arc::downgrade(state)).collect();
    Shape { states, counts: [history.undo.len(), history.branches.len()] }
}

fn position(steps: &[Step], base: &Weak<Project>) -> Option<usize> {
    steps.iter().position(|(_, state)| is_state(base, state))
}

impl AgentTrail {
    fn resume(&self, top: Option<&Step>) -> Option<History> {
        match (&self.base, top) {
            (Some(base), Some((_, state))) if is_state(base, state) => Some(self.own.clone()),
            (None, top) => Some(History { undo: top.cloned().into_iter().collect(), ..self.own.clone() }),
            _ => None,
        }
    }

    pub(crate) fn objects(&mut self, current: &Arc<Project>) -> usize {
        let end = self.end.upgrade();
        self.own.objects(end.as_ref().unwrap_or(current))
    }
}

impl History {
    pub(crate) fn follow_state(&mut self, old: &Arc<Project>, new: &Arc<Project>) {
        for branch in self.branches.iter_mut().filter(|branch| Arc::ptr_eq(&branch.parent, old)) {
            branch.parent = new.clone();
        }
        if let Some(trail) = self.trail.as_deref_mut().filter(|trail| is_state(&trail.end, old)) {
            trail.end = Arc::downgrade(new);
        }
    }

    fn grows_a_branch(&self, state: &Arc<Project>) -> bool {
        self.branches.iter().any(|branch| Arc::ptr_eq(&branch.parent, state))
    }

    fn left_behind(&self, base: &Weak<Project>, project: &Arc<Project>) -> bool {
        let branches = self.branches.iter().flat_map(|branch| branch.steps.iter().map(|(_, state)| state).chain([&branch.parent]));
        let known = self.redo.iter().map(|(_, state)| state).chain([project]).chain(branches);
        position(&self.undo, base).is_none() && known.into_iter().any(|state| is_state(base, state))
    }

    fn agent_tail(&self, project: &Arc<Project>) -> usize {
        if !self.redo.is_empty() {
            return 0;
        }
        let mut after = project;
        let mut tail = 0;
        for (label, state) in self.undo.iter().rev() {
            if !is_agent(label) || self.grows_a_branch(after) {
                break;
            }
            tail += 1;
            after = state;
        }
        tail
    }

    fn of_agents(&self, tail: usize, project: &Arc<Project>, fresh: bool) -> History {
        let mut steps = self.undo[self.undo.len() - tail..].to_vec();
        let top = steps.pop();
        let trail = self.trail.as_deref().filter(|trail| is_state(&trail.end, project));
        let resumed = trail.and_then(|trail| trail.resume(top.as_ref()));
        let mut own = resumed.unwrap_or_else(|| History { undo: top.into_iter().collect(), ..History::default() });
        steps.append(&mut own.undo);
        own.undo = steps;
        if fresh {
            own.merge_key = None;
        }
        own
    }

    pub(crate) fn limit_undo(&mut self, levels: usize) {
        let mut own = self.undo.iter().filter(|(label, _)| !is_agent(label)).count();
        let extra = self
            .undo
            .iter()
            .take_while(|(label, _)| {
                let spare = own > levels;
                own -= usize::from(spare && !is_agent(label));
                spare
            })
            .count();
        self.undo.drain(..extra);
        while self.undo.len() > levels.saturating_mul(ROOM) && self.join_agent_steps() {}
    }

    pub(crate) fn join_agent_steps(&mut self) -> bool {
        let agents = |index: usize| is_agent(&self.undo[index - 1].0) && is_agent(&self.undo[index].0);
        let Some(index) = (1..self.undo.len()).find(|index| agents(*index) && !self.grows_a_branch(&self.undo[*index].1)) else { return false };
        let (label, state) = self.undo.remove(index);
        let (kept, base) = &mut self.undo[index - 1];
        if label != PROGRAM_LABEL || *kept != label {
            *kept = shared_label(kept, &label).into();
        }
        self.joined.push((Arc::downgrade(&state), Arc::downgrade(base)));
        true
    }

    fn state_after(&self, base: &Weak<Project>, project: &Arc<Project>) -> Option<Arc<Project>> {
        let index = position(&self.undo, base)?;
        Some(self.undo.get(index + 1).map_or(project, |(_, state)| state).clone())
    }

    fn rewrite_line(&mut self, from: usize, done: &mut Rewritten, change: &dyn Fn(&mut Project)) {
        let line = self.undo[from..].iter_mut().chain(&mut self.redo);
        line.for_each(|(_, state)| done.rewrite(state, change));
        let mut waiting: Vec<_> = self.branches.iter_mut().collect();
        while let Some(index) = waiting.iter().position(|branch| done.knows(&Arc::downgrade(&branch.parent))) {
            let branch = waiting.swap_remove(index);
            done.rewrite(&mut branch.parent, change);
            branch.steps.iter_mut().for_each(|(_, state)| done.rewrite(state, change));
        }
    }

    fn rewrite_after(&mut self, base: &Weak<Project>, start: Option<&Weak<Project>>, project: &mut Arc<Project>, change: &dyn Fn(&mut Project)) -> Rewritten {
        let from = position(&self.undo, base).map_or(0, |index| index + 1);
        let mut done = Rewritten::default();
        done.rewrite(project, change);
        self.rewrite_line(from, &mut done, change);
        if let Some(trail) = &mut self.trail {
            let from = if trail.base.as_ref().is_some_and(|state| state.ptr_eq(base)) {
                start.and_then(|start| position(&trail.own.undo, start)).map(|index| index + 1)
            } else {
                done.knows(&trail.end).then_some(0)
            };
            if let Some(from) = from {
                trail.own.rewrite_line(from, &mut done, change);
            }
            trail.base.iter_mut().chain([&mut trail.end]).for_each(|state| done.follow(state));
        }
        done
    }
}

#[derive(Default)]
struct Rewritten(Vec<(Arc<Project>, Arc<Project>)>);

impl Rewritten {
    fn knows(&self, state: &Weak<Project>) -> bool {
        self.0.iter().any(|(old, _)| is_state(state, old))
    }

    fn rewrite(&mut self, state: &mut Arc<Project>, change: &dyn Fn(&mut Project)) {
        if let Some((_, new)) = self.0.iter().find(|(old, _)| Arc::ptr_eq(old, state)) {
            *state = new.clone();
            return;
        }
        let old = state.clone();
        change(Arc::make_mut(state));
        self.0.push((old, state.clone()));
    }

    fn follow(&self, state: &mut Weak<Project>) {
        if let Some((_, new)) = self.0.iter().find(|(old, _)| is_state(state, old)) {
            *state = Arc::downgrade(new);
        }
    }
}

impl Session {
    pub fn begin_agent_call(&mut self, label: &'static str, fresh: bool) {
        self.end_agent_call();
        let outer = std::mem::take(&mut self.history);
        let tail = outer.agent_tail(&self.project);
        self.history = outer.of_agents(tail, &self.project, fresh);
        let before = shape(&self.history);
        self.agents.call = Some(AgentCall { outer, tail, project: self.project.clone(), label, fresh, epoch: self.script_ui.project_epoch, before });
    }

    pub fn end_agent_call(&mut self) -> AgentChange {
        let Some(mut call) = self.agents.call.take() else { return AgentChange::default() };
        if self.script_ui.project_epoch != call.epoch {
            return AgentChange::default();
        }
        let own = std::mem::replace(&mut self.history, std::mem::take(&mut call.outer));
        let changed = !Arc::ptr_eq(&self.project, &call.project);
        let stepped = shape(&own) != call.before;
        let merged = !stepped && changed && call.tail > 0 && own.merge_key.is_some();
        if !merged && !(stepped && changed) {
            self.history.follow_state(&call.project, &self.project);
            return AgentChange::default();
        }
        let change = self.keep_agent_steps(own, &call);
        self.stop_undone_analyses(&[]);
        change
    }

    fn keep_agent_steps(&mut self, mut own: History, call: &AgentCall) -> AgentChange {
        let (tail, found, label) = (call.tail, &call.project, call.label);
        let history = &mut self.history;
        history.joined.append(&mut own.joined);
        let older = history.undo.len() - tail;
        let has = |state: &Arc<Project>| own.undo.iter().any(|(_, known)| Arc::ptr_eq(known, state));
        let bottom = history.undo.get(older).map_or(found, |(_, state)| state);
        let trimmed = match own.undo.first() {
            Some((_, state)) => call.before.counts[0] > 0 && !is_state(&call.before.states[0], state),
            None => !Arc::ptr_eq(bottom, &self.project),
        };
        let kept = if trimmed { tail } else { history.undo[older..].iter().take_while(|(_, base)| has(base)).count() };
        let begins = (trimmed || !own.undo.is_empty()) && (kept == 0 || (call.fresh && kept == tail && (trimmed || has(found))));
        let grew = trimmed || own.undo.len() > kept;
        let removed = history.undo.drain(older + kept..).map(|(_, base)| Arc::downgrade(&base)).collect();
        let mut change = AgentChange { removed, ..AgentChange::default() };
        if begins {
            history.abandon_redo(found);
            history.undo.push((label.to_string(), found.clone()));
        }
        history.merge_key = None;
        let base = history.undo.last_mut().filter(|_| begins || kept > 0).map(|(shown, base)| {
            if grew && shown != label {
                *shown = shared_label(shown, label).into();
            }
            Arc::downgrade(base)
        });
        if begins {
            change.begun = base.clone();
        } else if grew {
            change.joined = base.clone();
        }
        if let Some((shown, state)) = history.undo.last().filter(|_| base.is_some()) {
            match position(&own.undo, &Arc::downgrade(state)) {
                Some(start) => drop(own.undo.drain(..start)),
                None => {
                    own.undo.splice(..own.undo.len().min(1), [(shown.clone(), state.clone())]);
                }
            }
        }
        for origin in self.agents.origins.values_mut().filter(|origin| origin.awaits_a_step()) {
            origin.since = base.clone();
        }
        history.trail = Some(Box::new(AgentTrail { own, base, end: Arc::downgrade(&self.project) }));
        history.limit_undo(self.prefs.general.undo_levels.max(1) as usize);
        history.limit_memory(&self.project);
        change
    }

    pub(crate) fn agent_owner(&self) -> Option<&'static str> {
        self.agents.call.as_ref().map(|call| call.label)
    }

    pub(crate) fn note_origin(&mut self, job: &'static str) {
        self.agents.runs += 1;
        let owner = self.agent_owner();
        self.agents.origins.insert(job, Origin { run: self.agents.runs, owner, ..Origin::default() });
    }

    pub(crate) fn note_streaming_origin(&mut self, job: &'static str) {
        self.note_origin(job);
        if let Some(origin) = self.agents.origins.get_mut(job) {
            origin.streams = true;
            origin.start = Some(Arc::downgrade(&self.project));
            origin.since = origin.start.clone().filter(|_| origin.owner.is_none());
            self.project = Arc::new(Project::clone(&self.project));
        }
    }

    pub(crate) fn forget_origins(&mut self) {
        self.agents.origins.clear();
    }

    fn started_at<'a>(&self, origin: &'a Origin) -> Option<&'a Weak<Project>> {
        if self.agents.call.is_some() { origin.start.as_ref().filter(|_| origin.owner.is_some()) } else { origin.since.as_ref() }
    }

    fn follow_joined_steps(&mut self) {
        for (joined, kept) in std::mem::take(&mut self.history.joined) {
            let states = self.agents.origins.values_mut().flat_map(|origin| origin.since.iter_mut().chain(&mut origin.start));
            states.filter(|state| state.ptr_eq(&joined)).for_each(|state| *state = kept.clone());
        }
    }

    /// Keep running analyses at their step while [`History::carry`] replaces the states. Returns the
    /// states they started from; the history has to keep these. Call it before `carry`.
    pub fn carry_analyses(&mut self, carry: &mut dyn FnMut(&Arc<Project>) -> Arc<Project>) -> Vec<Arc<Project>> {
        self.follow_joined_steps();
        let mut kept = Vec::new();
        for state in self.agents.origins.values_mut().flat_map(|origin| origin.since.iter_mut().chain(&mut origin.start)) {
            let Some(old) = state.upgrade() else { continue };
            let new = carry(&old);
            *state = Arc::downgrade(&new);
            kept.push(new);
        }
        kept
    }

    pub(crate) fn analysed_states(&mut self) -> Vec<(&'static str, Arc<Project>)> {
        self.follow_joined_steps();
        let origins = self.agents.origins.iter();
        origins.filter_map(|(job, origin)| Some((*job, self.history.state_after(self.started_at(origin)?, &self.project)?))).collect()
    }

    pub(crate) fn stop_undone_analyses(&mut self, analysed: &[(&'static str, Arc<Project>)]) {
        let now = self.analysed_states();
        let moved = |job: &str| {
            let state = |states: &[(&'static str, Arc<Project>)]| states.iter().find(|(known, _)| *known == job).map(|(_, state)| Arc::as_ptr(state));
            state(analysed).zip(state(&now)).is_some_and(|(before, after)| before != after)
        };
        let left = |origin: &Origin| self.started_at(origin).is_some_and(|base| self.history.left_behind(base, &self.project));
        let undone: Vec<_> = self.agents.origins.iter().filter(|(job, origin)| moved(job) || left(origin)).map(|(job, _)| *job).collect();
        for (_, origin) in self.agents.origins.iter_mut().filter(|(job, _)| undone.contains(job)) {
            origin.undone = true;
        }
        if self.origin("track").undone {
            self.stop_track();
        }
        if self.origin("maskTrack").undone {
            self.stop_mask_track();
        }
    }

    pub(crate) fn origin(&self, job: &str) -> Origin {
        self.agents.origins.get(job).cloned().unwrap_or_default()
    }

    pub(crate) fn holds_results(&self, owner: Option<&'static str>) -> bool {
        self.agents.call.is_some() || (self.agents.batching && owner.is_some())
    }

    pub(crate) fn as_owner<T>(&mut self, owner: Option<&'static str>, work: impl FnOnce(&mut Self) -> T) -> T {
        let Some(owner) = owner.filter(|_| self.agents.call.is_none()) else { return work(self) };
        self.begin_agent_call(owner, false);
        let result = work(self);
        self.end_agent_call();
        result
    }

    pub(crate) fn deliver(&mut self, job: &'static str, work: impl FnOnce(&mut Self) -> bool) -> bool {
        let seen = self.events.len();
        let done = self.as_owner(self.origin(job).owner, work);
        self.note_outcome(job, seen);
        done
    }

    pub(crate) fn note_outcome(&mut self, job: &str, seen: usize) {
        let message = self.events.iter().skip(seen).rev().find_map(|event| match event {
            Event::Toast { message, .. } => Some(message.clone()),
            _ => None,
        });
        if let Some(message) = message {
            self.agents.outcomes.push((self.job_key(job), message));
            let extra = self.agents.outcomes.len().saturating_sub(KEPT_OUTCOMES);
            self.agents.outcomes.drain(..extra);
        }
    }

    pub(crate) fn amend(&mut self, change: impl FnOnce(&mut Project)) {
        let before = self.project.clone();
        change(Arc::make_mut(&mut self.project));
        self.history.follow_state(&before, &self.project);
    }

    pub(crate) fn write_result(&mut self, job: &str, change: &dyn Fn(&mut Project)) -> bool {
        self.follow_joined_steps();
        let origin = self.origin(job);
        if origin.undone {
            return false;
        }
        let Some(base) = origin.since.filter(|_| self.agents.call.is_none()) else {
            self.amend(change);
            return true;
        };
        let done = self.history.rewrite_after(&base, origin.start.as_ref(), &mut self.project, change);
        for origin in self.agents.origins.values_mut() {
            origin.since.iter_mut().chain(&mut origin.start).for_each(|state| done.follow(state));
        }
        true
    }

    pub fn outcome(&self, job: &str) -> Option<&str> {
        self.agents.outcomes.iter().rev().find(|(key, _)| key == job).map(|(_, message)| message.as_str())
    }

    pub(crate) fn job_key(&self, job: &str) -> String {
        format!("{job}#{}", self.origin(job).run)
    }
}

#[cfg(test)]
mod tests;
