use super::channel::{self, Hangup, Incoming, PING_INTERVAL, Receiver, Sender};
use super::code::Invite;
use super::delta;
use super::handshake::{self, Key, Refusal, Ticket};
use super::media::{Complete, Shelf};
use super::own_path::{OWN_FILE, names_own_file};
use super::policy::{MAX_COMMAND_BYTES, MAX_STATE_BYTES, TOO_BIG};
use super::projection::Projection;
use super::protocol::{self, Answer, End, FromGuest, FromHost, Order, Participant, Presence, Role, Seen, Steps};
use super::view;
use super::{Notice, PREVIEW_LIMIT, Report, encode, locked, spawn, unhex};
use crate::l8engine::Engine;
use l8engine_engine::project::{ItemId, ItemKind, Project, Resolution, limits};
use l8engine_engine::{History, Session, rekey_analyses};
use serde_json::{Value, json};
use std::collections::{BTreeMap, VecDeque};
use std::net::{SocketAddrV4, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, Weak};
use std::time::{Duration, Instant};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
const ANSWER_TIMEOUT: Duration = Duration::from_secs(10);
const RETRY_PAUSE: Duration = Duration::from_millis(700);
const RETRY_LIMIT: Duration = Duration::from_secs(120);
const SEEN_INTERVAL: Duration = Duration::from_millis(33);
const NOTICE_INTERVAL: Duration = Duration::from_millis(80);
const PROGRESS_INTERVAL: Duration = Duration::from_millis(300);
const MAX_TALK_BYTES: usize = 8 << 20;
const STATE_OPENING: &[u8] = b"{\"state\"";
const MAX_MISMATCHES: u32 = 3;
const ORDER_FRAME_BYTES: usize = 64;
const PLAN_SOURCE: &str = "sourceJson";
const UNREACHABLE: &str = "Der andere Rechner ist nicht erreichbar. Seid ihr im selben Netz, und erlaubt seine Firewall l8editor?";
const WRONG_CODE: &str = "Dieser Code gilt nicht mehr oder ist falsch. Bitte einen neuen geben lassen.";
const INTERRUPTED: &str = "Die Verbindung ist unterbrochen. Diese Änderung wurde nicht übernommen.";
const NO_ANSWER: &str = "Der Gastgeber antwortet nicht. Ob die Änderung angekommen ist, siehst du nach dem Verbinden.";
const OVER: &str = "Die gemeinsame Sitzung ist beendet.";
const REMOVED: &str = "Du wurdest aus der Sitzung entfernt.";
const PROJECT_CHANGED: &str = "Dein Projekt hat sich beim Beitreten geändert und blieb deshalb offen. Bitte speichern und noch einmal beitreten.";
const FULL: &str = "Die Sitzung ist voll.";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Phase {
    Active,
    Reconnecting,
    Ended(End),
}

#[derive(Clone, Copy, Default, PartialEq, Eq)]
struct Mark {
    revision: u64,
    epoch: u64,
}

struct Pending {
    order: Order,
    answer: Option<Answer>,
}

struct State {
    phase: Phase,
    ready: bool,
    you: u32,
    people: Vec<Participant>,
    project: String,
    own: Option<Presence>,
    own_version: u64,
    outdated: bool,
    orders: BTreeMap<u64, Pending>,
    unsent: VecDeque<u64>,
    next_seq: u64,
    hangup: Option<Hangup>,
    unpacking: bool,
    problem: Option<String>,
}

#[derive(Default)]
struct Installed {
    project: Option<Arc<Project>>,
    epoch: u64,
    host: Mark,
}

#[derive(Default)]
struct Replica {
    wire: Project,
    local: Projection,
    revision: u64,
    mismatches: u32,
    steps: Steps,
    host: Mark,
}

struct Replaced {
    project: Weak<Project>,
    epoch: u64,
}

pub struct Guest {
    replaced: Replaced,
    address: SocketAddrV4,
    ticket: Ticket,
    app: String,
    name: String,
    comp: Option<u64>,
    engine: Engine,
    state: Mutex<State>,
    installed: Mutex<Installed>,
    changed: Condvar,
    replica: Mutex<Replica>,
    shelf: Mutex<Shelf>,
    stop: AtomicBool,
    report: Report,
}

struct Line {
    sender: Sender,
    receiver: Receiver,
    hangup: Hangup,
}

struct Greeting {
    line: Line,
    you: u32,
    ticket: Ticket,
    project: String,
    comp: Option<u64>,
}

