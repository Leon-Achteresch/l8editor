use super::support::*;
use crate::collab::code::Invite;
use crate::collab::guest::Guest;
use crate::l8engine::Engine;
use l8engine_engine::project::{Footage, ItemKind};
use serde_json::{Value, json};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

fn picture(path: &Path, color: [u8; 3]) -> String {
    image::RgbaImage::from_fn(32, 32, |x, y| image::Rgba([color[0], color[1].wrapping_add(x as u8 * 4), color[2].wrapping_add(y as u8 * 4), 255]))
        .save(path)
        .unwrap();
    path.to_string_lossy().into_owned()
}

pub fn sound(path: &Path, megabytes: usize) -> String {
    let bytes = megabytes << 20;
    let mut file = std::io::BufWriter::new(std::fs::File::create(path).unwrap());
    let mut header = Vec::new();
    header.extend(b"RIFF");
    header.extend((36 + bytes as u32).to_le_bytes());
    header.extend(b"WAVEfmt ");
    header.extend(16u32.to_le_bytes());
    header.extend([1, 0, 2, 0]);
    header.extend(48_000u32.to_le_bytes());
    header.extend(192_000u32.to_le_bytes());
    header.extend([4, 0, 16, 0]);
    header.extend(b"data");
    header.extend((bytes as u32).to_le_bytes());
    file.write_all(&header).unwrap();
    let mut chance = Chance::new(7);
    let block: Vec<u8> = (0..1 << 20).map(|_| chance.below(256) as u8).collect();
    (0..megabytes).for_each(|_| file.write_all(&block).unwrap());
    file.flush().unwrap();
    path.to_string_lossy().into_owned()
}

fn import(engine: &Engine, path: &str) {
    let done = must(engine, "file.import", json!({"paths":[path],"addToComp":true}));
    assert_eq!(done["errors"].as_array().map_or(0, Vec::len), 0, "{done}");
}

fn footage(engine: &Engine) -> Vec<Footage> {
    project(engine).items.values().filter_map(|item| if let ItemKind::Footage(footage) = &item.kind { Some(footage.clone()) } else { None }).collect()
}

fn pixels(engine: &Engine) -> Value {
    must(engine, "l8.frame", json!({"time":0,"maxSide":160}))["src"].clone()
}

fn join_to(invite: Invite, folder: &Path) -> (Engine, Arc<Guest>) {
    let engine = Engine::start().unwrap();
    let guest = Guest::join(engine.clone(), invite, APP.into(), "A", folder.to_path_buf(), silent()).unwrap();
    (engine, guest)
}

fn complete(engine: &Engine, count: usize) {
    eventually("alle Medien sind da", || {
        let footage = footage(engine);
        footage.len() == count && footage.iter().all(|footage| !footage.missing && Path::new(&footage.path).is_file())
    });
}

fn listing(folder: &Path) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(folder) else { return Vec::new() };
    entries.flatten().map(|entry| entry.path()).flat_map(|path| if path.is_dir() { listing(&path) } else { vec![path] }).collect()
}

#[test]
fn media_follow_the_project_and_look_the_same_on_both_sides() {
    let (source, target) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let host_engine = studio();
    import(&host_engine, &picture(&source.path().join("Logo.png"), [200, 40, 10]));
    let host = host(&host_engine);
    let (anna, a) = join_to(invite(&host), target.path());
    complete(&anna, 1);
    assert_eq!(pixels(&anna), pixels(&host_engine));
    settled(&host_engine, &[&anna]);
    let path = footage(&anna)[0].path.clone();
    assert!(Path::new(&path).starts_with(target.path()), "{path}");
    let seen = serde_json::to_string(&*project(&anna)).unwrap();
    assert!(!seen.contains(&*source.path().file_name().unwrap().to_string_lossy()));
    import(&host_engine, &picture(&source.path().join("Später.png"), [10, 40, 200]));
    complete(&anna, 2);
    eventually("gleiches Bild", || pixels(&anna) == pixels(&host_engine));
    assert_eq!(a.media(), (None, false, None));
    host.end(crate::collab::protocol::End::Stopped);
    eventually("Kopie", || must(&anna, "project.summary", json!({}))["dirty"] == json!(true));
    assert_eq!(pixels(&anna), pixels(&host_engine));
    let copy = target.path().join("Kopie.ecproj");
    must(&anna, "file.saveAs", json!({"path":copy}));
    let reopened = Engine::start().unwrap();
    must(&reopened, "file.open", json!({"path":copy}));
    assert_eq!(pixels(&reopened), pixels(&host_engine));
}

