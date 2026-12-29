use super::support::*;
use crate::collab::code::Invite;
use crate::collab::guest::{Guest, Phase};
use crate::collab::host::{Host, listen};
use crate::collab::protocol::End;
use crate::l8engine::Engine;
use serde_json::json;
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::time::Duration;

fn through(wire: &Wire, host: &Host) -> Invite {
    Invite { address: wire.address, ..invite(host) }
}

#[test]
fn a_lost_connection_comes_back_with_everything_that_happened_meanwhile() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let wire = Wire::to(host.address);
    let (anna, a) = join_with(through(&wire, &host), "A");
    set(&anna, shared, "transform/opacity", json!(50)).unwrap();
    wire.cut();
    eventually("Verbindung weg", || a.phase() == Phase::Reconnecting);
    assert!(set(&anna, shared, "transform/opacity", json!(1)).unwrap_err().contains("nicht übernommen"));
    eventually("Gastgeber sieht Anna als getrennt", || host.people().iter().any(|person| person.name == "A" && !person.connected));
    set(&host_engine, shared, "transform/rotation", json!(12)).unwrap();
    must(&anna, "time.set", json!({"time":3}));
    wire.mend();
    eventually("wieder da", || active(&a));
    settled(&host_engine, &[&anna]);
    assert_eq!((opacity(&anna, shared), value(&anna, shared, "transform/rotation")), (50.0, json!(12.0)));
    assert_eq!(must(&anna, "project.summary", json!({}))["time"], json!(3.0));
    must(&anna, "edit.undo", json!({}));
    settled(&host_engine, &[&anna]);
    assert_eq!((opacity(&host_engine, shared), host.people().len()), (100.0, 2));
}

#[test]
fn every_change_arrives_exactly_once_over_a_bad_line() {
    let host_engine = studio();
    let host = host(&host_engine);
    let wire = Wire::to(host.address);
    wire.slow(Duration::from_millis(4));
    let (anna, a) = join_with(through(&wire, &host), "A");
    let mut confirmed = 0;
    std::thread::scope(|scope| {
        let breaker = scope.spawn(|| {
            for _ in 0..6 {
                std::thread::sleep(Duration::from_millis(350));
                wire.drop_all();
            }
        });
        let mut tried = 0;
        while !breaker.is_finished() || tried < 40 {
            tried += 1;
            confirmed += usize::from(run(&anna, "layer.newSolid", json!({"name":format!("Nr {tried}")})).is_ok());
            std::thread::sleep(Duration::from_millis(15));
        }
    });
    eventually("wieder da", || active(&a));
    settled(&host_engine, &[&anna]);
    let mut made = names(&host_engine);
    let count = made.len();
    made.sort();
    made.dedup();
    assert_eq!(made.len(), count, "doppelt ausgeführt");
    assert!(count >= confirmed && confirmed > 10, "{count} von {confirmed}");
}

#[test]
fn a_silent_line_is_noticed_and_a_final_loss_leaves_a_working_copy() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, a) = join(&host, "A");
    set(&anna, shared, "transform/opacity", json!(61)).unwrap();
    host.end(End::Stopped);
    eventually("beendet", || a.phase() == Phase::Ended(End::Stopped));
    eventually("eigene Kopie", || must(&anna, "project.summary", json!({}))["dirty"] == json!(true));
    set(&anna, shared, "transform/opacity", json!(62)).unwrap();
    assert_eq!((opacity(&anna, shared), opacity(&host_engine, shared)), (62.0, 61.0));
    eventually("Anschluss ist zu", || TcpStream::connect_timeout(&host.address.into(), Duration::from_millis(300)).is_err());
    set(&host_engine, shared, "transform/opacity", json!(63)).unwrap();
    must(&host_engine, "edit.undo", json!({}));
    assert_eq!(opacity(&host_engine, shared), 61.0);
}