fn dial(address: SocketAddrV4, key: &Key, app: &str, name: &str, have: Vec<(u32, u64)>) -> Result<Greeting, Result<End, String>> {
    let lost = |_| Err(UNREACHABLE.to_string());
    let stream = TcpStream::connect_timeout(&address.into(), CONNECT_TIMEOUT).map_err(lost)?;
    let tunnel = handshake::knock(stream, key).map_err(|refusal| match refusal {
        Refusal::Unreachable => Err(UNREACHABLE.into()),
        Refusal::OtherVersion => Ok(End::OtherVersion),
        Refusal::Closed | Refusal::WrongKey => Err(WRONG_CODE.into()),
    })?;
    let (mut sender, mut receiver, hangup) = channel::open(tunnel, MAX_STATE_BYTES).map_err(lost)?;
    let hello = FromGuest::Hello { protocol: protocol::VERSION, app: app.into(), name: name.into(), have };
    sender.message(&encode(&hello)).map_err(lost)?;
    let Ok(Incoming::Message(message)) = receiver.first() else {
        return Err(Err(UNREACHABLE.into()));
    };
    match serde_json::from_slice(&message) {
        Ok(FromHost::Welcome { you, ticket_id, ticket_key, project, comp }) => {
            let ticket = unhex(&ticket_id).zip(unhex(&ticket_key)).map(|(id, key)| Ticket { id, key }).ok_or(Err(UNREACHABLE.to_string()))?;
            Ok(Greeting { line: Line { sender, receiver, hangup }, you, ticket, project: protocol::name(&project), comp })
        }
        Ok(FromHost::End { reason, .. }) => Err(Ok(reason)),
        _ => Err(Ok(End::OtherVersion)),
    }
}

pub fn explain(end: End) -> String {
    match end {
        End::OtherVersion => "Ihr nutzt verschiedene Versionen von l8editor. Bitte beide auf denselben Stand bringen.".into(),
        End::Full => FULL.into(),
        End::Removed => REMOVED.into(),
        End::Moved => PROJECT_CHANGED.into(),
        _ => OVER.into(),
    }
}

impl Guest {
    pub fn join(engine: Engine, invite: Invite, app: String, name: &str, media: PathBuf, report: Report) -> Result<Arc<Self>, String> {
        let name = protocol::name(name);
        let replaced = engine
            .with(|backend| backend.session().map(|session| Replaced { project: Arc::downgrade(&session.project), epoch: session.script_ui.project_epoch }))?
            .recv()
            .ok()
            .flatten()
            .ok_or("Engine-Verbindung unterbrochen")?;
        let greeting =
            dial(invite.address, &Key::Code(invite.secret), &app, &name, Vec::new()).map_err(|failed| failed.map_or_else(|message| message, explain))?;
        let Greeting { line, you, ticket, project, comp } = greeting;
        let guest = Arc::new(Self {
            replaced,
            address: invite.address,
            ticket,
            app,
            name,
            comp,
            engine,
            state: Mutex::new(State {
                phase: Phase::Active,
                ready: false,
                you,
                people: Vec::new(),
                project,
                own: None,
                own_version: 0,
                outdated: false,
                orders: BTreeMap::new(),
                unsent: VecDeque::new(),
                next_seq: 1,
                hangup: None,
                unpacking: false,
                problem: None,
            }),
            installed: Mutex::default(),
            changed: Condvar::new(),
            replica: Mutex::default(),
            shelf: Mutex::new(Shelf::new(media)),
            stop: AtomicBool::new(false),
            report,
        });
        let member = guest.clone();
        spawn("collab-member", move || member.stay(line))?;
        guest.wait_until_ready()?;
        Ok(guest)
    }

    fn wait_until_ready(&self) -> Result<(), String> {
        let mut state = self.state();
        while !state.ready {
            if let Phase::Ended(end) = state.phase {
                return Err(explain(end));
            }
            state = self.wait(state, PING_INTERVAL);
        }
        Ok(())
    }

