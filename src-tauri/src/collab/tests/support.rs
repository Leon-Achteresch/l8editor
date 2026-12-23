use super::room;
use crate::collab::code::Invite;
use crate::collab::guest::{Guest, Phase};
use crate::collab::host::Host;
use crate::collab::projection::{Places, Projection};
use crate::collab::{Notice, Report, delta};
use crate::l8engine::Engine;
use l8engine_engine::project::{Project, Resolution};
use serde_json::{Value, json};
use std::io::{Read, Write};
use std::net::{Ipv4Addr, Shutdown, SocketAddr, SocketAddrV4, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub const APP: &str = "1.2.3";
pub const PATIENCE: Duration = Duration::from_secs(30);

pub struct Nowhere;

impl Places for Nowhere {
    fn place(&self, _: &str) -> Option<String> {
        None
    }
}

pub fn nowhere() -> std::path::PathBuf {
    std::env::temp_dir().join("l8editor-gibt-es-nicht")
}

pub fn silent() -> Report {
    Arc::new(|_: Notice| {})
}

pub fn run(engine: &Engine, command: &str, params: Value) -> Result<Value, String> {
    engine.call(command.into(), params)
}

pub fn must(engine: &Engine, command: &str, params: Value) -> Value {
    run(engine, command, params.clone()).unwrap_or_else(|error| panic!("{command} {params}: {error}"))
}

pub fn studio() -> Engine {
    room::share();
    let engine = Engine::start().unwrap();
    must(&engine, "comp.new", json!({"name":"Film","width":320,"height":180,"duration":10,"frameRate":25}));
    engine
}

pub fn layer(engine: &Engine, name: &str) -> u64 {
    let made = must(engine, "layer.newSolid", json!({"name":name,"color":"#ff0000"}));
    made["layer"].as_u64().unwrap_or_else(|| panic!("{made}"))
}

pub fn host_on(engine: &Engine, listener: TcpListener) -> Arc<Host> {
    Host::start(engine.clone(), listener, APP.into(), "Anna", "Film".into(), silent()).unwrap()
}

pub fn host(engine: &Engine) -> Arc<Host> {
    host_on(engine, TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap())
}

pub fn invite(host: &Host) -> Invite {
    host.invitation().unwrap().0
}

pub fn join_with(invite: Invite, name: &str) -> (Engine, Arc<Guest>) {
    room::share();
    let engine = Engine::start().unwrap();
    let guest = Guest::join(engine.clone(), invite, APP.into(), name, nowhere(), silent()).unwrap();
    (engine, guest)
}

pub fn join(host: &Host, name: &str) -> (Engine, Arc<Guest>) {
    join_with(invite(host), name)
}

pub fn project(engine: &Engine) -> Arc<Project> {
    engine.with(|backend| backend.session().unwrap().project.clone()).unwrap().recv().unwrap()
}

pub fn stand(engine: &Engine) -> String {
    delta::digest(Projection::default().update(&project(engine), &Nowhere, false, |_| Resolution::Auto))
}

pub fn eventually(what: &str, check: impl Fn() -> bool) {
    let start = Instant::now();
    while !check() {
        assert!(start.elapsed() < PATIENCE, "{what}");
        std::thread::sleep(Duration::from_millis(10));
    }
}

pub fn settled(host: &Engine, guests: &[&Engine]) {
    eventually("alle haben denselben Stand", || {
        let wanted = stand(host);
        guests.iter().all(|guest| stand(guest) == wanted)
    });
}

pub fn opacity(engine: &Engine, layer: u64) -> f64 {
    value(engine, layer, "transform/opacity").as_f64().unwrap()
}

pub fn value(engine: &Engine, layer: u64, path: &str) -> Value {
    must(engine, "prop.get", json!({"layer":layer,"path":path}))["value"].clone()
}

pub fn set(engine: &Engine, layer: u64, path: &str, value: Value) -> Result<Value, String> {
    run(engine, "prop.set", json!({"layer":layer,"path":path,"value":value}))
}

pub const LUT_EFFECT: &str = "ec.utility.applylut";
pub const BLUR_EFFECT: &str = "ec.blur.gaussian";

pub fn property_path(engine: &Engine, layer: u64, name: &str) -> String {
    fn find(group: &l8engine_engine::project::PropGroup, name: &str) -> Option<u64> {
        group.children.iter().find_map(|node| match node {
            l8engine_engine::project::Node::Prop(property) => property.match_id.ends_with(name).then_some(property.uid),
            l8engine_engine::project::Node::Group(group) => find(group, name),
        })
    }
    let project = project(engine);
    let layer = project.comps().find_map(|(_, comp)| comp.layer(l8engine_engine::project::LayerId(layer))).unwrap();
    layer.props.path_of(find(layer.effects().unwrap(), name).unwrap()).unwrap()
}

pub fn names(engine: &Engine) -> Vec<String> {
    project(engine).comps().flat_map(|(_, comp)| comp.layers.iter().map(|layer| layer.name.clone()).collect::<Vec<_>>()).collect()
}

pub fn active(guest: &Guest) -> bool {
    guest.phase() == Phase::Active
}

pub struct Chance(u64);

impl Chance {
    pub fn new(seed: u64) -> Self {
        Self(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1)
    }

    pub fn below(&mut self, end: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % end as u64) as usize
    }
}

pub struct Wire {
    pub address: SocketAddrV4,
    delay: Arc<AtomicU64>,
    open: Arc<AtomicBool>,
    streams: Arc<Mutex<Vec<TcpStream>>>,
}

impl Wire {
    pub fn to(target: SocketAddrV4) -> Self {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let SocketAddr::V4(address) = listener.local_addr().unwrap() else { unreachable!() };
        let wire = Self { address, delay: Arc::default(), open: Arc::new(AtomicBool::new(true)), streams: Arc::default() };
        let (delay, open, streams) = (wire.delay.clone(), wire.open.clone(), wire.streams.clone());
        std::thread::spawn(move || {
            for near in listener.incoming().flatten() {
                let Some(far) = open.load(Ordering::SeqCst).then(|| TcpStream::connect(target).ok()).flatten() else { continue };
                streams.lock().unwrap().extend([near.try_clone().unwrap(), far.try_clone().unwrap()]);
                carry(near.try_clone().unwrap(), far.try_clone().unwrap(), delay.clone());
                carry(far, near, delay.clone());
            }
        });
        wire
    }

    pub fn slow(&self, delay: Duration) {
        self.delay.store(delay.as_millis() as u64, Ordering::SeqCst);
    }

    pub fn cut(&self) {
        self.open.store(false, Ordering::SeqCst);
        self.drop_all();
    }

    pub fn drop_all(&self) {
        for stream in self.streams.lock().unwrap().drain(..) {
            let _ = stream.shutdown(Shutdown::Both);
        }
    }

    pub fn mend(&self) {
        self.open.store(true, Ordering::SeqCst);
    }
}

fn carry(mut from: TcpStream, mut to: TcpStream, delay: Arc<AtomicU64>) {
    std::thread::spawn(move || {
        let mut bytes = [0; 1400];
        while let Ok(count) = from.read(&mut bytes) {
            std::thread::sleep(Duration::from_millis(delay.load(Ordering::SeqCst)));
            if count == 0 || to.write_all(&bytes[..count]).is_err() {
                break;
            }
        }
        let _ = to.shutdown(Shutdown::Both);
        let _ = from.shutdown(Shutdown::Both);
    });
}
