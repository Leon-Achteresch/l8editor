use super::attacks::Rogue;
use super::limits::restore;
use super::room;
use super::stage::Stage;
use super::support::*;
use super::transfer::sound;
use crate::collab::channel;
use crate::collab::code::{Invite, Secret};
use crate::collab::guest::Guest;
use crate::collab::handshake::{self, Gate, Key, Refusal, TICKET_ID_BYTES, TICKET_KEY_BYTES, Ticket};
use crate::collab::host::Host;
use crate::collab::policy::{self, SHARED};
use crate::collab::protocol::{Answer, End, FromHost, Role};
use crate::collab::splice;
use crate::l8engine::Engine;
use l8engine_engine::project::{Layer, LayerId};
use serde_json::{Value, json};
use std::net::{IpAddr, SocketAddr, TcpListener, TcpStream};
use std::sync::Arc;
use std::time::{Duration, Instant};

struct Scene {
    engine: Engine,
    host: Arc<Host>,
    rogue: Rogue,
    layer: u64,
    view: Value,
}

fn scene() -> Scene {
    let engine = studio();
    let layer = layer(&engine, "Ebene");
    let host = host(&engine);
    let rogue = Rogue::enter(&host);
    let view = json!({"active_comp":must(&engine, "project.summary", json!({}))["activeComp"]});
    Scene { engine, host, rogue, layer, view }
}

impl Scene {
    fn order(&mut self, command: &str, params: Value) -> Answer {
        self.rogue.order(command, params, self.view.clone())
    }

    fn done(&mut self, command: &str, params: Value) -> Value {
        let answer = self.order(command, params);
        assert_eq!(answer.error, None, "{command}");
        answer.result.unwrap_or_default()
    }

    fn fill(&mut self, wanted: usize) -> Vec<u64> {
        let mut all = vec![self.layer];
        while all.len() < wanted {
            let part = all[..all.len().min(wanted - all.len())].to_vec();
            all.extend(self.done("edit.duplicate", json!({"layers":part})).as_array().unwrap().iter().filter_map(Value::as_u64));
        }
        all
    }

    fn rogue_id(&self) -> u32 {
        let found = || self.host.people().iter().find(|person| person.name == "Böse").map(|person| person.id);
        eventually("beigetreten", || found().is_some());
        found().unwrap()
    }
}

fn layer_of(engine: &Engine, id: u64) -> Arc<Layer> {
    let project = project(engine);
    project.comps().find_map(|(_, comp)| comp.layers.as_arcs().iter().find(|layer| layer.id == LayerId(id)).cloned()).unwrap()
}

#[test]
fn references_in_a_batch_cannot_multiply_memory() {
    let mut scene = scene();
    let all = scene.fill(900);
    let steps = json!([{"command":"layer.select","params":{"layers":all}},{"command":"layer.rename","params":{"x":vec!["$1"; 20_000]}}]);
    let error = scene.order("engine.batch", json!({"steps":steps})).error.unwrap();
    assert!(error.contains("insert too much") && error.chars().count() <= 400, "{error}");
}

#[test]
fn repeating_an_order_number_never_piles_up_answers() {
    let mut scene = scene();
    let all = scene.fill(900);
    let steps = vec![json!({"command":"layer.select","params":{"layers":all}}); 150];
    scene.done("engine.batch", json!({"steps":steps}));
    let id = scene.rogue_id();
    let most = (0..300).map(|_| {
        scene.rogue.repeat();
        scene.host.unread(id)
    });
    assert!(most.max().unwrap() <= 1);
}

#[test]
fn orders_of_guests_leave_nothing_in_the_hosts_command_log() {
    let mut scene = scene();
    let kept = |engine: &Engine| {
        let read = engine.with(|backend| {
            let session = backend.session().unwrap();
            (session.journal.len(), session.events.len())
        });
        read.unwrap().recv().unwrap()
    };
    let before = kept(&scene.engine);
    for step in 0..20 {
        let (layer, comment) = (scene.layer, format!("{step}{}", "x".repeat(100_000)));
        scene.done("layer.setComment", json!({"layers":[layer],"comment":comment}));
    }
    assert_eq!(kept(&scene.engine), before);
}