    fn state(&self) -> MutexGuard<'_, State> {
        locked(&self.state)
    }

    fn wait<'a>(&self, state: MutexGuard<'a, State>, pause: Duration) -> MutexGuard<'a, State> {
        self.changed.wait_timeout(state, pause).map_or_else(|poisoned| poisoned.into_inner().0, |(state, _)| state)
    }

    pub fn phase(&self) -> Phase {
        self.state().phase
    }

    pub fn project(&self) -> String {
        self.state().project.clone()
    }

    pub fn people(&self) -> (u32, Vec<Participant>) {
        let state = self.state();
        (state.you, state.people.clone())
    }

    pub fn media(&self) -> (Option<(u64, u64)>, bool, Option<String>) {
        let progress = locked(&self.shelf).progress();
        let state = self.state();
        (progress, state.unpacking, state.problem.clone())
    }

    pub fn may_edit(&self) -> bool {
        let state = self.state();
        state.people.iter().any(|person| person.id == state.you && person.role == Role::Edit)
    }

    pub fn show(&self, presence: Option<Presence>) {
        let mut state = self.state();
        state.own = presence;
        state.own_version += 1;
        drop(state);
        self.changed.notify_all();
    }

    pub fn leave(self: &Arc<Self>) {
        self.end(End::Left);
    }

    fn end(self: &Arc<Self>, reason: End) {
        let mut state = self.state();
        if matches!(state.phase, Phase::Ended(_)) {
            return;
        }
        let guest = self.clone();
        let _ = self.engine.post(move |backend| guest.let_go(backend.session()));
        state.phase = Phase::Ended(reason);
        self.stop.store(true, Ordering::Relaxed);
        if !matches!(reason, End::Left | End::Moved)
            && let Some(hangup) = &state.hangup
        {
            hangup.close();
        }
        drop(state);
        locked(&self.shelf).give_up();
        self.changed.notify_all();
        (self.report)(Notice::Status);
    }

    fn stay(self: &Arc<Self>, first: Line) {
        let mut line = Some(first);
        while let Some(Line { mut sender, mut receiver, hangup }) = line.take() {
            let mut state = self.state();
            if let Phase::Ended(reason) = state.phase {
                drop(state);
                if matches!(reason, End::Left | End::Moved) {
                    let _ = sender.message(&encode(&FromGuest::Leave));
                }
                break;
            }
            state.phase = Phase::Active;
            state.hangup = Some(hangup.clone());
            state.unsent = state.orders.iter().filter(|(_, pending)| pending.answer.is_none()).map(|(seq, _)| *seq).collect();
            drop(state);
            (self.report)(Notice::Status);
            let writer = self.clone();
            let connection = hangup.clone();
            let writing = spawn("collab-member-writer", move || {
                writer.send(&mut sender, &connection);
                connection.close();
            });
            if writing.is_ok() {
                self.listen(&mut receiver);
            }
            hangup.close();
            let mismatches = locked(&self.replica).mismatches;
            line = self.reconnect(mismatches);
        }
        self.end(End::Lost);
        self.state().hangup = None;
    }

    fn reconnect(self: &Arc<Self>, mismatches: u32) -> Option<Line> {
        let mut state = self.state();
        if matches!(state.phase, Phase::Ended(_)) {
            return None;
        }
        if !state.ready {
            drop(state);
            self.end(End::Lost);
            return None;
        }
        state.phase = Phase::Reconnecting;
        state.hangup = None;
        drop(state);
        self.changed.notify_all();
        (self.report)(Notice::Status);
        (self.report)(Notice::Seen(Vec::new()));
        let since = Instant::now();
        while mismatches < MAX_MISMATCHES && since.elapsed() < RETRY_LIMIT && !matches!(self.phase(), Phase::Ended(_)) {
            let have = locked(&self.shelf).have();
            match dial(self.address, &Key::Ticket(self.ticket), &self.app, &self.name, have) {
                Ok(greeting) => return Some(greeting.line),
                Err(Ok(end)) => {
                    self.end(end);
                    return None;
                }
                Err(Err(reason)) if reason == WRONG_CODE => break,
                Err(Err(_)) => drop(self.wait(self.state(), RETRY_PAUSE)),
            }
        }
        self.end(End::Lost);
        None
    }

    fn send(&self, sender: &mut Sender, hangup: &Hangup) {
        let (mut shown, mut looked, mut spoke, mut noticed) = (0, Instant::now(), Instant::now(), Instant::now());
        let mut state = self.state();
        loop {
            if state.hangup.as_ref().is_none_or(|current| !current.same(hangup)) {
                return;
            }
            if let Phase::Ended(reason) = state.phase {
                drop(state);
                if matches!(reason, End::Left | End::Moved) {
                    let _ = sender.message(&encode(&FromGuest::Leave));
                }
                return;
            }
            if state.outdated && noticed.elapsed() >= NOTICE_INTERVAL {
                (state.outdated, noticed) = (false, Instant::now());
                drop(state);
                (self.report)(Notice::Changed);
                state = self.state();
                continue;
            }
            let message = if let Some(seq) = state.unsent.pop_front() {
                state.orders.get(&seq).map(|pending| FromGuest::Order { order: pending.order.clone() })
            } else if shown != state.own_version && looked.elapsed() >= SEEN_INTERVAL {
                (shown, looked) = (state.own_version, Instant::now());
                Some(FromGuest::Presence { presence: state.own.clone().unwrap_or_default() })
            } else if spoke.elapsed() >= PING_INTERVAL {
                Some(FromGuest::Ping)
            } else {
                let pause = if shown != state.own_version || state.outdated { SEEN_INTERVAL } else { PING_INTERVAL.saturating_sub(spoke.elapsed()) };
                state = self.wait(state, pause);
                continue;
            };
            drop(state);
            if let Some(message) = message {
                if sender.message(&encode(&message)).is_err() {
                    return;
                }
                spoke = Instant::now();
            }
            state = self.state();
        }
    }

    fn listen(self: &Arc<Self>, receiver: &mut Receiver) {
        let mut reported = Instant::now();
        while let Ok(incoming) = receiver.next() {
            let message = match incoming {
                Incoming::Message(message) => message,
                Incoming::Bulk(bytes) => {
                    let received = locked(&self.shelf).receive(&bytes);
                    self.shelve(received);
                    if reported.elapsed() >= PROGRESS_INTERVAL {
                        reported = Instant::now();
                        (self.report)(Notice::Status);
                    }
                    continue;
                }
            };
            let sized = message.len() <= MAX_TALK_BYTES || message.starts_with(STATE_OPENING);
            let parsed = if sized { serde_json::from_slice::<FromHost>(&message).ok() } else { None };
            let Some(message) = parsed else {
                locked(&self.replica).mismatches += 1;
                return;
            };
            match message {
                FromHost::State { revision, engine_revision, epoch, whole, foreign, delta, steps } => {
                    let mut replica = locked(&self.replica);
                    if whole {
                        replica.wire = Project::default();
                    }
                    if delta.apply(&mut replica.wire).is_err() {
                        replica.mismatches += 1;
                        return;
                    }
                    replica.revision = revision;
                    (replica.steps, replica.host) = (steps, Mark { revision: engine_revision, epoch });
                    self.install(&mut replica, foreign, false);
                }
                FromHost::Answer { answer } => {
                    if let Some(pending) = self.state().orders.get_mut(&answer.seq) {
                        pending.answer = Some(answer);
                    }
                    self.changed.notify_all();
                }
                FromHost::Participants { participants, project } => {
                    let mut state = self.state();
                    state.project = protocol::name(&project);
                    state.people = participants
                        .into_iter()
                        .take(protocol::MAX_PARTICIPANTS)
                        .map(|person| Participant { name: protocol::name(&person.name), ..person })
                        .collect();
                    drop(state);
                    (self.report)(Notice::Status);
                }
                FromHost::Seen { seen } => {
                    let seen: Vec<Seen> = seen
                        .into_iter()
                        .take(protocol::MAX_PARTICIPANTS * 2)
                        .map(|seen| Seen { presence: seen.presence.and_then(Presence::checked), ..seen })
                        .collect();
                    (self.report)(Notice::Seen(seen));
                }
                FromHost::Parcel { number, bytes } => {
                    let begun = locked(&self.shelf).begin(number, bytes);
                    if let Err(problem) = begun {
                        self.media_failed(problem);
                    }
                }
                FromHost::Proof { revision, digest } => {
                    let mut replica = locked(&self.replica);
                    if revision == replica.revision && delta::digest(&replica.wire) != digest {
                        replica.mismatches += 1;
                        return;
                    }
                    replica.mismatches = 0;
                }
                FromHost::End { reason, .. } => return self.end(reason),
                FromHost::Ping => {}
                FromHost::Welcome { .. } => return,
            }
        }
    }

    fn install(self: &Arc<Self>, replica: &mut Replica, foreign: bool, moved: bool) {
        let mut local = replica.local.update(&replica.wire, &*locked(&self.shelf), moved, |_| Resolution::Auto).clone();
        let (steps, host) = (replica.steps.clone(), replica.host);
        for item in local.items.values_mut() {
            let (mut probe, mut notes) = (item.clone(), Vec::new());
            limits::repair_item(&mut probe, &mut notes);
            if !notes.is_empty() {
                *item = probe;
            }
        }
        rekey_analyses(&replica.wire, &mut local);
        let guest = self.clone();
        let posted = self.engine.post(move |backend| {
            if let Some(session) = backend.session() {
                guest.settle(session, local, &steps, host);
            }
            if foreign {
                guest.state().outdated = true;
                guest.changed.notify_all();
            }
        });
        if posted.is_err() {
            self.end(End::Lost);
        }
    }

    fn shelve(self: &Arc<Self>, received: Result<Option<Complete>, String>) {
        let complete = match received {
            Ok(None) => return,
            Ok(Some(complete)) => complete,
            Err(problem) => return self.media_failed(problem),
        };
        self.state().unpacking = true;
        (self.report)(Notice::Status);
        let guest = self.clone();
        let unpacking = spawn("collab-unpacker", move || {
            let unpacked = complete.unpack(&guest.stop);
            guest.state().unpacking = false;
            match unpacked {
                Ok(places) => {
                    let mut replica = locked(&guest.replica);
                    locked(&guest.shelf).places.extend(places);
                    guest.state().problem = None;
                    guest.install(&mut replica, true, true);
                }
                Err(problem) => guest.media_failed(problem),
            }
            (guest.report)(Notice::Status);
        });
        if let Err(problem) = unpacking {
            self.state().unpacking = false;
            self.media_failed(problem);
        }
    }

    fn media_failed(&self, problem: String) {
        self.state().problem = Some(problem).filter(|problem| !problem.is_empty());
        (self.report)(Notice::Status);
    }

    fn settle(self: &Arc<Self>, session: &mut Session, mut local: Project, steps: &Steps, host: Mark) {
        if matches!(self.phase(), Phase::Ended(_)) {
            return;
        }
        let mut installed = locked(&self.installed);
        let first = installed.project.is_none();
        if first {
            let untouched = std::ptr::eq(self.replaced.project.as_ptr(), Arc::as_ptr(&session.project));
            if !untouched || session.script_ui.project_epoch != self.replaced.epoch {
                drop(installed);
                return self.end(End::Moved);
            }
            session.replace_project(local.clone(), None);
            session.preview_limit = Some(PREVIEW_LIMIT);
            installed.epoch = session.script_ui.project_epoch;
            if let Some(comp) = self.comp.map(ItemId).filter(|comp| local.comp(*comp).is_some()) {
                session.open_comp(comp);
            }
        } else if session.script_ui.project_epoch != installed.epoch {
            return;
        } else {
            keep_resolution(&mut local, &session.project);
        }
        let local = Arc::new(local);
        place(session, &local, pretended(steps, &local));
        installed.project = Some(local);
        installed.host = host;
        drop(installed);
        if first {
            let watching = Arc::downgrade(self);
            let _ = self.engine.watch(Some(Box::new(move |session| {
                if let Some(guest) = watching.upgrade() {
                    guest.guard(session);
                }
            })));
            self.engine.join(Some(self.clone()));
            self.state().ready = true;
            self.changed.notify_all();
        }
    }

    fn guard(self: &Arc<Self>, session: &mut Session) {
        if matches!(self.phase(), Phase::Ended(_)) {
            return;
        }
        let mut installed = locked(&self.installed);
        if session.script_ui.project_epoch != installed.epoch {
            drop(installed);
            return self.end(End::Moved);
        }
        let Some(project) = installed.project.clone().filter(|project| !Arc::ptr_eq(project, &session.project)) else {
            return;
        };
        let mut restored = (*project).clone();
        keep_resolution(&mut restored, &session.project);
        let restored = Arc::new(restored);
        let history = std::mem::take(&mut session.history);
        let steps = Steps {
            undo: history.undo.last().filter(|(_, state)| Arc::ptr_eq(state, &project)).map(|(label, _)| label.clone()),
            redo: history.redo.last().filter(|(_, state)| Arc::ptr_eq(state, &project)).map(|(label, _)| label.clone()),
        };
        place(session, &restored, pretended(&steps, &restored));
        installed.project = Some(restored);
    }

    fn let_go(&self, session: Option<&mut Session>) {
        let installed = locked(&self.installed);
        let epoch = installed.project.as_ref().map(|_| installed.epoch);
        drop(installed);
        if epoch.is_some() {
            self.engine.join(None);
            let _ = self.engine.watch(None);
        }
        let session = session.map(|session| {
            session.preview_limit = None;
            session
        });
        if let Some(session) = session.filter(|session| Some(session.script_ui.project_epoch) == epoch) {
            session.history = History::default();
            session.mark_unsaved();
        }
        (self.report)(Notice::Changed);
    }

    pub fn order(&self, engine: &Engine, command: String, mut params: Value) -> Result<Value, String> {
        let open = |phase: Phase| match phase {
            Phase::Active => Ok(()),
            Phase::Reconnecting => Err(INTERRUPTED.to_string()),
            Phase::Ended(_) => Err(OVER.to_string()),
        };
        open(self.phase())?;
        if names_own_file(&params, || locked(&self.replica).wire.clone()) {
            return Err(OWN_FILE.into());
        }
        let captured = engine.with(|backend| {
            backend.session().map(|session| (view::capture(&session.state), Mark { revision: session.revision, epoch: session.script_ui.project_epoch }))
        })?;
        let (view, own) = captured.recv().ok().flatten().ok_or("Engine-Verbindung unterbrochen")?;
        let host = locked(&self.installed).host;
        translate(&mut params, own, host);
        let mut order = Order { seq: 0, command, params, view };
        if encode(&order).len() + ORDER_FRAME_BYTES > MAX_COMMAND_BYTES {
            return Err(TOO_BIG.into());
        }
        let mut state = self.state();
        open(state.phase)?;
        let seq = state.next_seq;
        state.next_seq += 1;
        order.seq = seq;
        state.orders.insert(seq, Pending { order, answer: None });
        state.unsent.push_back(seq);
        self.changed.notify_all();
        let deadline = Instant::now() + ANSWER_TIMEOUT;
        let answer = loop {
            if let Some(answer) = state.orders.get_mut(&seq).and_then(|pending| pending.answer.take()) {
                state.orders.remove(&seq);
                break answer;
            }
            let left = deadline.saturating_duration_since(Instant::now());
            let ended = matches!(state.phase, Phase::Ended(_));
            if ended || left.is_zero() {
                state.orders.remove(&seq);
                state.unsent.retain(|waiting| *waiting != seq);
                return Err(if ended { OVER } else { NO_ANSWER }.into());
            }
            state = self.wait(state, left);
        };
        drop(state);
        let Answer { result, error, view, .. } = answer;
        if !view.is_empty() {
            let adopted = engine.with(|backend| {
                if let Some(session) = backend.session() {
                    let _ = view::adopt(&mut session.state, view);
                    session.sanitize_state();
                }
            })?;
            let _ = adopted.recv();
        }
        match (error, result) {
            (Some(error), _) => Err(error),
            (None, result) => {
                let mut result = result.unwrap_or(Value::Null);
                let host = locked(&self.installed).host;
                translate(&mut result, host, own);
                Ok(result)
            }
        }
    }
}

