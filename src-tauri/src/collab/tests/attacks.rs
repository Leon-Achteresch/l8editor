use super::support::*;
use crate::collab::channel::{self, Incoming, Receiver, Sender};
use crate::collab::code::Invite;
use crate::collab::guest::Guest;
use crate::collab::handshake::{self, Gate, Key};
use crate::collab::host::Host;
use crate::collab::protocol::{self, Answer, FromGuest, FromHost, Order};
use crate::l8engine::Engine;
use serde_json::{Value, json};
use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::{Duration, Instant};

pub struct Rogue {
    sender: Sender,
    receiver: Receiver,
    seq: u64,
}

impl Rogue {
    pub fn enter(host: &Host) -> Self {
        let tunnel = handshake::knock(TcpStream::connect(host.address).unwrap(), &Key::Code(invite(host).secret)).ok().unwrap();
        let (sender, receiver, _) = channel::open(tunnel, 1 << 26).unwrap();
        let mut rogue = Self { sender, receiver, seq: 0 };
        rogue.say(&FromGuest::Hello { protocol: protocol::VERSION, app: APP.into(), name: "Böse".into(), have: Vec::new() });
        rogue
    }

    fn say(&mut self, message: &FromGuest) {
        self.sender.message(&serde_json::to_vec(message).unwrap()).unwrap();
    }

    pub fn throw(&mut self, command: &str, params: Value, view: Value) {
        self.seq += 1;
        let view = view.as_object().cloned().unwrap_or_default();
        self.say(&FromGuest::Order { order: Order { seq: self.seq, command: command.into(), params, view } });
    }

    pub fn repeat(&mut self) {
        let order = Order { seq: self.seq, command: String::new(), params: Value::Null, view: Default::default() };
        self.say(&FromGuest::Order { order });
    }

    pub fn leave(&mut self) {
        self.say(&FromGuest::Leave);
    }

    pub fn hears_the_end(&mut self) -> bool {
        while let Ok(incoming) = self.receiver.next() {
            if let Incoming::Message(message) = incoming
                && matches!(serde_json::from_slice(&message), Ok(FromHost::End { .. }))
            {
                return true;
            }
        }
        false
    }

    pub fn order(&mut self, command: &str, params: Value, view: Value) -> Answer {
        self.throw(command, params, view);
        loop {
            if let Ok(Incoming::Message(message)) = self.receiver.next()
                && let FromHost::Answer { answer } = serde_json::from_slice(&message).unwrap()
            {
                return answer;
            }
        }
    }

    fn thrown_out(&mut self) -> bool {
        let start = Instant::now();
        while start.elapsed() < PATIENCE {
            if self.receiver.next().is_err() {
                return true;
            }
        }
        false
    }
}

fn wrong(host: &Host) -> Invite {
    let mut wrong = invite(host);
    wrong.secret[0] ^= 1;
    wrong
}

#[test]
fn a_wrong_code_gets_nowhere_and_guessing_locks_the_door() {
    let host_engine = studio();
    let host = host(&host_engine);
    let right = invite(&host);
    let elsewhere: std::net::IpAddr = [192, 168, 7, 7].into();
    for attempt in 0..5 {
        let engine = Engine::start().unwrap();
        let error = Guest::join(engine, wrong(&host), APP.into(), "X", nowhere(), silent()).err().unwrap();
        assert!(error.contains("Code"), "{attempt}: {error}");
    }
    assert!(Guest::join(Engine::start().unwrap(), right, APP.into(), "X", nowhere(), silent()).is_err());
    assert!(host.invitation().is_some());
    assert_eq!(host.attempt(elsewhere), Some(right.secret));
    for stranger in 0..250u8 {
        for _ in 0..5 {
            let _ = host.attempt([10, 0, 0, stranger].into());
        }
    }
    assert!(host.attempt(elsewhere).is_none() && host.invitation().is_none());
    host.invite().unwrap();
    assert!(invite(&host) != right);
    let (anna, _a) = join(&host, "A");
    settled(&host_engine, &[&anna]);
    assert_eq!(host.people().len(), 2);
}