#[test]
fn heavy_layers_stay_bounded_and_merge_quickly_into_the_hosts_history() {
    let mut scene = scene();
    for step in 0..30 {
        set(&scene.engine, scene.layer, "transform/opacity", json!(50 + step)).unwrap();
    }
    let layer = scene.layer;
    let uid = layer_of(&scene.engine, layer).props.prop("transform/rotation").unwrap().uid;
    scene.view["selected_layers"] = json!([layer]);
    scene.view["selected_props"] = json!([[layer, uid]]);
    scene.view["selected_keys"] = json!([]);
    let steps: Vec<Value> = (0..1000)
        .map(|step| json!({"command":"prop.addKey","params":{"layer":layer,"path":"transform/rotation","time":f64::from(step) * 0.04,"value":step}}))
        .collect();
    scene.done("engine.batch", json!({"steps":steps}));
    let mut far = 40.0;
    let refused = loop {
        scene.done("edit.copy", json!({}));
        if let Some(error) = scene.order("keys.paste", json!({"time":far})).error {
            break error;
        }
        far *= 2.0;
        assert!(far < 10_000.0);
    };
    assert_eq!(refused, policy::TOO_BIG);
    let start = Instant::now();
    for step in 0..40 {
        scene.done("layer.rename", json!({"layer":layer,"name":format!("N{step}")}));
    }
    assert!(start.elapsed() < Duration::from_secs(20), "{:?}", start.elapsed());
    let kept = (0..60).take_while(|_| scene.order("edit.undo", json!({})).error.is_none()).count();
    assert!((8..40).contains(&kept), "{kept}");
}

#[test]
fn a_batch_without_any_edit_still_runs_out_of_time_and_removal_stops_it() {
    let mut scene = scene();
    let all = scene.fill(1000);
    scene.view["selected_layers"] = json!(all);
    let steps = vec![json!({"command":"edit.copy"}); 1000];
    let start = Instant::now();
    let error = scene.order("engine.batch", json!({"steps":steps})).error.unwrap();
    assert!(error.contains(policy::TOO_SLOW) && start.elapsed() < Duration::from_secs(6), "{error} nach {:?}", start.elapsed());
    std::thread::sleep(Duration::from_secs(4));
    scene.rogue.throw("engine.batch", json!({"steps":steps}), scene.view.clone());
    std::thread::sleep(Duration::from_millis(300));
    let start = Instant::now();
    scene.host.remove(scene.rogue_id());
    assert!(start.elapsed() < Duration::from_secs(1), "{:?}", start.elapsed());
}

#[test]
fn the_host_never_waits_behind_a_queue_of_guest_orders() {
    let mut scene = scene();
    let all = scene.fill(1000);
    scene.view["selected_layers"] = json!(all);
    let steps = vec![json!({"command":"edit.copy"}); 300];
    for _ in 0..8 {
        scene.rogue.throw("engine.batch", json!({"steps":steps}), scene.view.clone());
    }
    std::thread::sleep(Duration::from_millis(500));
    let start = Instant::now();
    set(&scene.engine, scene.layer, "transform/opacity", json!(12)).unwrap();
    assert!(start.elapsed() < Duration::from_secs(5), "{:?}", start.elapsed());
}

#[test]
fn someone_who_may_only_watch_cannot_come_back_as_an_editor() {
    let mut scene = scene();
    let code = invite(&scene.host);
    scene.host.set_role(scene.rogue_id(), Role::Watch);
    let layer = scene.layer;
    assert!(scene.order("layer.rename", json!({"layer":layer,"name":"B"})).error.is_some());
    assert!(scene.host.invitation().is_none());
    assert!(Guest::join(Engine::start().unwrap(), code, APP.into(), "Böse", nowhere(), silent()).is_err());
    scene.host.set_role(scene.rogue_id(), Role::Edit);
    scene.host.invite().unwrap();
    assert!(scene.host.invitation().is_some());
}

