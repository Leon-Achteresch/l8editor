use super::overlay::{Change, rebase, rebase_host};
use super::policy::{self, Budget, MAX_GROWTH, TOO_BIG, TOO_SLOW, weight};
use super::protocol::{Answer, Order, Role, Steps};
use super::view;
use l8engine_automation::Backend;
use l8engine_engine::effects::linked_file::without_choosing;
use l8engine_engine::project::Project;
use l8engine_engine::render::budget::{limited, out_of_time};
use l8engine_engine::{EditorState, Event, History, KeyMove, Services, Session};
use serde_json::Value;
use std::collections::HashMap;
use std::io;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const WATCHING: &str = "Du siehst in dieser Sitzung nur zu.";
const BROKEN: &str = "Die Engine hat diese Änderung abgebrochen.";
const GONE: &str = "Das hat gerade jemand anderes gelöscht.";
const MAX_HISTORY_BYTES: i64 = 64 << 20;
const MAX_ANSWER_BYTES: i64 = 1 << 20;
const MAX_LEFT: usize = 100;
pub const MAX_LEFT_BYTES: i64 = 256 << 20;
const MAX_ERROR_LETTERS: usize = 400;

#[derive(Default)]
struct Seat {
    state: EditorState,
    history: History,
    key_move: Option<KeyMove>,
    origin: History,
    behind: Option<Arc<Project>>,
    weights: Vec<i64>,
}

impl Seat {
    fn remember(&mut self, before: &Arc<Project>, bytes: i64) {
        self.history.branches.clear();
        let steps = &mut self.history.undo;
        if steps.last().is_some_and(|(_, state)| Arc::ptr_eq(state, before)) {
            self.weights.push(bytes);
            self.weights.drain(..self.weights.len().saturating_sub(steps.len()));
        } else {
            self.weights.truncate(steps.len());
        }
        let mut held = 0;
        let kept = self.weights.iter().rev().take_while(|bytes| {
            held += **bytes;
            held <= MAX_HISTORY_BYTES
        });
        let surplus = self.weights.len().saturating_sub(kept.count().max(1));
        steps.drain(..surplus.min(steps.len()));
        self.weights.drain(..surplus);
    }

    fn catch_up(&mut self, current: &Arc<Project>) {
        if let Some(before) = self.behind.take() {
            let change = Change { before: &before, after: current };
            rebase(&mut self.history, &change, current);
            rebase(&mut self.origin, &change, current);
        }
    }
}

pub struct Desk {
    seats: HashMap<u32, Seat>,
    project: Arc<Project>,
    epoch: u64,
    engine_revision: u64,
    grown: i64,
    pub revision: u64,
}

pub enum Seen {
    Nothing,
    Changed,
    OtherProject,
}

struct NoFiles;

fn closed<T>() -> io::Result<T> {
    Err(io::ErrorKind::PermissionDenied.into())
}

impl Services for NoFiles {
    fn read_file(&self, _: &str) -> io::Result<Vec<u8>> {
        closed()
    }
    fn write_file(&self, _: &str, _: &[u8]) -> io::Result<()> {
        closed()
    }
    fn store_file(&self, _: &str, _: &[u8]) -> io::Result<()> {
        closed()
    }
    fn exists(&self, _: &str) -> bool {
        false
    }
    fn stamp(&self, _: &str) -> Option<(u64, u128)> {
        None
    }
    fn list_dir(&self, _: &str) -> Vec<String> {
        Vec::new()
    }
    fn is_dir(&self, _: &str) -> bool {
        false
    }
}

impl Desk {
    pub fn new(session: &Session) -> Self {
        Self {
            seats: HashMap::new(),
            project: session.project.clone(),
            epoch: session.script_ui.project_epoch,
            engine_revision: session.revision,
            grown: 0,
            revision: 1,
        }
    }

    pub fn project(&self) -> &Arc<Project> {
        &self.project
    }

    pub fn epoch(&self) -> u64 {
        self.epoch
    }

    pub fn seat(&mut self, guest: u32) {
        self.seats.entry(guest).or_default();
    }

    pub fn clear(&mut self, guest: u32) {
        self.seats.remove(&guest);
    }