#[test]
fn right_codes_never_use_up_the_attempts() {
    let host_engine = studio();
    let host = host(&host_engine);
    for _ in 0..7 {
        let (_, guest) = join(&host, "A");
        guest.leave();
        eventually("wieder allein", || host.people().len() == 1);
    }
    assert!(host.invitation().is_some());
}

#[test]
fn strangers_who_talk_nonsense_or_nothing_leave_the_host_alone() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let idle: Vec<TcpStream> = (0..12).map(|_| TcpStream::connect(host.address).unwrap()).collect();
    for noise in [&b"GET / HTTP/1.1\r\n\r\n"[..], b"L8COLLAB\x09\x01", b"L8COLLAB\x01\x07", &[0xff; 4096]] {
        let mut stream = TcpStream::connect(host.address).unwrap();
        let _ = stream.write_all(noise);
        let _ = stream.set_read_timeout(Some(Duration::from_millis(200)));
        let _ = stream.read(&mut [0; 64]);
    }
    set(&host_engine, shared, "transform/opacity", json!(3)).unwrap();
    drop(idle);
    eventually("Tür wieder frei", || {
        let engine = Engine::start().unwrap();
        Guest::join(engine, invite(&host), APP.into(), "A", nowhere(), silent()).is_ok()
    });
    assert_eq!(opacity(&host_engine, shared), 3.0);
}

#[test]
fn a_rogue_guest_reaches_neither_files_nor_settings_nor_scripts() {
    let folder = tempfile::tempdir().unwrap();
    let secret = folder.path().join("geheim.cube");
    std::fs::write(&secret, "LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n").unwrap();
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let target = folder.path().join("neu");
    let comp = must(&host_engine, "project.summary", json!({}))["activeComp"].clone();
    let mut rogue = Rogue::enter(&host);
    let before = stand(&host_engine);
    let view = json!({"active_comp":comp,"selected_layers":[shared],"watch_folder":folder.path()});
    for (command, params) in [
        ("file.saveAs", json!({"path":target})),
        ("file.save", json!({})),
        ("file.import", json!({"paths":[secret]})),
        ("file.open", json!({"path":secret})),
        ("file.newProject", json!({})),
        ("comp.saveFrameAs", json!({"path":target})),
        ("renderQueue.add", json!({"output":target})),
        ("renderQueue.render", json!({})),
        ("script.run", json!({"code":"1+1"})),
        ("prefs.set", json!({"key":"general.undoLevels","value":1})),
        ("prop.setExpression", json!({"layer":shared,"path":"transform/opacity","expression":"1"})),
        ("layer.openSource", json!({"layer":shared})),
        ("layer.newModel", json!({"path":secret})),
        ("l8.workspaceRestore", json!({"project":"{}"})),
        ("l8.workspaceCapture", json!({})),
        ("motion.apply", json!({"layers":[shared],"preset":"fade"})),
        ("clip.rippleDelete", json!({"layers":[shared]})),
        ("clip.group", json!({"layers":[shared]})),
        ("audio.normalize", json!({"layers":[shared]})),
        ("color.adjust", json!({"layers":[shared],"exposure":1})),
        ("comp.reframe", json!({"comp":comp})),
        ("renderQueue.future", json!({"path":target})),
        ("neu.befehl", json!({})),
        ("engine.batch", json!({"steps":[{"command":"layer.rename","params":{"layer":shared,"name":"X"}},{"command":"file.saveAs","params":{"path":target}}]})),
    ] {
        let answer = rogue.order(command, params, view.clone());
        assert!(answer.error.is_some() && answer.result.is_none(), "{command}");
    }
    assert_eq!(stand(&host_engine), before);
    let effect = rogue.order("effect.apply", json!({"layers":[shared],"effect":LUT_EFFECT}), view.clone());
    assert_eq!(effect.error, None);
    let property = property_path(&host_engine, shared, "lut");
    let clean = stand(&host_engine);
    let linked = format!("a: 1\n- !<FileTransform> {{src: '{}'}}\n", secret.to_string_lossy());
    let trailing = format!("{}\n", secret.to_string_lossy());
    for path in [
        secret.to_string_lossy().into_owned(),
        trailing,
        linked,
        "geheim.cube\n".into(),
        "../geheim.cube".into(),
        "geheim.cube".into(),
        r"\\server\share\x.cube".into(),
    ] {
        let answer = rogue.order("prop.set", json!({"layer":shared,"path":property,"value":path}), view.clone());
        assert!(answer.error.is_some(), "{path}");
        assert_eq!(stand(&host_engine), clean, "{path}");
    }
    assert!(!target.exists());
    assert_eq!(std::fs::read_dir(folder.path()).unwrap().count(), 1);
    let session = host_engine.with(|backend| {
        let session = backend.session().unwrap();
        (
            session.prefs.general.undo_levels,
            session.state.watch_folder.clone(),
            session.importer.is_some(),
            session.exporter.is_some(),
            session.script.is_some(),
        )
    });
    let (levels, watched, importer, exporter, script) = session.unwrap().recv().unwrap();
    assert!(levels > 1 && watched.is_none() && importer && exporter && script);
}

