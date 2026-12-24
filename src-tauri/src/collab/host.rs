use super::channel::{self, Hangup, Incoming, PING_INTERVAL, Receiver, Sender};
use super::code::{FIRST_PORT, Invite, PORT_COUNT, Secret};
use super::delta;
use super::desk::{Desk, MAX_LEFT_BYTES, Seen as Observed};
use super::handshake::{self, Entry, Gate, TICKET_ID_BYTES, TICKET_KEY_BYTES, Ticket};
use super::media::{Packer, Parcel, Tokens, read_piece};
use super::policy::{MAX_COMMAND_BYTES, MAX_PROJECT, weight};
use super::projection::Projection;
use super::protocol::{self, Answer, End, FromGuest, FromHost, HOST_ID, MAX_PARTICIPANTS, Order, Participant, Presence, Role, Seen, Steps};
use super::{Notice, PREVIEW_LIMIT, Report, encode, hex, locked, spawn};
use crate::handover::Source;
use crate::l8engine::Engine;
use l8engine_automation::Backend;
use l8engine_engine::Session;
use l8engine_engine::project::{Project, Resolution};
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};
use std::fs::File;
use std::net::{IpAddr, Ipv4Addr, SocketAddrV4, TcpListener};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

pub const CODE_LIFETIME: Duration = Duration::from_secs(600);
const MAX_ATTEMPTS: u32 = 1000;
const MAX_ATTEMPTS_EACH: u32 = 5;
const MAX_KNOCKING: usize = 32;
const MAX_KNOCKING_EACH: usize = 4;
const DOOR_INTERVAL: Duration = Duration::from_millis(50);
const MAX_WAITING: usize = 32;
const MAX_WAITING_BYTES: usize = 2 * MAX_COMMAND_BYTES;
const KEPT_ANSWERS: usize = 64;
const KEPT_ANSWER_BYTES: usize = 4 << 20;
const GOODBYE_LIMIT: Duration = Duration::from_secs(5);
const REST_AFTER: Duration = Duration::from_millis(50);
const MAX_BYTES_PER_SECOND: usize = 8 << 20;
const KEPT_AUTHORS: usize = 1024;
const MAX_MESSAGES_PER_SECOND: u32 = 400;
const SEEN_INTERVAL: Duration = Duration::from_millis(33);
const QUIET_BEFORE_PROOF: Duration = Duration::from_millis(1500);
const NOTICE_INTERVAL: Duration = Duration::from_millis(80);
const PACKING_INTERVAL: Duration = Duration::from_secs(1);
const PIECES_AT_ONCE: usize = 4;
const TOO_LARGE: &str = "Dieses Projekt ist zu groß für eine gemeinsame Sitzung.";
const UNNAMED: &str = "Unbenanntes Projekt";
const NO_PORT: &str = "Es ist kein Anschluss für die gemeinsame Sitzung frei.";

struct Door {
    invite: Invite,
    expires: Instant,
    attempts: HashMap<IpAddr, u32>,
}

impl Door {
    fn is_open(&self) -> bool {
        self.attempts.values().sum::<u32>() < MAX_ATTEMPTS && Instant::now() < self.expires
    }
}

struct Knock {
    host: Arc<Host>,
    from: IpAddr,
}

impl Knock {
    fn on(host: &Arc<Host>, from: IpAddr) -> Option<Self> {
        let mut knocking = locked(&host.knocking);
        let own = knocking.iter().filter(|known| **known == from).count();
        if knocking.len() >= MAX_KNOCKING || own >= MAX_KNOCKING_EACH {
            return None;
        }
        knocking.push(from);
        Some(Self { host: host.clone(), from })
    }
}

impl Drop for Knock {
    fn drop(&mut self) {
        let mut knocking = locked(&self.host.knocking);
        if let Some(place) = knocking.iter().position(|known| *known == self.from) {
            knocking.swap_remove(place);
        }
    }
}

struct Guest {
    ticket: Ticket,
    connection: u64,
    hangup: Option<Hangup>,
    last_seq: u64,
    orders: VecDeque<(usize, Order)>,
    rests_until: Instant,
    answers: VecDeque<Arc<Reply>>,
    kept: VecDeque<Arc<Reply>>,
    steps: Steps,
    removed: Option<End>,
}

struct Reply {
    answer: Answer,
    bytes: usize,
}

impl Guest {
    fn is_loaded(&self) -> bool {
        let orders: usize = self.orders.iter().map(|(bytes, _)| bytes).sum();
        self.orders.len() + self.answers.len() >= MAX_WAITING || orders >= MAX_WAITING_BYTES || total(&self.answers) >= KEPT_ANSWER_BYTES
    }