    pub fn retire(&mut self, guest: u32) -> bool {
        let Some(seat) = self.seats.get_mut(&guest) else {
            return false;
        };
        *seat = Seat { origin: std::mem::take(&mut seat.origin), behind: seat.behind.take(), ..Default::default() };
        seat.catch_up(&self.project);
        !seat.origin.undo.is_empty()
    }

    pub fn surplus(&mut self, left: &[u32], most: i64) -> Vec<u32> {
        let mut held: Vec<(i64, u32)> = vec![];
        for id in left {
            let Some(seat) = self.seats.get_mut(id) else { continue };
            seat.catch_up(&self.project);
            let bytes = seat.origin.undo.last().map_or(0, |(_, state)| policy::exchanged(&self.project, state).0);
            held.push((bytes, *id));
        }
        let mut forgotten: Vec<u32> = held.drain(..held.len().saturating_sub(MAX_LEFT)).map(|(_, id)| id).collect();
        held.sort_unstable();
        while held.iter().map(|(bytes, _)| bytes).sum::<i64>() > most {
            forgotten.extend(held.pop().map(|(_, id)| id));
        }
        forgotten
    }

    pub fn steps(&self, guest: u32) -> Steps {
        let label = |line: &[(String, Arc<Project>)]| line.last().map(|(label, _)| label.clone());
        self.seats.get(&guest).map(|seat| Steps { undo: label(&seat.history.undo), redo: label(&seat.history.redo) }).unwrap_or_default()
    }

    pub fn observe(&mut self, session: &mut Session) -> Seen {
        if session.script_ui.project_epoch != self.epoch {
            return Seen::OtherProject;
        }
        if !Arc::ptr_eq(&session.project, &self.project) {
            self.settle(session, None);
        } else if session.revision != self.engine_revision {
            self.engine_revision = session.revision;
            self.revision += 1;
        } else {
            return Seen::Nothing;
        }
        Seen::Changed
    }

    pub fn run(&mut self, backend: &mut Backend, guest: u32, role: Role, order: Order, stop: &Arc<AtomicBool>) -> Answer {
        let Order { seq, command, params, view } = order;
        let refused = |revision, error: &str| Answer { seq, revision, result: None, error: Some(error.into()), view: view::View::new() };
        if role != Role::Edit {
            return refused(self.revision, WATCHING);
        }
        if let Err(error) = policy::allow(&command, &params) {
            return refused(self.revision, error);
        }
        let (Some(mut seat), Some(session)) = (self.seats.remove(&guest), backend.session()) else {
            return refused(self.revision, BROKEN);
        };
        if let Err(error) = view::adopt(&mut seat.state, view) {
            self.seats.insert(guest, seat);
            return refused(self.revision, &error);
        }
        let before = session.project.clone();
        seat.catch_up(&self.project);
        let history = seat.history.clone();
        exchange(session, &mut seat);
        session.sanitize_state();
        let sent = view::capture(&session.state);
        let missing = names_missing(session, &command, &params);
        let restores = policy::restores(&command);
        let ran = without_reach(backend, &command, params, Budget::new(self.grown, stop.clone()));
        let Some(session) = backend.session() else {
            return refused(self.revision, BROKEN);
        };
        let accept = if restores { policy::accept_restored } else { policy::accept };
        let ran = ran.and_then(|value| accept(&before, &session.project).map(|()| value).map_err(str::to_owned));
        let (added, removed) = if ran.is_ok() { policy::exchanged(&before, &session.project) } else { (0, 0) };
        let grown = self.grown + added - removed;
        let ran = if grown > MAX_GROWTH && added > removed && !restores { ran.and(Err(TOO_BIG.into())) } else { ran };
        if ran.is_err() && !Arc::ptr_eq(&before, &session.project) {
            session.project = before.clone();
            session.history = history;
            session.sanitize_state();
            session.bump();
        }
        if ran.is_ok() {
            self.grown = grown;
        }
        let returned = view::changes(&sent, view::capture(&session.state));
        exchange(session, &mut seat);
        session.sanitize_state();
        if !Arc::ptr_eq(&session.project, &before) {
            seat.remember(&before, added.max(removed));
        }
        if !Arc::ptr_eq(&session.project, &self.project) && seat.origin.undo.is_empty() {
            seat.origin.undo.push((command, self.project.clone()));
        }
        self.seats.insert(guest, seat);
        if !Arc::ptr_eq(&session.project, &self.project) {
            self.settle(session, Some(guest));
        }
        let (result, error) = match ran {
            Ok(value) => (Some(value), None),
            Err(_) if missing => (None, Some(GONE.into())),
            Err(error) => (None, Some(error.chars().take(MAX_ERROR_LETTERS).collect())),
        };
        let result = result.filter(|value| weight(value) <= MAX_ANSWER_BYTES);
        let view = if weight(&returned) <= MAX_ANSWER_BYTES { returned } else { view::View::new() };
        Answer { seq, revision: self.revision, result, error, view }
    }