#[test]
fn files_that_are_gone_stay_named_and_do_not_hold_anything_up() {
    let (source, target) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let host_engine = studio();
    let gone = picture(&source.path().join("Weg.png"), [1, 2, 3]);
    import(&host_engine, &gone);
    import(&host_engine, &picture(&source.path().join("Da.png"), [9, 9, 9]));
    std::fs::remove_file(&gone).unwrap();
    let host = host(&host_engine);
    let (anna, _a) = join_to(invite(&host), target.path());
    eventually("die vorhandene Datei ist da", || footage(&anna).iter().filter(|footage| !footage.missing).count() == 1);
    let missing = footage(&anna).into_iter().find(|footage| footage.missing).unwrap();
    assert_eq!(missing.path, "Weg.png");
    settled(&host_engine, &[&anna]);
    assert_eq!(host.media(), (false, None));
}

#[test]
fn large_media_survive_a_broken_line_and_leave_room_for_editing() {
    let (source, target) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    import(&host_engine, &sound(&source.path().join("Musik.wav"), 120));
    let host = host(&host_engine);
    let wire = Wire::to(host.address);
    let (anna, a) = join_to(Invite { address: wire.address, ..invite(&host) }, target.path());
    let start = Instant::now();
    eventually("Übertragung läuft", || a.media().0.is_some_and(|(done, _)| done > 4 << 20));
    let mut slowest = Duration::ZERO;
    for step in 0..10 {
        let start = Instant::now();
        set(&anna, shared, "transform/opacity", json!(step)).unwrap();
        slowest = slowest.max(start.elapsed());
    }
    let before = a.media().0.map_or(0, |(done, _)| done);
    wire.drop_all();
    eventually("macht dort weiter, wo es aufgehört hat", || active(&a) && a.media().0.is_none_or(|(done, _)| done >= before));
    complete(&anna, 1);
    println!("120 MB: {:?}, längste Bearbeitung währenddessen {slowest:?}", start.elapsed());
    assert!(slowest < Duration::from_secs(3), "{slowest:?}");
    let arrived = std::fs::read(&footage(&anna)[0].path).unwrap();
    assert!(arrived == std::fs::read(source.path().join("Musik.wav")).unwrap());
    assert!(listing(target.path()).iter().all(|path| path.extension().is_none_or(|extension| extension != "teil" && extension != "l8pack")));
    settled(&host_engine, &[&anna]);
}

#[test]
fn a_file_effect_reaches_the_guest_without_the_hosts_folder() {
    let (source, target) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    let table = source.path().join("Look.cube");
    std::fs::write(&table, "LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n").unwrap();
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    must(&host_engine, "effect.apply", json!({"layers":[shared],"effect":LUT_EFFECT}));
    let path = property_path(&host_engine, shared, "lut");
    set(&host_engine, shared, &path, json!(table)).unwrap();
    let host = host(&host_engine);
    let (anna, _a) = join_to(invite(&host), target.path());
    eventually("die Tabelle ist da", || {
        value(&anna, shared, &path).as_str().is_some_and(|path| Path::new(path).is_file() && Path::new(path).starts_with(target.path()))
    });
    let before = stand(&host_engine);
    let stolen = source.path().join("Fremd.cube");
    std::fs::copy(&table, &stolen).unwrap();
    assert!(set(&anna, shared, &path, json!(stolen)).is_err());
    assert!(set(&anna, shared, &path, json!("../Fremd.cube")).is_err());
    assert_eq!(stand(&host_engine), before);
    set(&anna, shared, "transform/opacity", json!(50)).unwrap();
    settled(&host_engine, &[&anna]);
}