    fn reply(&mut self, reply: Arc<Reply>) {
        if self.answers.iter().all(|waiting| waiting.answer.seq != reply.answer.seq) {
            self.answers.push_back(reply);
        }
    }

    fn keep(&mut self, reply: Arc<Reply>) {
        self.kept.push_back(reply);
        while self.kept.len() > KEPT_ANSWERS || (self.kept.len() > 1 && total(&self.kept) > KEPT_ANSWER_BYTES) {
            self.kept.pop_front();
        }
    }
}

fn total(replies: &VecDeque<Arc<Reply>>) -> usize {
    replies.iter().map(|reply| reply.bytes).sum()
}

struct State {
    running: Option<(u32, Arc<AtomicBool>)>,
    name: String,
    project: Arc<Project>,
    revision: u64,
    engine_revision: u64,
    epoch: u64,
    changed_at: Instant,
    by_guest: bool,
    edited: bool,
    authors: VecDeque<(u64, u32)>,
    wire: Arc<Project>,
    wire_revision: u64,
    wire_version: u64,
    wire_engine_revision: u64,
    proof: Option<(u64, String)>,
    people: Vec<Participant>,
    people_version: u64,
    seen: BTreeMap<u32, (u64, Option<Presence>)>,
    seen_version: u64,
    guests: HashMap<u32, Guest>,
    door: Option<Door>,
    next_guest: u32,
    ended: Option<End>,
    tokens: Arc<Tokens>,
    tokens_version: u64,
    parcels: Vec<Arc<Parcel>>,
    packing: bool,
    problem: Option<String>,
    newcomers: bool,
}

impl State {
    fn farewell(&self, id: u32) -> Option<End> {
        self.ended.or_else(|| self.guests.get(&id).and_then(|guest| guest.removed))
    }
}

fn project_name(session: &l8engine_engine::Session) -> String {
    session.path.as_deref().and_then(|path| std::path::Path::new(path).file_stem()).map_or_else(|| UNNAMED.into(), |stem| stem.to_string_lossy().into_owned())
}

pub struct Host {
    pub address: SocketAddrV4,
    app: String,
    engine: Engine,
    desk: Arc<Mutex<Desk>>,
    state: Mutex<State>,
    changed: Condvar,
    knocking: Mutex<Vec<IpAddr>>,
    stop: AtomicBool,
    report: Report,
}

pub fn listen(ip: Ipv4Addr) -> Result<TcpListener, String> {
    (FIRST_PORT..FIRST_PORT + PORT_COUNT).find_map(|port| TcpListener::bind((ip, port)).ok()).ok_or_else(|| NO_PORT.into())
}

impl Host {
    pub fn start(engine: Engine, listener: TcpListener, app: String, person: &str, report: Report) -> Result<Arc<Self>, String> {
        listener.set_nonblocking(true).map_err(|error| error.to_string())?;
        let std::net::SocketAddr::V4(address) = listener.local_addr().map_err(|error| error.to_string())? else {
            return Err(NO_PORT.into());
        };
        let (desk, engine_revision, name) = engine
            .with(|backend| {
                limit_preview(backend.session(), Some(PREVIEW_LIMIT));
                backend.session().map(|session| (Desk::new(session), session.revision, project_name(session)))
            })?
            .recv()
            .ok()
            .flatten()
            .ok_or("Engine-Verbindung unterbrochen")?;
        let (current, epoch, revision) = (desk.project().clone(), desk.epoch(), desk.revision);
        if weight(&*current) > MAX_PROJECT {
            let _ = engine.post(|backend| limit_preview(backend.session(), None));
            return Err(TOO_LARGE.into());
        }
        let owner = Participant { id: HOST_ID, name: protocol::name(person), color: 0, role: Role::Edit, connected: true, left: false };
        let host = Arc::new(Self {
            address,
            app,
            engine,
            desk: Arc::new(Mutex::new(desk)),
            state: Mutex::new(State {
                running: None,
                name,
                project: current,
                revision,
                engine_revision,
                epoch,
                changed_at: Instant::now(),
                by_guest: false,
                edited: false,
                authors: VecDeque::new(),
                wire: Arc::default(),
                wire_revision: 0,
                wire_version: 0,
                wire_engine_revision: 0,
                proof: None,
                people: vec![owner],
                people_version: 1,
                seen: BTreeMap::new(),
                seen_version: 0,
                guests: HashMap::new(),
                door: None,
                next_guest: HOST_ID + 1,
                ended: None,
                tokens: Arc::default(),
                tokens_version: 0,
                parcels: Vec::new(),
                packing: false,
                problem: None,
                newcomers: false,
            }),
            changed: Condvar::new(),
            knocking: Mutex::default(),
            stop: AtomicBool::new(false),
            report,
        });
        host.invite()?;
        let watching = Arc::downgrade(&host);
        host.engine.watch(Some(Box::new(move |session| {
            let Some(host) = watching.upgrade() else {
                return;
            };
            let observed = locked(&host.desk).observe(session);
            match observed {
                Observed::Nothing => {}
                Observed::Changed => host.publish(session.revision, HOST_ID, false),
                Observed::OtherProject => return host.end(End::ProjectSwitched),
            }
            host.call_project(project_name(session));
        })))?;
        let clerk = host.clone();
        spawn("collab-clerk", move || clerk.keep_books())?;
        let packer = host.clone();
        spawn("collab-packer", move || packer.pack_media())?;
        let worker = host.clone();
        spawn("collab-orders", move || worker.work_through())?;
        let porter = host.clone();
        spawn("collab-door", move || porter.open_door(&listener))?;
        Ok(host)
    }