    pub fn take_back(&mut self, session: &mut Session, guest: u32, label: &str) -> bool {
        let Some(seat) = self.seats.get_mut(&guest) else {
            return false;
        };
        seat.catch_up(&self.project);
        let Some((_, target)) = seat.origin.undo.pop() else {
            return false;
        };
        seat.history.clear();
        let levels = session.prefs.general.undo_levels.max(1) as usize;
        session.history.record(label, session.project.clone(), levels);
        self.grown += policy::growth(&session.project, &target);
        session.project = target;
        session.sanitize_state();
        session.bump();
        self.settle(session, None);
        true
    }

    fn settle(&mut self, session: &mut Session, author: Option<u32>) {
        if session.project.next_id < self.project.next_id {
            Arc::make_mut(&mut session.project).next_id = self.project.next_id;
        }
        let before = std::mem::replace(&mut self.project, session.project.clone());
        if author.is_some() {
            rebase_host(session, &Change { before: &before, after: &self.project }, &self.project);
        }
        for (_, seat) in self.seats.iter_mut().filter(|(guest, _)| Some(**guest) != author) {
            seat.behind.get_or_insert_with(|| before.clone());
        }
        self.engine_revision = session.revision;
        self.revision += 1;
    }
}

fn exchange(session: &mut Session, seat: &mut Seat) {
    std::mem::swap(&mut session.state, &mut seat.state);
    std::mem::swap(&mut session.history, &mut seat.history);
    std::mem::swap(&mut session.key_move, &mut seat.key_move);
}

fn without_reach(backend: &mut Backend, command: &str, params: Value, budget: Budget) -> Result<Value, String> {
    let Some(session) = backend.session() else {
        return Err(BROKEN.into());
    };
    let services = std::mem::replace(&mut session.services, Arc::new(NoFiles));
    let (importer, exporter) = (session.importer.take(), session.exporter.take());
    let (script, plugin_loader, learn) = (session.script.take(), session.plugin_loader.take(), session.learn.take());
    let (config, prefs) = (session.config.take(), session.prefs.clone());
    let (journal, events) = (std::mem::take(&mut session.journal), std::mem::take(&mut session.events));
    let deadline = budget.deadline();
    session.edit_guard = Some(Arc::new(move |before: &Project, after: &Project| budget.check(before, after).map_err(str::to_owned)));
    let ran = catch_unwind(AssertUnwindSafe(|| {
        limited(Some(deadline), || {
            let answer = without_choosing(|| backend.exec(command, params));
            if out_of_time() { Err(TOO_SLOW.to_string()) } else { answer.map_err(|error| error.to_string()) }
        })
    }));
    if let Some(session) = backend.session() {
        session.services = services;
        (session.importer, session.exporter) = (importer, exporter);
        (session.script, session.plugin_loader, session.learn) = (script, plugin_loader, learn);
        (session.config, session.prefs, session.edit_guard) = (config, prefs, None);
        session.journal = journal;
        let purges = std::mem::replace(&mut session.events, events).into_iter().filter(|event| matches!(event, Event::PurgeCaches));
        session.events.extend(purges);
    }
    ran.unwrap_or_else(|_| Err(BROKEN.into()))
}