#[test]
fn oversized_malformed_and_broken_messages_end_only_that_connection() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, a) = join(&host, "A");
    let mut large = Rogue::enter(&host);
    let _ = large.sender.message(&vec![b' '; 3 << 20]);
    assert!(large.thrown_out());
    let mut garbled = Rogue::enter(&host);
    garbled.sender.message(b"{\"type\":\"wat\"}").unwrap();
    assert!(garbled.thrown_out());
    let mut twice = Rogue::enter(&host);
    twice.say(&FromGuest::Hello { protocol: protocol::VERSION, app: APP.into(), name: "X".into(), have: Vec::new() });
    assert!(twice.thrown_out());
    let mut deep = Rogue::enter(&host);
    deep.sender.message(format!("{{\"type\":\"order\",\"order\":{}1{}}}", "[".repeat(50_000), "]".repeat(50_000)).as_bytes()).unwrap();
    assert!(deep.thrown_out());
    set(&anna, shared, "transform/opacity", json!(17)).unwrap();
    settled(&host_engine, &[&anna]);
    assert!(active(&a));
}

#[test]
fn a_flood_of_orders_is_slowed_down_and_the_host_keeps_working() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let mut rogue = Rogue::enter(&host);
    let comp = must(&host_engine, "project.summary", json!({}))["activeComp"].clone();
    let view = json!({"active_comp":comp}).as_object().cloned().unwrap();
    let mut sender = rogue.sender;
    let flood = std::thread::spawn(move || {
        for seq in 1..=3000 {
            let order = Order { seq, command: "prop.set".into(), params: json!({"layer":shared,"path":"transform/rotation","value":seq}), view: view.clone() };
            if sender.message(&serde_json::to_vec(&FromGuest::Order { order }).unwrap()).is_err() {
                return;
            }
        }
    });
    let reading = std::thread::spawn(move || while rogue.receiver.next().is_ok() {});
    let mut slowest = Duration::ZERO;
    for step in 0..30 {
        let start = Instant::now();
        set(&host_engine, shared, "transform/opacity", json!(step)).unwrap();
        slowest = slowest.max(start.elapsed());
        std::thread::sleep(Duration::from_millis(20));
    }
    println!("Längste Wartezeit des Gastgebers unter Flut: {slowest:?}");
    assert!(slowest < Duration::from_secs(2), "{slowest:?}");
    host.end(protocol::End::Stopped);
    let _ = flood.join();
    let _ = reading.join();
    assert_eq!(opacity(&host_engine, shared), 29.0);
}