    fn state(&self) -> MutexGuard<'_, State> {
        locked(&self.state)
    }

    fn call_project(&self, name: String) {
        let mut state = self.state();
        if state.name != name {
            state.name = name;
            state.people_version += 1;
            drop(state);
            self.changed.notify_all();
        }
    }

    fn publish(&self, engine_revision: u64, author: u32, refresh: bool) {
        let desk = locked(&self.desk);
        let mut state = self.state();
        state.project = desk.project().clone();
        state.revision = desk.revision;
        state.engine_revision = engine_revision;
        state.changed_at = Instant::now();
        state.by_guest |= refresh;
        state.edited |= author != HOST_ID;
        state.authors.push_back((desk.revision, author));
        if state.authors.len() > KEPT_AUTHORS {
            state.authors.pop_front();
        }
        for (id, guest) in &mut state.guests {
            guest.steps = desk.steps(*id);
        }
        drop(state);
        self.changed.notify_all();
    }

    pub fn invite(&self) -> Result<(), String> {
        let invite = Invite::new(self.address)?;
        self.state().door = Some(Door { invite, expires: Instant::now() + CODE_LIFETIME, attempts: HashMap::new() });
        (self.report)(Notice::Status);
        Ok(())
    }

    pub fn invitation(&self) -> Option<(Invite, Duration)> {
        let state = self.state();
        let door = state.door.as_ref().filter(|door| door.is_open())?;
        door.expires.checked_duration_since(Instant::now()).map(|left| (door.invite, left))
    }

    pub fn people(&self) -> Vec<Participant> {
        self.state().people.clone()
    }

    pub fn edited_by_guests(&self) -> bool {
        self.state().edited
    }

    pub fn media(&self) -> (bool, Option<String>) {
        let state = self.state();
        (state.packing, state.problem.clone())
    }

    #[cfg(test)]
    pub fn parcels(&self) -> Vec<u64> {
        self.state().parcels.iter().map(|parcel| parcel.bytes).collect()
    }

    #[cfg(test)]
    pub fn unread(&self, id: u32) -> usize {
        self.state().guests.get(&id).map_or(0, |guest| guest.answers.len())
    }

    pub fn ended(&self) -> Option<End> {
        self.state().ended
    }

    pub fn show(&self, presence: Option<Presence>) {
        self.see(HOST_ID, presence);
    }

    fn see(&self, id: u32, presence: Option<Presence>) {
        let mut state = self.state();
        state.seen_version += 1;
        let version = state.seen_version;
        state.seen.insert(id, (version, presence));
        drop(state);
        self.changed.notify_all();
    }

    pub fn set_role(&self, id: u32, role: Role) {
        let mut state = self.state();
        if id == HOST_ID {
            return;
        }
        if let Some(person) = state.people.iter_mut().find(|person| person.id == id) {
            person.role = role;
        }
        if role == Role::Watch {
            state.door = None;
        }
        self.people_changed(state);
    }

    fn people_changed(&self, mut state: MutexGuard<State>) {
        state.people_version += 1;
        drop(state);
        self.changed.notify_all();
        (self.report)(Notice::Status);
    }

    pub fn remove(&self, id: u32) {
        let mut state = self.state();
        if state.people.iter().any(|person| person.id == id && !person.left) {
            state.door = None;
        }
        drop(state);
        self.depart(id, End::Removed);
    }

    fn depart(&self, id: u32, reason: End) {
        if id == HOST_ID {
            return;
        }
        let mut state = self.state();
        if let Some((_, stop)) = state.running.as_ref().filter(|(running, _)| *running == id) {
            stop.store(true, Ordering::Relaxed);
        }
        let gone = state.guests.get_mut(&id).is_none_or(|guest| {
            guest.orders.clear();
            guest.answers.clear();
            guest.kept.clear();
            guest.removed.replace(reason).is_some()
        });
        drop(state);
        self.changed.notify_all();
        let kept = !gone && locked(&self.desk).retire(id);
        let mut state = self.state();
        if let Some(person) = state.people.iter_mut().find(|person| person.id == id && kept) {
            (person.left, person.connected) = (true, false);
        }
        let left: Vec<u32> = state.people.iter().filter(|person| person.left).map(|person| person.id).collect();
        drop(state);
        let mut forgotten = locked(&self.desk).surplus(&left, MAX_LEFT_BYTES);
        forgotten.extend((!kept).then_some(id));
        let mut state = self.state();
        state.people.retain(|person| !forgotten.contains(&person.id));
        state.seen_version += 1;
        let version = state.seen_version;
        state.seen.insert(id, (version, None));
        self.people_changed(state);
        if !forgotten.is_empty() {
            let desk = self.desk.clone();
            let _ = self.engine.post(move |_| forgotten.into_iter().for_each(|id| locked(&desk).clear(id)));
        }
    }

    pub fn take_back(&self, id: u32, name: &str) -> Result<bool, String> {
        let (desk, label) = (self.desk.clone(), format!("Änderungen von {name} zurückgenommen"));
        let done = self.engine.with(move |backend| backend.session().map(|session| (locked(&desk).take_back(session, id, &label), session.revision)))?;
        let (changed, revision) = done.recv().ok().flatten().ok_or("Engine-Verbindung unterbrochen")?;
        if changed {
            self.publish(revision, HOST_ID, true);
        }
        Ok(changed)
    }

    pub fn end(&self, reason: End) {
        let mut state = self.state();
        if state.ended.is_some() {
            return;
        }
        let _ = self.engine.watch(None);
        let _ = self.engine.post(|backend| limit_preview(backend.session(), None));
        state.ended = Some(reason);
        state.door = None;
        state.parcels.clear();
        drop(state);
        self.stop.store(true, Ordering::Relaxed);
        self.changed.notify_all();
        (self.report)(Notice::Status);
    }

    fn open_door(self: &Arc<Self>, listener: &TcpListener) {
        while self.ended().is_none() {
            let Ok((stream, from)) = listener.accept() else {
                std::thread::sleep(DOOR_INTERVAL);
                continue;
            };
            let Some(knock) = Knock::on(self, from.ip()).filter(|_| stream.set_nonblocking(false).is_ok()) else {
                continue;
            };
            let host = self.clone();
            let _ = spawn("collab-guest", move || {
                if let Ok((tunnel, entry)) = handshake::answer(stream, &*host)
                    && let Ok((sender, receiver, hangup)) = channel::open(tunnel, MAX_COMMAND_BYTES)
                {
                    host.receive(sender, receiver, hangup, entry, knock);
                }
            });
        }
    }

    fn receive(self: &Arc<Self>, mut sender: Sender, mut receiver: Receiver, hangup: Hangup, entry: Entry, knock: Knock) {
        let Ok(Incoming::Message(message)) = receiver.first() else {
            return;
        };
        let Ok(FromGuest::Hello { protocol, app, name, have }) = serde_json::from_slice(&message) else {
            return;
        };
        let admitted = if protocol != protocol::VERSION || app != self.app { Err(End::OtherVersion) } else { self.admit(entry, &name, hangup.clone()) };
        drop(knock);
        let (id, connection, ticket) = match admitted {
            Ok(admitted) => admitted,
            Err(reason) => {
                let _ = sender.message(&encode(&FromHost::End { reason, app: self.app.clone() }));
                return;
            }
        };
        let (comp, project) = {
            let state = self.state();
            (state.seen.get(&HOST_ID).and_then(|(_, presence)| presence.as_ref()?.comp), state.name.clone())
        };
        let welcome = FromHost::Welcome { you: id, ticket_id: hex(&ticket.id), ticket_key: hex(&ticket.key), project, comp };
        if sender.message(&encode(&welcome)).is_ok() {
            let (writer, line) = (self.clone(), hangup.clone());
            let started = spawn("collab-writer", move || {
                writer.send_to(id, connection, &have, &mut sender);
                if writer.farewell(id).is_some() {
                    drop(writer);
                    line.finish();
                    std::thread::sleep(GOODBYE_LIMIT);
                }
                line.close();
            });
            if started.is_ok() {
                self.listen_to(id, connection, &mut receiver);
                if self.farewell(id).is_some() {
                    receiver.drain(GOODBYE_LIMIT);
                }
            }
            hangup.close();
        }
        self.disconnected(id, connection);
    }

    fn farewell(&self, id: u32) -> Option<End> {
        self.state().farewell(id)
    }

    fn admit(&self, entry: Entry, name: &str, hangup: Hangup) -> Result<(u32, u64, Ticket), End> {
        let mut state = self.state();
        if let Some(reason) = state.ended {
            return Err(reason);
        }
        let id = match entry {
            Entry::Ticket(ticket) => {
                state.guests.iter().find(|(_, guest)| guest.ticket.id == ticket && guest.removed.is_none()).map(|(id, _)| *id).ok_or(End::Removed)?
            }
            Entry::Code(secret) => {
                if !state.door.as_ref().is_some_and(|door| door.invite.secret == secret && Instant::now() < door.expires) {
                    return Err(End::Removed);
                }
                if state.people.iter().filter(|person| !person.left).count() >= MAX_PARTICIPANTS {
                    return Err(End::Full);
                }
                let ticket = Ticket::new().map_err(|_| End::Lost)?;
                let id = state.next_guest;
                state.next_guest += 1;
                let taken: HashSet<u8> = state.people.iter().filter(|person| !person.left).map(|person| person.color).collect();
                let color = (0..MAX_PARTICIPANTS as u8).find(|color| !taken.contains(color)).unwrap_or_default();
                state.people.push(Participant { id, name: protocol::name(name), color, role: Role::Edit, connected: true, left: false });
                state.guests.insert(
                    id,
                    Guest {
                        ticket,
                        connection: 0,
                        hangup: None,
                        last_seq: 0,
                        orders: VecDeque::new(),
                        rests_until: Instant::now(),
                        answers: VecDeque::new(),
                        kept: VecDeque::new(),
                        steps: Steps::default(),
                        removed: None,
                    },
                );
                id
            }
        };
        if let Some(person) = state.people.iter_mut().find(|person| person.id == id) {
            person.connected = true;
        }
        let Some(guest) = state.guests.get_mut(&id) else {
            return Err(End::Removed);
        };
        guest.connection += 1;
        state.newcomers = true;
        let Some(guest) = state.guests.get_mut(&id) else {
            return Err(End::Removed);
        };
        if let Some(old) = guest.hangup.replace(hangup) {
            old.close();
        }
        let admitted = (id, guest.connection, guest.ticket);
        self.people_changed(state);
        let desk = self.desk.clone();
        let _ = self.engine.post(move |_| locked(&desk).seat(id));
        Ok(admitted)
    }

    fn disconnected(&self, id: u32, connection: u64) {
        let mut state = self.state();
        if state.guests.get(&id).is_none_or(|guest| guest.connection != connection) {
            return;
        }
        if let Some(guest) = state.guests.get_mut(&id) {
            guest.hangup = None;
            guest.answers.clear();
        }
        if let Some(person) = state.people.iter_mut().find(|person| person.id == id) {
            person.connected = false;
        }
        state.seen_version += 1;
        let version = state.seen_version;
        state.seen.insert(id, (version, None));
        self.people_changed(state);
    }

    fn listen_to(self: &Arc<Self>, id: u32, connection: u64, receiver: &mut Receiver) {
        let (mut second, mut count, mut heard) = (Instant::now(), 0, 0);
        while let Ok(Incoming::Message(message)) = receiver.next() {
            if second.elapsed() >= Duration::from_secs(1) {
                (second, count, heard) = (Instant::now(), 0, 0);
            }
            (count, heard) = (count + 1, heard + message.len());
            if count > MAX_MESSAGES_PER_SECOND || heard > MAX_BYTES_PER_SECOND {
                std::thread::sleep(Duration::from_secs(1).saturating_sub(second.elapsed()));
            }
            let bytes = message.len();
            let Ok(message) = serde_json::from_slice::<FromGuest>(&message) else {
                return;
            };
            match message {
                FromGuest::Order { order } => {
                    if !self.take_order(id, connection, bytes, order) {
                        return;
                    }
                }
                FromGuest::Presence { presence } => self.see(id, presence.checked()),
                FromGuest::Resync => return,
                FromGuest::Ping => {}
                FromGuest::Leave => return self.depart(id, End::Left),
                FromGuest::Hello { .. } => return,
            }
        }
    }

    fn take_order(&self, id: u32, connection: u64, bytes: usize, order: Order) -> bool {
        let mut state = self.state();
        loop {
            let ended = state.ended.is_some();
            let Some(guest) = state.guests.get_mut(&id).filter(|guest| guest.connection == connection && guest.removed.is_none() && !ended) else {
                return false;
            };
            if order.seq <= guest.last_seq {
                if let Some(known) = guest.kept.iter().find(|reply| reply.answer.seq == order.seq).cloned() {
                    guest.reply(known);
                }
                break;
            }
            if !guest.is_loaded() {
                guest.last_seq = order.seq;
                guest.orders.push_back((bytes, order));
                break;
            }
            state = self.wait(state, PING_INTERVAL);
        }
        drop(state);
        self.changed.notify_all();
        true
    }

    fn next_order(&self, last: u32) -> Option<(u32, Order, Arc<AtomicBool>)> {
        let mut state = self.state();
        loop {
            if state.ended.is_some() {
                return None;
            }
            let now = Instant::now();
            let waiting = state.guests.iter().filter(|(_, guest)| !guest.orders.is_empty());
            let (ready, resting): (Vec<_>, Vec<_>) = waiting.map(|(id, guest)| (*id, guest.rests_until)).partition(|(_, until)| *until <= now);
            if let Some((id, _)) = ready.into_iter().min_by_key(|(id, _)| (*id <= last, *id))
                && let Some((_, order)) = state.guests.get_mut(&id).and_then(|guest| guest.orders.pop_front())
            {
                let stop = Arc::new(AtomicBool::new(false));
                state.running = Some((id, stop.clone()));
                return Some((id, order, stop));
            }
            let pause = resting.into_iter().map(|(_, until)| until - now).min().unwrap_or(PING_INTERVAL);
            state = self.wait(state, pause);
        }
    }

    fn work_through(self: &Arc<Self>) {
        let mut last = 0;
        while let Some((id, order, stop)) = self.next_order(last) {
            last = id;
            let host = self.clone();
            let done = self.engine.with(move |backend| {
                let started = Instant::now();
                host.carry_out(backend, id, order, &stop);
                started.elapsed()
            });
            let Ok(done) = done else {
                return self.end(End::Stopped);
            };
            let taken = done.recv().unwrap_or_default();
            let mut state = self.state();
            state.running = None;
            if let Some(guest) = state.guests.get_mut(&id).filter(|_| taken >= REST_AFTER) {
                guest.rests_until = Instant::now() + taken;
            }
            drop(state);
            self.changed.notify_all();
        }
    }

    fn carry_out(&self, backend: &mut Backend, id: u32, order: Order, stop: &Arc<AtomicBool>) {
        let mut desk = locked(&self.desk);
        let (role, before) = (self.role_of(id), desk.revision);
        let answer = desk.run(backend, id, role, order, stop);
        let steps = desk.steps(id);
        drop(desk);
        if answer.revision != before {
            let revision = backend.session().map_or(0, |session| session.revision);
            self.publish(revision, id, true);
        }
        self.answered(id, answer, steps);
    }

    fn wait<'a>(&self, state: MutexGuard<'a, State>, pause: Duration) -> MutexGuard<'a, State> {
        self.changed.wait_timeout(state, pause).map_or_else(|poisoned| poisoned.into_inner().0, |(state, _)| state)
    }

    fn role_of(&self, id: u32) -> Role {
        let state = self.state();
        let present = state.ended.is_none() && state.guests.get(&id).is_some_and(|guest| guest.removed.is_none());
        state.people.iter().find(|person| person.id == id && present).map_or(Role::Watch, |person| person.role)
    }

    fn answered(&self, id: u32, answer: Answer, steps: Steps) {
        let bytes = usize::try_from(weight(&answer)).unwrap_or(usize::MAX);
        if let Some(guest) = self.state().guests.get_mut(&id).filter(|guest| guest.removed.is_none()) {
            let reply = Arc::new(Reply { answer, bytes });
            guest.steps = steps;
            guest.keep(reply.clone());
            if guest.hangup.is_some() {
                guest.reply(reply);
            }
        }
        self.changed.notify_all();
    }

    fn pack_media(&self) {
        let Ok(mut packer) = Packer::new() else {
            return;
        };
        let mut seen = 0;
        loop {
            let mut state = self.state();
            while state.ended.is_none() && (state.guests.is_empty() || (seen == state.revision && !state.newcomers)) {
                state = self.wait(state, PING_INTERVAL);
            }
            if state.ended.is_some() {
                return;
            }
            if std::mem::take(&mut state.newcomers) && state.problem.is_some() {
                packer.retry();
            }
            let project = state.project.clone();
            seen = state.revision;
            drop(state);
            if packer.wants(&project) {
                self.pack_once(&mut packer);
            }
            std::thread::sleep(PACKING_INTERVAL);
        }
    }

    fn pack_once(&self, packer: &mut Packer) {
        let captured =
            self.engine.with(|backend| backend.session().map(|session| (Source::capture(session), session.project.clone(), session.stored_paths.clone())));
        let Some((source, project, stored)) = captured.ok().and_then(|captured| captured.recv().ok()).flatten() else {
            return;
        };
        self.state().packing = true;
        (self.report)(Notice::Status);
        let packed = packer.pack(&source, &project, &stored, &self.stop);
        let mut state = self.state();
        state.packing = false;
        state.problem = packed.problem.filter(|problem| !problem.is_empty());
        state.parcels.extend(packed.parcel);
        if *state.tokens != packed.tokens {
            state.tokens = Arc::new(packed.tokens);
            state.tokens_version += 1;
        }
        drop(state);
        self.changed.notify_all();
        (self.report)(Notice::Status);
    }

    fn keep_books(&self) {
        let mut projection = Projection::default();
        let mut placed = 0;
        let (mut noticed, mut shown) = (Instant::now(), 0);
        let mut state = self.state();
        loop {
            if state.ended.is_some() {
                return;
            }
            if state.wire_revision != state.revision || placed != state.tokens_version {
                let (tokens, moved) = (state.tokens.clone(), placed != state.tokens_version);
                placed = state.tokens_version;
                let (project, revision, engine_revision) = (state.project.clone(), state.revision, state.engine_revision);
                drop(state);
                let mut wire = projection.update(&project, &*tokens, moved, |_| Resolution::Auto).clone();
                l8engine_engine::rekey_analyses(&project, &mut wire);
                let wire = Arc::new(wire);
                state = self.state();
                (state.wire, state.wire_revision, state.wire_engine_revision) = (wire, revision, engine_revision);
                state.wire_version += 1;
                state.proof = state.proof.take().filter(|_| !moved);
                self.changed.notify_all();
                continue;
            }
            if state.by_guest && noticed.elapsed() >= NOTICE_INTERVAL {
                state.by_guest = false;
                noticed = Instant::now();
                drop(state);
                (self.report)(Notice::Changed);
                state = self.state();
                continue;
            }
            if state.seen_version != shown {
                let seen = seen_by(&state, HOST_ID, shown);
                shown = state.seen_version;
                drop(state);
                (self.report)(Notice::Seen(seen));
                std::thread::sleep(SEEN_INTERVAL);
                state = self.state();
                continue;
            }
            let unproven = state.proof.as_ref().is_none_or(|(revision, _)| *revision != state.wire_revision) && !state.guests.is_empty();
            if unproven && state.changed_at.elapsed() >= QUIET_BEFORE_PROOF {
                let (wire, revision) = (state.wire.clone(), state.wire_revision);
                drop(state);
                let digest = delta::digest(&wire);
                state = self.state();
                state.proof = Some((revision, digest));
                self.changed.notify_all();
                continue;
            }
            let pause = if state.by_guest {
                NOTICE_INTERVAL
            } else if unproven {
                QUIET_BEFORE_PROOF
            } else {
                PING_INTERVAL
            };
            state = self.wait(state, pause);
        }
    }

    fn send_to(&self, id: u32, connection: u64, have: &[(u32, u64)], sender: &mut Sender) {
        let (mut sent, mut sent_revision, mut sent_version, mut people, mut seen, mut proven) = (Arc::<Project>::default(), 0, 0, 0, 0, (0, 0));
        let mut delivery = Delivery { next: 0, running: None, buffer: vec![0; channel::MAX_BULK] };
        let (mut spoke, mut looked) = (Instant::now(), Instant::now());
        let mut steps = Steps::default();
        loop {
            let mut messages: Vec<FromHost> = Vec::new();
            let mut state = self.state();
            if let Some(reason) = state.farewell(id) {
                drop(state);
                let _ = sender.message(&encode(&FromHost::End { reason, app: self.app.clone() }));
                return;
            }
            let Some(guest) = state.guests.get(&id).filter(|guest| guest.connection == connection) else {
                return;
            };
            let wire = (state.wire_revision != 0 && (sent_version != state.wire_version || steps != guest.steps)).then(|| state.wire.clone());
            let (revision, version, engine_revision, epoch, next_steps) =
                (state.wire_revision, state.wire_version, state.wire_engine_revision, state.epoch, guest.steps.clone());
            let parcels: Vec<Arc<Parcel>> = state.parcels.iter().skip(delivery.next).cloned().collect();
            let forgotten = state.authors.front().is_some_and(|(oldest, _)| *oldest > sent_revision + 1) && state.authors.len() >= KEPT_AUTHORS;
            let foreign = sent_revision == 0
                || forgotten
                || state.authors.iter().any(|(changed, author)| *changed > sent_revision && *changed <= revision && *author != id);
            if people != state.people_version {
                people = state.people_version;
                let participants = state.people.iter().filter(|person| !person.left).cloned().collect();
                messages.push(FromHost::Participants { participants, project: state.name.clone() });
            }
            if seen != state.seen_version && looked.elapsed() >= SEEN_INTERVAL {
                messages.push(FromHost::Seen { seen: seen_by(&state, id, seen) });
                (seen, looked) = (state.seen_version, Instant::now());
            }
            let reached = if wire.is_some() { revision } else { sent_revision };
            let mut answers = Vec::new();
            if let Some(guest) = state.guests.get_mut(&id) {
                while guest.answers.front().is_some_and(|reply| reply.answer.revision <= reached) {
                    answers.extend(guest.answers.pop_front());
                }
            }
            let proof = state.proof.clone().filter(|(revision, _)| *revision == reached && proven != (*revision, version));
            if wire.is_none() && messages.is_empty() && answers.is_empty() && proof.is_none() && parcels.is_empty() && delivery.running.is_none() {
                if spoke.elapsed() >= PING_INTERVAL {
                    messages.push(FromHost::Ping);
                } else {
                    let pause = if seen != state.seen_version { SEEN_INTERVAL } else { PING_INTERVAL.saturating_sub(spoke.elapsed()) };
                    drop(self.changed.wait_timeout(state, pause));
                    continue;
                }
            }
            drop(state);
            if let Some(wire) = wire {
                let delta = Box::new(delta::between(&sent, &wire));
                let whole = sent_revision == 0;
                steps = next_steps.clone();
                messages.insert(0, FromHost::State { revision, engine_revision, epoch, whole, foreign, delta, steps: next_steps });
                (sent, sent_revision, sent_version) = (wire, revision, version);
            }
            messages.extend(answers.into_iter().map(|reply| FromHost::Answer { answer: reply.answer.clone() }));
            if let Some((revision, digest)) = proof {
                proven = (revision, version);
                messages.push(FromHost::Proof { revision, digest });
            }
            for message in messages {
                if sender.message(&encode(&message)).is_err() {
                    return;
                }
            }
            if delivery.send(&parcels, have, sender).is_err() {
                return;
            }
            spoke = Instant::now();
        }
    }
}

