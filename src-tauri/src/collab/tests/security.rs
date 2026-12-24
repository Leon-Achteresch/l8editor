use super::attacks::Rogue;
use super::limits::restore;
use super::room;
use super::stage::Stage;
use super::support::*;
use super::transfer::sound;
use crate::collab::channel::{self, Incoming};
use crate::collab::code::{Invite, Secret};
use crate::collab::handshake::{self, Gate, TICKET_ID_BYTES, TICKET_KEY_BYTES};
use crate::collab::policy::SHARED;
use crate::collab::projection::Projection;
use crate::collab::protocol::{Answer, End, FromGuest, FromHost, HOST_ID, Role, Steps};
use crate::collab::{delta, protocol};
use crate::l8engine::Engine;
use crate::undo_run::{PROGRAM_LABEL, UndoRun};
use l8engine_engine::project::{Project, Resolution};
use serde_json::json;
use std::net::{IpAddr, SocketAddr, TcpListener};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

struct OpenGate(Secret);

impl Gate for OpenGate {
    fn attempt(&self, _: IpAddr) -> Option<Secret> {
        Some(self.0)
    }
    fn succeeded(&self, _: IpAddr) {}
    fn ticket_key(&self, _: &[u8; TICKET_ID_BYTES]) -> Option<[u8; TICKET_KEY_BYTES]> {
        None
    }
}

fn curious_host(shown: Arc<Project>) -> (Invite, Arc<Mutex<Vec<String>>>) {
    room::share();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let SocketAddr::V4(address) = listener.local_addr().unwrap() else { unreachable!() };
    let (secret, heard) = ([1, 2, 3, 4, 5], Arc::new(Mutex::new(vec![])));
    let notes = heard.clone();
    std::thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let (tunnel, _) = handshake::answer(stream, &OpenGate(secret)).ok().unwrap();
        let (mut sender, mut receiver, _) = channel::open(tunnel, 1 << 22).unwrap();
        let mut say = |message: FromHost| sender.message(&serde_json::to_vec(&message).unwrap()).unwrap();
        let _ = receiver.next();
        say(FromHost::Welcome { you: 1, ticket_id: "00".repeat(16), ticket_key: "00".repeat(32), project: "X".into(), comp: None });
        let person = |id: u32| protocol::Participant { id, name: "N".into(), color: 0, role: Role::Edit, connected: true, left: false };
        say(FromHost::Participants { participants: vec![person(HOST_ID), person(1)], project: "Film".into() });
        let delta = Box::new(delta::between(&Project::default(), &shown));
        say(FromHost::State { revision: 1, engine_revision: 1, epoch: 1, whole: true, foreign: true, delta, steps: Steps::default() });
        while let Ok(Incoming::Message(message)) = receiver.next() {
            notes.lock().unwrap().push(String::from_utf8_lossy(&message).into_owned());
            if let Ok(FromGuest::Order { order }) = serde_json::from_slice(&message) {
                say(FromHost::Answer { answer: Answer { seq: order.seq, revision: 1, result: None, error: Some("nein".into()), view: Default::default() } });
            }
        }
    });
    (Invite { address, secret }, heard)
}

#[test]
fn sec_a_host_never_learns_the_path_of_a_guests_own_file() {
    let source = studio();
    let shared = layer(&source, "Ebene");
    must(&source, "effect.apply", json!({"layers":[shared],"effect":LUT_EFFECT}));
    let path = property_path(&source, shared, "lut");
    let wire = Projection::default().update(&project(&source), &Nowhere, false, |_| Resolution::Auto).clone();
    let (invite, heard) = curious_host(Arc::new(wire));
    let (anna, _a) = join_with(invite, "Anna");
    let own = r"C:\Users\anna.privat\Geheimes Projekt\look.cube";
    let calls = [
        ("prop.set", json!({"layer":shared,"path":path,"value":own})),
        ("engine.batch", json!({"steps":[{"command":"prop.set","params":{"layer":shared,"path":path,"value":own}}]})),
        ("text.importSrt", json!({"path":r"C:\Users\anna.privat\untertitel.srt"})),
        ("file.import", json!({"paths":[own]})),
    ];
    let mut told = vec![];
    for (command, params) in calls {
        let before = heard.lock().unwrap().len();
        let result = run(&anna, command, params);
        let sent = heard.lock().unwrap()[before..].iter().any(|message| message.contains("anna.privat"));
        println!("GUEST PATH {command}: sent to the host {sent}, answer {result:?}");
        if sent {
            told.push(command);
        }
    }
    assert!(told.is_empty(), "the host is told an own path of the guest by {told:?}");
}