#[test]
fn a_listener_on_the_line_learns_nothing_and_cannot_change_it() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Streng geheim");
    let host = host(&host_engine);
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let std::net::SocketAddr::V4(address) = listener.local_addr().unwrap() else { unreachable!() };
    let target = host.address;
    let heard = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
    let ears = heard.clone();
    let meddle = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let switch = meddle.clone();
    std::thread::spawn(move || {
        for near in listener.incoming().flatten() {
            let far = TcpStream::connect(target).unwrap();
            for (mut from, mut to) in [(near.try_clone().unwrap(), far.try_clone().unwrap()), (far, near)] {
                let (ears, switch) = (ears.clone(), switch.clone());
                std::thread::spawn(move || {
                    let mut bytes = [0; 2048];
                    while let Ok(count @ 1..) = from.read(&mut bytes) {
                        ears.lock().unwrap().extend_from_slice(&bytes[..count]);
                        if switch.swap(false, std::sync::atomic::Ordering::SeqCst) {
                            bytes[count - 1] ^= 1;
                        }
                        if to.write_all(&bytes[..count]).is_err() {
                            break;
                        }
                    }
                    let _ = to.shutdown(std::net::Shutdown::Both);
                });
            }
        }
    });
    let (anna, a) = join_with(Invite { address, ..invite(&host) }, "Anna-Klarname");
    set(&anna, shared, "transform/opacity", json!(44)).unwrap();
    let text = String::from_utf8_lossy(&heard.lock().unwrap()).into_owned();
    assert!(!text.contains("geheim") && !text.contains("Klarname") && !text.contains("opacity"));
    meddle.store(true, std::sync::atomic::Ordering::SeqCst);
    let _ = set(&anna, shared, "transform/opacity", json!(45));
    eventually("nach der Störung wieder verbunden", || active(&a) && stand(&anna) == stand(&host_engine));
    assert!([44.0, 45.0].contains(&opacity(&host_engine, shared)));
}

#[test]
fn orders_still_waiting_when_someone_is_removed_change_nothing() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let mut rogue = Rogue::enter(&host);
    let comp = must(&host_engine, "project.summary", json!({}))["activeComp"].clone();
    let view = json!({"active_comp":comp});
    assert!(rogue.order("prop.set", json!({"layer":shared,"path":"transform/opacity","value":60}), view.clone()).error.is_none());
    let (release, held) = std::sync::mpsc::channel::<()>();
    host_engine
        .post(move |_| {
            let _ = held.recv();
        })
        .unwrap();
    for seq in 2..=20 {
        let view = view.as_object().cloned().unwrap();
        rogue.say(&FromGuest::Order {
            order: Order { seq, command: "prop.set".into(), params: json!({"layer":shared,"path":"transform/opacity","value":seq}), view },
        });
    }
    std::thread::sleep(Duration::from_millis(300));
    let id = host.people().iter().find(|person| person.name == "Böse").unwrap().id;
    let removing = host.clone();
    let removed = std::thread::spawn(move || removing.remove(id));
    std::thread::sleep(Duration::from_millis(100));
    release.send(()).unwrap();
    removed.join().unwrap();
    assert!(rogue.thrown_out());
    assert_eq!(opacity(&host_engine, shared), 60.0);
}