#[test]
fn hiding_someone_who_already_left_keeps_the_invitation() {
    let mut scene = scene();
    let layer = scene.layer;
    scene.done("layer.rename", json!({"layer":layer,"name":"B"}));
    let id = scene.rogue_id();
    scene.rogue.leave();
    eventually("gegangen", || scene.host.people().iter().any(|person| person.id == id && person.left));
    scene.host.remove(id);
    assert!(scene.host.invitation().is_some());
}

#[test]
fn nested_shape_groups_and_compositions_have_an_end() {
    let mut scene = scene();
    let mut steps = vec![json!({"command":"layer.newShape"}), json!({"command":"layer.addShapeItem","params":{"layer":"$1.layer","kind":"group"}})];
    steps.extend((2..992).map(|step| {
        let inner = if step == 2 { "$2.uid".to_string() } else { format!("${step}.group") };
        json!({"command":"path.groupShapes","params":{"layer":"$1.layer","items":[inner]}})
    }));
    assert!(scene.order("engine.batch", json!({"steps":steps})).error.unwrap().contains("nested too deeply"));

    let mut inner = scene.view["active_comp"].clone();
    let refused = (0..12).find_map(|level| {
        let outer = scene.done("comp.new", json!({"name":format!("K{level}"),"width":64,"height":64,"duration":60,"frameRate":25}))["comp"].clone();
        let steps = vec![json!({"command":"layer.addItem","params":{"comp":outer,"item":inner}}); 8];
        inner = outer;
        scene.order("engine.batch", json!({"steps":steps})).error
    });
    assert_eq!(refused.as_deref(), Some(policy::TOO_BIG));
}

#[test]
fn a_guest_can_take_back_deleting_much_of_the_host() {
    let engine = studio();
    let first = layer(&engine, "Ebene");
    let mut all = vec![first];
    while all.len() < 1200 {
        let part = &all[..all.len().min(1200 - all.len())];
        all.extend(must(&engine, "edit.duplicate", json!({"layers":part})).as_array().unwrap().iter().filter_map(Value::as_u64));
    }
    for _ in 0..36 {
        let made = must(&engine, "layer.newText", json!({"text":"x".repeat(1_000_000)}));
        all.extend(made["layer"].as_u64());
    }
    let host = host(&engine);
    let mut rogue = Rogue::enter(&host);
    let view = json!({"active_comp":must(&engine, "project.summary", json!({}))["activeComp"]});
    assert_eq!(rogue.order("edit.clear", json!({"layers":all}), view.clone()).error, None);
    assert_eq!(names(&engine).len(), 0);
    assert_eq!(rogue.order("edit.undo", json!({}), view).error, None);
    assert_eq!(names(&engine).len(), all.len());
}

#[test]
fn new_fonts_travel_without_the_whole_project_and_only_so_often() {
    let mut scene = scene();
    for _ in 0..8 {
        scene.done("layer.newText", json!({"text":"x".repeat(1_000_000)}));
    }
    let small = scene.done("layer.newText", json!({"text":"x"}))["layer"].clone();
    for font in ["Arial", "Georgia", "Verdana", "Impact"] {
        scene.done("layer.setText", json!({"layer":small,"font":font}));
        std::thread::sleep(Duration::from_millis(1300));
    }
    let parcels = scene.host.parcels();
    assert!(parcels.iter().all(|bytes| *bytes < 7 << 20), "{parcels:?}");
}

#[test]
fn answers_never_name_a_folder_of_the_host() {
    let folder = tempfile::Builder::new().prefix("geheimordner-").tempdir().unwrap();
    let path = folder.path().join("Ton.wav");
    sound(&path, 1);
    let engine = studio();
    let stage = Stage::build(&engine, &path);
    let host = host(&engine);
    let mut rogue = Rogue::enter(&host);
    let clean = project(&engine);
    let mut leaks = Vec::new();
    for command in SHARED {
        restore(&engine, &clean);
        let Some(call) = stage.call(&engine, command) else {
            continue;
        };
        for (command, params) in call.before.iter().map(|(command, params)| (*command, params)).chain([(*command, &call.params)]) {
            let answer = serde_json::to_string(&rogue.order(command, params.clone(), call.view.clone())).unwrap();
            if answer.contains("geheimordner") {
                leaks.push(format!("{command}: {answer}"));
            }
        }
    }
    assert_eq!(leaks, Vec::<String>::new());
}