#[test]
fn different_versions_are_told_apart_before_anything_is_shared() {
    let host_engine = studio();
    let host = host(&host_engine);
    let engine = Engine::start().unwrap();
    let before = stand(&engine);
    let error = Guest::join(engine.clone(), invite(&host), "9.9.9".into(), "A", nowhere(), silent()).err().unwrap();
    assert!(error.contains("verschiedene Versionen"), "{error}");
    assert_eq!((stand(&engine), host.people().len()), (before, 1));
}

#[test]
fn only_eight_people_fit() {
    let host_engine = studio();
    let host = host(&host_engine);
    let guests: Vec<_> = (0..7).map(|index| join(&host, &format!("G{index}"))).collect();
    let error = Guest::join(Engine::start().unwrap(), invite(&host), APP.into(), "Zu viel", nowhere(), silent()).err().unwrap();
    assert!(error.contains("voll"), "{error}");
    let mut colors: Vec<u8> = host.people().iter().map(|person| person.color).collect();
    colors.sort_unstable();
    assert_eq!(colors, (0..8).collect::<Vec<u8>>());
    let made = layer(&guests[3].0, "Von G3");
    settled(&host_engine, &guests.iter().map(|(engine, _)| engine).collect::<Vec<_>>());
    assert!(made > 0);
}

#[test]
fn a_session_takes_the_next_free_port_and_the_code_leads_there() {
    let taken = listen(Ipv4Addr::LOCALHOST).unwrap();
    let listener: TcpListener = listen(Ipv4Addr::LOCALHOST).unwrap();
    assert_ne!(taken.local_addr().unwrap(), listener.local_addr().unwrap());
    let host_engine = studio();
    let host = host_on(&host_engine, listener);
    let typed = Invite::parse(&invite(&host).text()).unwrap();
    let (anna, _a) = join_with(typed, "A");
    settled(&host_engine, &[&anna]);
}

#[test]
fn nobody_there_gives_a_clear_answer() {
    let free = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap().local_addr().unwrap();
    let std::net::SocketAddr::V4(address) = free else { unreachable!() };
    let error = Guest::join(Engine::start().unwrap(), Invite { address, secret: [0; 5] }, APP.into(), "A", nowhere(), silent()).err().unwrap();
    assert!(error.contains("nicht erreichbar"), "{error}");
}

#[test]
fn a_project_changed_while_joining_is_never_replaced() {
    let host_engine = studio();
    let host = host(&host_engine);
    let wire = Wire::to(host.address);
    wire.slow(Duration::from_millis(150));
    let invite = through(&wire, &host);
    let engine = studio();
    let joining = engine.clone();
    let joined = std::thread::spawn(move || Guest::join(joining, invite, APP.into(), "A", nowhere(), silent()).map(drop));
    std::thread::sleep(Duration::from_millis(200));
    layer(&engine, "Meine Arbeit");
    let error = joined.join().unwrap().unwrap_err();
    assert!(error.contains("geändert"), "{error}");
    assert_eq!(names(&engine), ["Meine Arbeit"]);
    layer(&engine, "Geht weiter");
    must(&engine, "edit.undo", json!({}));
    must(&engine, "edit.undo", json!({}));
    assert!(names(&engine).is_empty());
}

#[test]
fn leaving_without_a_connection_frees_the_editor_for_the_next_session() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let first = host(&host_engine);
    let wire = Wire::to(first.address);
    let (anna, a) = join_with(through(&wire, &first), "A");
    wire.cut();
    eventually("Verbindung weg", || a.phase() == Phase::Reconnecting);
    a.leave();
    let start = std::time::Instant::now();
    let second = host(&anna);
    set(&anna, shared, "transform/opacity", json!(30)).unwrap();
    assert!(start.elapsed() < Duration::from_secs(2), "{:?}", start.elapsed());
    let (ben, _b) = join(&second, "B");
    std::thread::sleep(Duration::from_secs(1));
    set(&anna, shared, "transform/opacity", json!(40)).unwrap();
    settled(&anna, &[&ben]);
    assert_eq!(opacity(&ben, shared), 40.0);
    must(&anna, "edit.undo", json!({}));
    assert_eq!(opacity(&anna, shared), 30.0);
}