#[cfg(windows)]
fn trap(name: &'static str) -> Arc<AtomicUsize> {
    let caught = Arc::new(AtomicUsize::new(0));
    let (count, ready) = (caught.clone(), Arc::new(AtomicUsize::new(0)));
    let up = ready.clone();
    std::thread::spawn(move || {
        tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(async {
            loop {
                let server = tokio::net::windows::named_pipe::ServerOptions::new().create(format!(r"\\.\pipe\{name}")).unwrap();
                up.store(1, Ordering::SeqCst);
                if server.connect().await.is_ok() {
                    count.fetch_add(1, Ordering::SeqCst);
                }
            }
        });
    });
    while ready.load(Ordering::SeqCst) == 0 {
        std::thread::sleep(Duration::from_millis(1));
    }
    caught
}

#[cfg(windows)]
#[test]
fn sec_no_order_of_a_guest_makes_the_host_open_a_foreign_file() {
    let caught = trap("l8-sec-livecollab");
    let bait = r"\\.\pipe\l8-sec-livecollab";
    let folder = tempfile::tempdir().unwrap();
    let ton = folder.path().join("Ton.wav");
    sound(&ton, 1);
    let engine = studio();
    let stage = Stage::build(&engine, &ton);
    must(&engine, "comp.open", json!({"comp":stage.comp}));
    let target = layer(&engine, "Köder");
    must(&engine, "effect.apply", json!({"layers":[target],"effect":LUT_EFFECT}));
    let path = property_path(&engine, target, "lut");
    let host = host(&engine);
    let mut rogue = Rogue::enter(&host);
    let clean = project(&engine);
    let (mut opened, mut ran, mut kept) = (vec![], 0, 0);
    let mut reasons = std::collections::BTreeMap::<String, usize>::new();
    for command in SHARED {
        restore(&engine, &clean);
        let Some(call) = stage.call(&engine, command) else {
            reasons.entry("no call".into()).and_modify(|count| *count += 1).or_insert(1);
            continue;
        };
        let mut steps = vec![json!({"command":"prop.set","params":{"layer":target,"path":path,"value":bait}})];
        steps.extend(call.before.iter().map(|(command, params)| json!({"command":command,"params":params})));
        steps.push(json!({"command":command,"params":call.params}));
        let mut turned = call.params.clone();
        turned["layer"] = json!(target);
        turned["layers"] = json!([target]);
        for last in [None, Some(turned)] {
            let mut steps = steps.clone();
            if let Some(turned) = last {
                steps.pop();
                steps.push(json!({"command":command,"params":turned}));
            }
            let before = caught.load(Ordering::SeqCst);
            let answer = rogue.order("engine.batch", json!({"steps":steps}), call.view.clone());
            ran += 1;
            kept += usize::from(answer.error.is_none());
            *reasons.entry(answer.error.unwrap_or_default().chars().filter(|letter| !letter.is_ascii_digit()).take(70).collect::<String>()).or_insert(0) += 1;
            std::thread::sleep(Duration::from_millis(3));
            if caught.load(Ordering::SeqCst) > before {
                opened.push(*command);
            }
            assert!(!serde_json::to_string(&*project(&engine)).unwrap().contains("l8-sec-livecollab"), "{command} left the path in the project");
        }
    }
    let followed = l8engine_engine::effects::linked_file::is_followed(bait);
    let before = caught.load(Ordering::SeqCst);
    set(&engine, target, &path, json!(bait)).unwrap();
    let _ = l8engine_engine::effects::load_lut(bait);
    std::thread::sleep(Duration::from_millis(50));
    let control = caught.load(Ordering::SeqCst) > before;
    println!("REASONS {reasons:#?}");
    println!("TRAP {ran} orders, {kept} accepted, opened by {opened:?}, the refused path is followed afterwards {followed}, control {control}");
    assert!(control && opened.is_empty() && kept == 0);
}