fn place(session: &mut Session, project: &Arc<Project>, history: History) {
    session.project = project.clone();
    session.history = history;
    session.sanitize_state();
    session.bump();
    session.mark_saved();
}

fn pretended(steps: &Steps, project: &Arc<Project>) -> History {
    let line = |label: &Option<String>| label.iter().map(|label| (label.clone(), project.clone())).collect();
    let mut history = History::default();
    (history.undo, history.redo) = (line(&steps.undo), line(&steps.redo));
    history
}

fn keep_resolution(project: &mut Project, from: &Project) {
    for (id, item) in &mut project.items {
        if let (ItemKind::Comp(comp), Some(own)) = (&mut item.kind, from.comp(*id))
            && comp.resolution != own.resolution
        {
            Arc::make_mut(comp).resolution = own.resolution;
        }
    }
}

fn translate(value: &mut Value, from: Mark, to: Mark) {
    match value {
        Value::Array(values) => values.iter_mut().for_each(|value| translate(value, from, to)),
        Value::Object(fields) => {
            for (name, value) in fields {
                let mark = match name.as_str() {
                    "revision" | "expectedRevision" => Some((from.revision, to.revision)),
                    "projectEpoch" => Some((from.epoch, to.epoch)),
                    _ => None,
                };
                match mark {
                    Some((from, to)) if value.as_u64() == Some(from) => *value = json!(to),
                    _ if name == PLAN_SOURCE => translate_text(value, from, to),
                    _ => translate(value, from, to),
                }
            }
        }
        _ => {}
    }
}

fn translate_text(value: &mut Value, from: Mark, to: Mark) {
    if let Some(mut source) = value.as_str().and_then(|text| serde_json::from_str(text).ok()) {
        translate(&mut source, from, to);
        *value = json!(source.to_string());
    }
}