#[test]
fn the_cut_tool_and_every_other_batch_of_the_editor_work_for_guests() {
    let batch = |commands: &[&str]| json!({"steps":commands.iter().map(|command| json!({"command":command})).collect::<Vec<_>>()});
    for commands in [
        &["time.set", "edit.splitLayer", "time.set", "comp.setTimelineTracks"][..],
        &["prop.set", "prop.set"],
        &["layer.select", "keys.move"],
        &["prop.addKey", "keys.setEase"],
        &["prop.select", "keys.select", "keys.delete"],
    ] {
        assert_eq!(policy::place("engine.batch", &batch(commands)), policy::Place::Shared, "{commands:?}");
        assert_eq!(policy::allow("engine.batch", &batch(commands)), Ok(()), "{commands:?}");
    }
    assert!(matches!(policy::place("engine.batch", &batch(&["prop.set", "layer.selectNext"])), policy::Place::Refused(_)));
}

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

fn hostile_host(message: String) -> Invite {
    room::share();
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let SocketAddr::V4(address) = listener.local_addr().unwrap() else { unreachable!() };
    let secret = [1, 2, 3, 4, 5];
    std::thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let (tunnel, _) = handshake::answer(stream, &OpenGate(secret)).ok().unwrap();
        let (mut sender, mut receiver, _) = channel::open(tunnel, 1 << 20).unwrap();
        let _ = receiver.next();
        let welcome = FromHost::Welcome { you: 1, ticket_id: "00".repeat(16), ticket_key: "00".repeat(32), project: "X".into(), comp: None };
        sender.message(&serde_json::to_vec(&welcome).unwrap()).unwrap();
        let _ = sender.message(message.as_bytes());
        let _ = receiver.next();
    });
    Invite { address, secret }
}

#[test]
fn a_guest_drops_messages_that_would_only_fill_its_memory() {
    let zeros = ",0".repeat(16 << 19);
    for message in [
        format!("{{\"state\":{{\"revision\":1,\"junk\":[0{zeros}]}}}}"),
        format!("{{\"answer\":{{\"answer\":{{\"seq\":1,\"revision\":1,\"result\":[0{zeros}],\"error\":null,\"view\":{{}}}}}}}}"),
    ] {
        let (invite, engine) = (hostile_host(message), Engine::start().unwrap());
        assert!(Guest::join(engine, invite, APP.into(), "Anna", nowhere(), silent()).is_err());
    }
}

#[test]
fn a_broken_line_while_coming_back_is_not_mistaken_for_a_wrong_key() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    std::thread::spawn(move || {
        for _ in 0..2 {
            let (mut stream, _) = listener.accept().unwrap();
            let _ = std::io::Read::read(&mut stream, &mut [0; 256]);
            let _ = std::io::Write::write_all(&mut stream, &[0]);
        }
    });
    let ticket = Ticket::new().unwrap();
    let broken = handshake::knock(TcpStream::connect(address).unwrap(), &Key::Ticket(ticket)).err().unwrap();
    assert!(matches!(broken, Refusal::Unreachable));
}