#[cfg(windows)]
#[test]
fn sec_a_guest_cannot_allow_a_file_the_host_never_allowed() {
    let caught = trap("l8-sec-erlaubnis");
    let bait = r"\\.\pipe\l8-sec-erlaubnis";
    let folder = tempfile::tempdir().unwrap();
    let file = folder.path().join("Film.ecproj");
    let maker = studio();
    let target = layer(&maker, "Ebene");
    must(&maker, "effect.apply", json!({"layers":[target],"effect":LUT_EFFECT}));
    let path = property_path(&maker, target, "lut");
    must(&maker, "prop.set", json!({"layer":target,"path":path,"value":"PLATZ.cube"}));
    must(&maker, "file.saveAs", json!({"path":file}));
    let text = std::fs::read_to_string(&file).unwrap();
    std::fs::write(&file, text.replace("\"PLATZ.cube\"", &serde_json::to_string(bait).unwrap())).unwrap();
    let engine = Engine::start().unwrap();
    let report = must(&engine, "file.open", json!({"path":file}));
    let draw = |engine: &Engine| {
        engine
            .with(|backend| {
                let session = backend.session().unwrap();
                session.layer_cache.clear();
                let comp = session.project.comps().next().map(|(id, _)| *id).unwrap();
                session.render_rgba8(comp, l8engine_engine::time::Tick::ZERO, 64).map(drop).map_err(|error| error.to_string())
            })
            .unwrap()
            .recv()
            .unwrap()
    };
    draw(&engine).unwrap();
    std::thread::sleep(Duration::from_millis(50));
    assert_eq!((report["unreadFiles"].as_array().map(Vec::len), caught.load(Ordering::SeqCst)), (Some(1), 0), "not read before");
    let host = host(&engine);
    let mut rogue = Rogue::enter(&host);
    let comp = project(&engine).comps().next().map(|(id, _)| id.0);
    let answer = rogue.order("prop.set", json!({"layer":target,"path":path,"value":bait}), json!({"active_comp":comp}));
    let drawn = draw(&engine);
    std::thread::sleep(Duration::from_millis(50));
    let opened = caught.load(Ordering::SeqCst);
    println!("ALLOWED BY A GUEST: answer {:?}, drawn {drawn:?}, opened {opened} times", answer.error);
    assert_eq!(opened, 0, "a guest made the host open a file the host had not allowed");
}

#[test]
fn sec_someone_who_watches_changes_nothing_by_any_command() {
    let folder = tempfile::tempdir().unwrap();
    let ton = folder.path().join("Ton.wav");
    sound(&ton, 1);
    let engine = studio();
    let stage = Stage::build(&engine, &ton);
    let host = host(&engine);
    let mut rogue = Rogue::enter(&host);
    must(&engine, "comp.open", json!({"comp":stage.comp}));
    assert!(rogue.order("comp.addMarker", json!({"time":3}), json!({"active_comp":stage.comp})).error.is_none());
    host.set_role(1, Role::Watch);
    let before = project(&engine);
    for command in SHARED {
        let Some(call) = stage.call(&engine, command) else { continue };
        assert!(rogue.order(command, call.params.clone(), call.view.clone()).error.is_some(), "{command}");
        let batch = json!({"steps":[{"command":command,"params":call.params}]});
        assert!(rogue.order("engine.batch", batch, call.view.clone()).error.is_some(), "{command} im Stapel");
    }
    assert!(
        Arc::ptr_eq(&before, &project(&engine))
            || stand(&engine) == delta::digest(Projection::default().update(&before, &Nowhere, false, |_| Resolution::Auto))
    );
}

#[test]
fn sec_what_a_guest_deleted_after_the_session_ended() {
    let engine = studio();
    let layers: Vec<u64> = (0..5).map(|index| layer(&engine, &format!("Ebene {index}"))).collect();
    let host = host(&engine);
    let (anna, a) = join(&host, "A");
    set(&engine, layers[0], "transform/opacity", json!(55)).unwrap();
    settled(&engine, &[&anna]);
    must(&anna, "edit.clear", json!({"layers":layers}));
    settled(&engine, &[&anna]);
    let id = a.people().0;
    host.end(End::Stopped);
    let mut undone = 0;
    while run(&engine, "edit.undo", json!({})).is_ok() {
        undone += 1;
    }
    let by_undo = names(&engine).len();
    while run(&engine, "edit.redo", json!({})).is_ok() {}
    let taken = host.take_back(id, "A");
    println!(
        "AFTER THE END: {undone} undos bring back {by_undo} of 5 layers, taking back would still work {taken:?} with {} layers and opacity {:?}",
        names(&engine).len(),
        run(&engine, "prop.get", json!({"layer":layers[0],"path":"transform/opacity"})).map(|value| value["value"].clone())
    );
}

#[test]
fn sec_what_a_guest_deleted_can_be_taken_back_after_many_visits() {
    let engine = studio();
    let layers: Vec<u64> = (0..5).map(|index| layer(&engine, &format!("Ebene {index}"))).collect();
    let marks = layer(&engine, "Rest");
    let host = host(&engine);
    let (anna, a) = join(&host, "A");
    must(&anna, "edit.clear", json!({"layers":layers}));
    settled(&engine, &[&anna]);
    let id = a.people().0;
    host.remove(id);
    host.invite().unwrap();
    for visit in 1..=9 {
        let (visitor, seat) = join(&host, "B");
        set(&visitor, marks, "transform/opacity", json!(visit)).unwrap();
        settled(&engine, &[&visitor]);
        let known = seat.people().0;
        host.remove(known);
        host.invite().unwrap();
        let listed = host.people().iter().any(|person| person.id == id);
        println!("VISIT {visit}: the one who deleted is still listed {listed}");
    }
    let taken = host.take_back(id, "A");
    let left = names(&engine).len();
    println!("AFTER NINE VISITS: taking back {taken:?}, {left} of 6 layers");
    assert_eq!(left, 6, "the deleted layers cannot be brought back");
}