#[test]
fn a_rogue_guest_can_neither_fill_nor_freeze_the_host_nor_spoil_its_file() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let comp = must(&host_engine, "project.summary", json!({}))["activeComp"].clone();
    let mut rogue = Rogue::enter(&host);
    let view = json!({"active_comp":comp,"selected_layers":[shared],"mask_interp":{"keyframeRate":1e300}});
    for command in ["keys.wiggle", "keys.smooth", "mask.interpolate", "paths.nullsFollowPoints", "prop.convertExpressionToKeyframes"] {
        assert!(rogue.order(command, json!({}), view.clone()).error.is_some(), "{command}");
    }
    let text = rogue.order("layer.newText", json!({"text":"x".repeat(900_000)}), view.clone());
    assert_eq!(text.error, None);
    let heavy = text.result.unwrap()["layer"].clone();
    let before = stand(&host_engine);
    let doubling: Vec<Value> = (0..1000).map(|_| json!({"command":"edit.duplicate","params":{}})).collect();
    let mut selection = view.clone();
    selection["selected_layers"] = json!([heavy]);
    let start = Instant::now();
    let grown = rogue.order("engine.batch", json!({"steps":doubling}), selection.clone());
    println!("Verdoppeln im Stapel nach {:?}: {:?}", start.elapsed(), grown.error);
    assert!(grown.error.unwrap().contains("zu groß"));
    assert_eq!(stand(&host_engine), before);
    let mut made = 0;
    while rogue.order("edit.duplicate", json!({"layers":[heavy]}), selection.clone()).error.is_none() {
        made += 1;
        assert!(made < 60);
    }
    assert!(made > 10, "{made}");
    let full = stand(&host_engine);
    for (command, params) in [
        ("comp.settings", json!({"comp":comp,"background":[1e300, 0, 0]})),
        ("comp.settings", json!({"comp":comp,"duration":1e9})),
        ("comp.new", json!({"name":"Endlos","width":100,"height":100,"duration":1e12,"frameRate":25})),
    ] {
        assert!(rogue.order(command, params.clone(), view.clone()).error.is_some(), "{params}");
        assert_eq!(stand(&host_engine), full, "{params}");
    }
    project(&host_engine).to_file_json().unwrap();
}

#[test]
fn a_guest_leaves_no_trace_in_the_hosts_settings() {
    let host_engine = studio();
    let text = must(&host_engine, "layer.newText", json!({"text":"Hallo"}))["layer"].clone();
    let host = host(&host_engine);
    let fonts = |engine: &Engine| engine.with(|backend| backend.session().unwrap().prefs.recent_fonts_shown().to_vec()).unwrap().recv().unwrap();
    let before = fonts(&host_engine);
    let (anna, _a) = join(&host, "A");
    must(&anna, "layer.setText", json!({"layer":text,"font":"Fremde Schrift"}));
    assert_eq!(fonts(&host_engine), before);
    let config = host_engine.with(|backend| backend.session().unwrap().edit_guard.is_none()).unwrap().recv().unwrap();
    assert!(config);
}

#[test]
fn someone_removed_does_not_return_through_a_spare_connection() {
    let host_engine = studio();
    let host = host(&host_engine);
    let _rogue = Rogue::enter(&host);
    eventually("beigetreten", || host.people().len() == 2);
    let tunnel = handshake::knock(TcpStream::connect(host.address).unwrap(), &Key::Code(invite(&host).secret)).ok().unwrap();
    let (mut sender, mut receiver, _) = channel::open(tunnel, 1 << 20).unwrap();
    let id = host.people().iter().find(|person| person.name == "Böse").unwrap().id;
    host.remove(id);
    let hello = FromGuest::Hello { protocol: protocol::VERSION, app: APP.into(), name: "Wieder da".into(), have: Vec::new() };
    sender.message(&serde_json::to_vec(&hello).unwrap()).unwrap();
    let Ok(Incoming::Message(answer)) = receiver.next() else { panic!("keine Antwort") };
    assert!(matches!(serde_json::from_slice(&answer).unwrap(), FromHost::End { reason: protocol::End::Removed, .. }));
    assert_eq!(host.people().len(), 1);
}