#[test]
fn merging_layers_by_property_gives_the_same_as_merging_their_files() {
    let engine = studio();
    let id = layer(&engine, "Ebene");
    let state = |engine: &Engine| layer_of(engine, id);
    let edits: Vec<(&str, Value)> = vec![
        ("prop.set", json!({"layer":id,"path":"transform/opacity","value":40})),
        ("prop.addKey", json!({"layer":id,"path":"transform/rotation","time":1,"value":10})),
        ("prop.addKey", json!({"layer":id,"path":"transform/rotation","time":2,"value":20})),
        ("prop.addKey", json!({"layer":id,"path":"transform/rotation","time":1,"value":30})),
        ("effect.apply", json!({"layers":[id],"effect":BLUR_EFFECT})),
        ("effect.apply", json!({"layers":[id],"effect":"Tint"})),
        ("layer.rename", json!({"layer":id,"name":"Neu"})),
        ("layer.addMask", json!({"layer":id})),
        ("layer.setBlendMode", json!({"layers":[id],"mode":"multiply"})),
        ("effect.remove", json!({"layer":id,"effect":1})),
        ("layer.style.dropShadow", json!({"layers":[id]})),
        ("prop.toggleAnimation", json!({"layer":id,"path":"transform/rotation"})),
    ];
    let mut states = vec![state(&engine)];
    for (command, params) in edits {
        must(&engine, command, params);
        states.push(state(&engine));
    }
    let mut compared = 0;
    for (at, own) in states.iter().enumerate() {
        for pair in states.windows(2) {
            for (old, new) in [(&pair[0], &pair[1]), (&pair[1], &pair[0])] {
                let quick = splice::layer((old, &splice::bare(old)), (new, &splice::bare(new)), own);
                let slow = crate::collab::overlay::merge_value(&**old, &**new, &**own);
                assert_eq!(quick, slow, "Stand {at}");
                compared += 1;
            }
        }
    }
    assert!(compared > 200, "{compared}");
}

#[test]
fn every_way_to_draw_gives_up_when_its_time_is_over() {
    let engine = studio();
    let layer = layer(&engine, "Ebene");
    let comp = must(&engine, "project.summary", json!({}))["activeComp"].as_u64().unwrap();
    let limit = |limit: Option<Duration>| engine.with(move |backend| backend.session().unwrap().preview_limit = limit).unwrap().recv().unwrap();
    let drawn = |time: f64| {
        let batch = json!({"steps":[{"command":"prop.set","params":{"layer":layer,"path":"transform/position","value":[100,90,0]}}]});
        let moved = engine.with(move |backend| {
            let (mut preview, time) = crate::viewer::preview(backend, json!({"comp":comp,"time":time,"batch":batch})).unwrap();
            preview.render(None, Some(time), 160).is_ok()
        });
        let dragged =
            engine.with(move |backend| crate::drag_layers::split(backend, &json!({"comp":comp,"layers":[layer],"maxSide":160})).unwrap().len() > 1000);
        [
            run(&engine, "l8.frame", json!({"time":time,"maxSide":160})).is_ok(),
            run(&engine, "l8.thumbnail", json!({"item":comp})).is_ok(),
            moved.unwrap().recv().unwrap(),
            dragged.unwrap().recv().unwrap(),
        ]
    };
    assert_eq!(drawn(0.1), [true; 4]);
    limit(Some(Duration::ZERO));
    assert_eq!(drawn(0.2), [false; 4]);
    limit(None);
    assert_eq!(drawn(0.3), [true; 4]);
}

#[test]
fn everyone_is_told_when_the_session_ends_while_a_large_change_is_on_its_way() {
    let mut scene = scene();
    must(&scene.engine, "layer.setComment", json!({"layer":scene.layer,"comment":"a".repeat(24 << 20)}));
    std::thread::sleep(Duration::from_millis(700));
    scene.host.end(End::Stopped);
    scene.rogue.throw("edit.copy", json!({}), scene.view.clone());
    std::thread::sleep(Duration::from_millis(200));
    assert!(scene.rogue.hears_the_end());
}

#[test]
fn everyone_is_told_when_the_session_ends_while_orders_wait() {
    let mut scene = scene();
    let all = scene.fill(1000);
    scene.view["selected_layers"] = json!(all);
    for _ in 0..4 {
        scene.rogue.throw("engine.batch", json!({"steps":vec![json!({"command":"edit.copy"}); 200]}), scene.view.clone());
    }
    scene.host.end(End::Stopped);
    assert!(scene.rogue.hears_the_end());
    let layer = scene.layer;
    let start = Instant::now();
    set(&scene.engine, layer, "transform/opacity", json!(5)).unwrap();
    assert!(start.elapsed() < Duration::from_secs(5));
}