fn names_missing(session: &Session, command: &str, params: &Value) -> bool {
    let steps = params.get("steps").and_then(Value::as_array).filter(|_| command == "engine.batch");
    let named = |params: &Value| {
        let comp = params.get("comp").and_then(Value::as_u64).map(l8engine_engine::project::ItemId).or(session.state.active_comp);
        let Some(comp) = comp.and_then(|id| session.project.comp(id)) else {
            return params.get("comp").is_some_and(Value::is_u64);
        };
        let one = params.get("layer").into_iter();
        let many = params.get("layers").and_then(Value::as_array).into_iter().flatten();
        one.chain(many).filter_map(Value::as_u64).any(|id| comp.layer(l8engine_engine::project::LayerId(id)).is_none())
    };
    match steps {
        Some(steps) => steps.iter().filter_map(|step| step.get("params")).any(named),
        None => named(params),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::collab::locked;
    use crate::collab::projection::each_property;
    use crate::collab::tests::{room, support::LUT_EFFECT};
    use l8engine_engine::effects::linked_file::is_followed;
    use serde_json::json;
    use std::sync::Mutex;

    fn order(desk: &mut Desk, backend: &mut Backend, guest: u32, command: &str, params: Value) -> Result<Value, String> {
        desk.seat(guest);
        let view = view::capture(&backend.session().unwrap().state);
        let answer = desk.run(backend, guest, Role::Edit, Order { seq: 1, command: command.into(), params, view }, &Arc::default());
        answer.error.map_or(Ok(answer.result.unwrap_or_default()), Err)
    }

    fn studio() -> (Backend, Vec<u64>) {
        let mut backend = Backend::headless(l8engine_host::session());
        backend.exec("comp.new", json!({"width":64,"height":36})).unwrap();
        let layers = ["klein", &"groß".repeat(20_000), &"mittel".repeat(5_000)]
            .map(|text| backend.exec("layer.newText", json!({"text":text})).unwrap()["layer"].as_u64().unwrap());
        (backend, layers.to_vec())
    }

    #[test]
    fn what_most_people_who_left_did_stays_known_and_the_largest_goes_first() {
        room::share();
        let (mut backend, layers) = studio();
        let mut desk = Desk::new(backend.session().unwrap());
        for (guest, layer) in (1..).zip(&layers) {
            order(&mut desk, &mut backend, guest, "edit.clear", json!({"layers":[layer]})).unwrap();
            assert!(desk.retire(guest));
        }
        assert_eq!(desk.surplus(&[1, 2, 3], MAX_LEFT_BYTES), [0; 0]);
        assert_eq!(desk.surplus(&[1, 2, 3], 60_000), [2]);
        assert_eq!(desk.surplus(&[1, 2, 3], 25_000), [2, 3]);
        let desk = Mutex::new(desk);
        for guest in [3, 1, 2] {
            assert!(locked(&desk).take_back(backend.session().unwrap(), guest, "Zurück"));
        }
        assert_eq!(backend.session().unwrap().project.comps().map(|(_, comp)| comp.layers.len()).sum::<usize>(), 3);
    }

    #[test]
    fn more_people_than_are_remembered_forget_the_first() {
        room::share();
        let (mut backend, layers) = studio();
        let mut desk = Desk::new(backend.session().unwrap());
        let guests: Vec<u32> = (1..=MAX_LEFT as u32 + 2).collect();
        for guest in &guests {
            order(&mut desk, &mut backend, *guest, "layer.rename", json!({"layer":layers[0],"name":format!("Name {guest}")})).unwrap();
            assert!(desk.retire(*guest));
        }
        assert_eq!(desk.surplus(&guests, MAX_LEFT_BYTES), [1, 2]);
    }

    #[test]
    fn no_order_of_a_guest_marks_a_file_as_chosen() {
        room::share();
        let (mut backend, layers) = studio();
        let mut desk = Desk::new(backend.session().unwrap());
        backend.exec("effect.apply", json!({"layers":[layers[0]],"effect":LUT_EFFECT})).unwrap();
        let mut lut = 0;
        let project = backend.session().unwrap().project.clone();
        each_property(&project.comps().next().unwrap().1.layer(l8engine_engine::project::LayerId(layers[0])).unwrap().props, &mut |property| {
            if property.match_id.ends_with("lut") {
                lut = property.uid;
            }
        });
        desk.observe(backend.session().unwrap());
        let share = |name: &str| format!(r"\\collab.invalid\{name}\look.cube");
        let set = |name: &str| json!({"layer":layers[0],"prop":lut,"value":share(name)});
        assert!(order(&mut desk, &mut backend, 1, "prop.set", set("direct")).is_err());
        assert!(order(&mut desk, &mut backend, 1, "engine.batch", json!({"steps":[{"command":"prop.set","params":set("batch")}]})).is_err());
        assert!(!is_followed(&share("direct")) && !is_followed(&share("batch")));
        backend.exec("prop.set", set("host")).unwrap();
        assert!(is_followed(&share("host")));
    }
}