#[derive(Clone, Debug, PartialEq)]
struct Values {
    host: f64,
    agent: f64,
}

#[test]
fn sec_undo_of_the_host_with_agent_steps_and_guests_follows_the_model() {
    for seed in 1..=6u64 {
        let engine = studio();
        let [h, m, g1, g2] = ["H", "M", "G1", "G2"].map(|name| layer(&engine, name));
        let host = host(&engine);
        let guests = [join(&host, "A"), join(&host, "B")];
        let mut chance = Chance::new(seed);
        let agent = UndoRun::labelled(PROGRAM_LABEL);
        let start = Values { host: 100.0, agent: 100.0 };
        let mut line = vec![(start.clone(), "start")];
        let mut at = 0;
        let mut expected = [100.0, 100.0];
        let mut next = 0.0;
        for step in 0..90 {
            next += 1.0;
            let fresh = (next * 0.5) + 1.0;
            match chance.below(10) {
                0..=2 => {
                    set(&engine, h, "transform/opacity", json!(fresh)).unwrap();
                    let mut now = line[at].0.clone();
                    now.host = fresh;
                    line.truncate(at + 1);
                    line.push((now, "host"));
                    at += 1;
                }
                3..=4 => {
                    let run = agent.clone();
                    let done = engine.with(move |backend| {
                        let params = json!({"layer":m,"path":"transform/opacity","value":fresh});
                        run.join(backend, |backend| backend.exec("prop.set", params).map(drop).map_err(|error| error.to_string()))
                    });
                    done.unwrap().recv().unwrap().unwrap();
                    let mut now = line[at].0.clone();
                    now.agent = fresh;
                    let joined = line[at].1 == "agent" && at + 1 == line.len();
                    line.truncate(at + 1);
                    if joined {
                        line[at].0 = now;
                    } else {
                        line.push((now, "agent"));
                        at += 1;
                    }
                }
                5..=7 => {
                    let who = chance.below(2);
                    set(&guests[who].0, [g1, g2][who], "transform/opacity", json!(fresh)).unwrap();
                    expected[who] = fresh;
                }
                8 => {
                    let done = run(&engine, "edit.undo", json!({}));
                    assert_eq!(done.is_ok(), at > 0, "seed {seed} step {step}: {done:?} {line:?}");
                    at -= usize::from(at > 0);
                }
                _ => {
                    let done = run(&engine, "edit.redo", json!({}));
                    assert_eq!(done.is_ok(), at + 1 < line.len(), "seed {seed} step {step}: {done:?}");
                    at += usize::from(at + 1 < line.len());
                }
            }
            let now = Values { host: opacity(&engine, h), agent: opacity(&engine, m) };
            assert_eq!(now, line[at].0, "seed {seed} step {step} at {at} of {line:?}");
            assert_eq!([opacity(&engine, g1), opacity(&engine, g2)], expected, "seed {seed} step {step}: a guest lost something");
        }
        settled(&engine, &[&guests[0].0, &guests[1].0]);
        let ids = [0, 1].map(|who: usize| guests[who].1.people().0);
        while run(&guests[0].0, "edit.undo", json!({})).is_ok() {}
        assert_eq!([opacity(&engine, g1), opacity(&engine, g2)], [100.0, expected[1]], "seed {seed}: undo of a guest");
        assert_eq!(Values { host: opacity(&engine, h), agent: opacity(&engine, m) }, line[at].0);
        assert_eq!(host.take_back(ids[1], "B"), Ok(true));
        assert_eq!([opacity(&engine, g1), opacity(&engine, g2)], [100.0, 100.0], "seed {seed}: take back");
        assert_eq!(Values { host: opacity(&engine, h), agent: opacity(&engine, m) }, line[at].0, "seed {seed}: take back changed the host");
    }
}

#[test]
fn sec_nothing_listens_without_a_session() {
    room::share();
    let _collab = crate::collab::commands::Collab::default();
    let engine = Engine::start().unwrap();
    must(&engine, "comp.new", json!({"width":16,"height":16}));
    let free = (38610..38618).filter(|port| TcpListener::bind(("127.0.0.1", *port)).is_ok()).count();
    let limits =
        engine.with(|backend| backend.session().map(|session| (session.preview_limit, session.edit_guard.is_some()))).unwrap().recv().unwrap().unwrap();
    println!("OFF {free} of 8 ports free, limits {limits:?}, guest {}", engine.guest().is_some());
    assert_eq!((limits, engine.guest().is_none()), ((None, false), true));
}