#[test]
fn a_connection_that_never_introduces_itself_is_dropped() {
    let host_engine = studio();
    let host = host(&host_engine);
    let mut stream = TcpStream::connect(host.address).unwrap();
    let tunnel = handshake::knock(stream.try_clone().unwrap(), &Key::Code(invite(&host).secret)).ok().unwrap();
    let start = Instant::now();
    stream.write_all(&[0xff, 0xff]).unwrap();
    while stream.write_all(&[0]).is_ok() {
        assert!(start.elapsed() < Duration::from_secs(20));
        std::thread::sleep(Duration::from_millis(500));
    }
    drop(tunnel);
    assert_eq!(host.people().len(), 1);
}

#[test]
fn naming_the_same_thing_a_thousand_times_costs_nothing() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let comp = must(&host_engine, "project.summary", json!({}))["activeComp"].clone();
    let mut rogue = Rogue::enter(&host);
    let view = json!({"active_comp":comp});
    let start = Instant::now();
    for (command, params) in [
        ("edit.duplicate", json!({"layers":vec![shared; 5000]})),
        ("edit.duplicate", json!({"layers":[json!(shared), json!("Ebene"), json!("#2"), json!("#02")]})),
        ("project.duplicate", json!({"items":vec![comp.clone(); 5000]})),
        ("scene3d.make3d", json!({"layers":vec![shared; 5000]})),
        ("material.preset", json!({"layers":vec![shared; 5000],"preset":"metal"})),
        ("edit.duplicate", json!({})),
    ] {
        let mut view = view.clone();
        view["selected_layers"] = json!(vec![shared; 20_000]);
        let _ = rogue.order(command, params, view);
    }
    assert!(rogue.order("edit.duplicate", json!({"layers":vec![shared; 5001]}), view.clone()).error.is_some());
    println!("Wiederholte Einträge: {:?}", start.elapsed());
    assert!(start.elapsed() < Duration::from_secs(10), "{:?}", start.elapsed());
    assert_eq!(project(&host_engine).comps().count(), 2);
    assert!(names(&host_engine).len() <= 10, "{:?}", names(&host_engine).len());
}

#[test]
fn doubling_to_the_limit_stays_quick() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let comp = must(&host_engine, "project.summary", json!({}))["activeComp"].clone();
    let mut rogue = Rogue::enter(&host);
    let (mut all, mut slowest) = (vec![shared], Duration::ZERO);
    loop {
        let start = Instant::now();
        let answer = rogue.order("edit.duplicate", json!({"layers":all}), json!({"active_comp":comp}));
        slowest = slowest.max(start.elapsed());
        let Some(made) = answer.result.filter(|_| answer.error.is_none()) else {
            break;
        };
        all.extend(made.as_array().unwrap().iter().filter_map(Value::as_u64));
        assert!(all.len() <= 1000);
    }
    println!("Verdoppeln bis {} Ebenen, längster Schritt {slowest:?}", all.len());
    assert!(all.len() == 512 && slowest < Duration::from_secs(4), "{} {slowest:?}", all.len());
}

#[test]
fn undoing_and_redoing_does_not_hide_growth() {
    let host_engine = studio();
    let host = host(&host_engine);
    let comp = must(&host_engine, "project.summary", json!({}))["activeComp"].clone();
    let mut rogue = Rogue::enter(&host);
    let view = json!({"active_comp":comp});
    let mut most = 0;
    for _ in 0..3 {
        let mut made = 0;
        while made < 20 && rogue.order("layer.newText", json!({"text":"x".repeat(1_000_000)}), view.clone()).error.is_none() {
            made += 1;
        }
        for _ in 0..made {
            rogue.order("edit.undo", json!({}), view.clone());
        }
        let mut steps = vec![json!({"command":"edit.redo"}); made];
        steps.push(json!({"command":"layer.newNull"}));
        rogue.order("engine.batch", json!({"steps":steps}), view.clone());
        most = most.max(crate::collab::policy::weight(&*project(&host_engine)));
    }
    assert!(most < 40 << 20, "{most}");
}