struct Delivery {
    next: usize,
    running: Option<File>,
    buffer: Vec<u8>,
}

impl Delivery {
    fn send(&mut self, waiting: &[Arc<Parcel>], have: &[(u32, u64)], sender: &mut Sender) -> std::io::Result<()> {
        if self.running.is_none() {
            let Some(parcel) = waiting.first() else {
                return Ok(());
            };
            self.next += 1;
            let known = have.iter().find(|(number, _)| *number == parcel.number).map_or(0, |(_, bytes)| *bytes);
            if known >= parcel.bytes {
                return Ok(());
            }
            self.running = Some(parcel.open(known)?);
            sender.message(&encode(&FromHost::Parcel { number: parcel.number, bytes: parcel.bytes }))?;
        }
        for _ in 0..PIECES_AT_ONCE {
            let Some(file) = &mut self.running else { break };
            let count = read_piece(file, &mut self.buffer)?;
            if count == 0 {
                self.running = None;
            } else {
                sender.bulk(&self.buffer[..count])?;
            }
        }
        Ok(())
    }
}

fn limit_preview(session: Option<&mut Session>, limit: Option<Duration>) {
    if let Some(session) = session {
        session.preview_limit = limit;
    }
}

fn seen_by(state: &State, viewer: u32, since: u64) -> Vec<Seen> {
    state
        .seen
        .iter()
        .filter(|(id, (version, presence))| **id != viewer && *version > since && (since > 0 || presence.is_some()))
        .map(|(id, (_, presence))| Seen { id: *id, presence: presence.clone() })
        .collect()
}

impl Gate for Host {
    fn attempt(&self, from: IpAddr) -> Option<Secret> {
        let mut state = self.state();
        let door = state.door.as_mut().filter(|door| door.is_open())?;
        let own = door.attempts.entry(from).or_default();
        if *own >= MAX_ATTEMPTS_EACH {
            return None;
        }
        *own += 1;
        let (secret, spent) = (door.invite.secret, !door.is_open());
        drop(state);
        if spent {
            (self.report)(Notice::Status);
        }
        Some(secret)
    }

    fn succeeded(&self, from: IpAddr) {
        if let Some(own) = self.state().door.as_mut().and_then(|door| door.attempts.get_mut(&from)) {
            *own = own.saturating_sub(1);
        }
        (self.report)(Notice::Status);
    }

    fn ticket_key(&self, id: &[u8; TICKET_ID_BYTES]) -> Option<[u8; TICKET_KEY_BYTES]> {
        let state = self.state();
        state.guests.values().find(|guest| guest.ticket.id == *id && guest.removed.is_none()).map(|guest| guest.ticket.key)
    }
}
