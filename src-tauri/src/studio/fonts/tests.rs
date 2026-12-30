use super::*;
use crate::studio::consent::{self, Topic};
use crate::ai::agent::ToolHost;
use crate::ai::test_server::{Page, serve_pages};
use crate::studio::lab::Lab;
use l8engine_engine::text::fonts::{INTER_BOLD, INTER_REGULAR};
use serde_json::{Value, json};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, OnceLock};

fn renamed(font: &[u8], family: &str) -> Vec<u8> {
    let mut bytes = font.to_vec();
    let from = |text: &str| text.encode_utf16().flat_map(u16::to_be_bytes).collect::<Vec<u8>>();
    let (old, new) = (from("Inter"), from(family));
    assert_eq!(old.len(), new.len());
    let mut at = 0;
    while let Some(place) = bytes[at..].windows(old.len()).position(|part| part == old) {
        at += place;
        bytes[at..at + new.len()].copy_from_slice(&new);
    }
    bytes
}

fn site(license: &'static str, seen: Arc<AtomicUsize>) -> Google {
    let base: Arc<OnceLock<String>> = Arc::default();
    let own = base.clone();
    let files = serve_pages(move |path| {
        seen.fetch_add(1, Ordering::SeqCst);
        let page = |body: Vec<u8>| Page { status: 200, location: None, body };
        let base = own.get().unwrap();
        match path {
            "/metadata/fonts" => page(json!({"familyMetadataList": [
                {"family": "Prüfe", "category": "Serif", "popularity": 2, "isOpenSource": true, "fonts": {"400": {}, "700": {}, "700i": {}}},
                {"family": "Zuerst", "category": "Sans Serif", "popularity": 1, "isOpenSource": true, "fonts": {"400": {}}},
                {"family": "Teuer", "category": "Serif", "popularity": 3, "isOpenSource": false, "fonts": {}},
            ]}).to_string().into()),
            "/download/list?family=Zuerst" => {
                let list = json!({"manifest": {"files": [{"filename": "OFL.txt", "contents": license}], "fileRefs": [
                    {"filename": "static/Zuerst-Regular.ttf", "url": format!("{base}/regular")}, {"filename": "static/Zuerst-Bold.ttf", "url": format!("{base}/bold")},
                ]}});
                page([b")]}'\n".to_vec(), list.to_string().into()].concat())
            }
            "/download/list?family=Pr%C3%BCfe" => page(json!({"manifest": {"files": [{"filename": "OFL.txt", "contents": license}], "fileRefs": [{"filename": "P-Regular.ttf", "url": "https://example.com/p.ttf"}]}}).to_string().into()),
            "/regular" => page(renamed(INTER_REGULAR, "Zuers")),
            "/bold" => page(renamed(INTER_BOLD, "Zuers")),
            _ => Page { status: 404, location: None, body: Vec::new() },
        }
    });
    base.set(files.clone()).unwrap();
    Google::at(&files, &files)
}

const OFL: &str = "Copyright\nSIL OPEN FONT LICENSE Version 1.1";

fn lab(google: Google) -> Lab {
    let mut lab = Lab::new();
    lab.studio.fonts = Arc::new(google);
    lab
}

#[test]
fn a_dropped_font_lies_beside_the_project_and_is_usable_at_once() {
    let lab = Lab::new();
    let place = lab.videos.path().join("Haus Schrift.ttf");
    std::fs::write(&place, renamed(INTER_BOLD, "Haus1")).unwrap();
    let paths = [place.to_string_lossy().into_owned()];
    let added = import(&lab.project(), &paths).unwrap();
    assert_eq!((added[0].family.as_str(), added[0].weights.as_slice()), ("Haus1", [700].as_slice()));
    assert_eq!(import(&lab.project(), &paths).unwrap(), added);
    let kept: Vec<_> = std::fs::read_dir(lab.videos.path().join("Schriften/Haus1")).unwrap().flatten().collect();
    assert_eq!(kept.len(), 1, "the same font is kept once");
    assert!(lab.tool("list_fonts", json!({"query": "Haus1"})).unwrap().text.contains("Haus1"));
    assert_eq!(crate::studio::stage::fonts::chosen(&["Haus1:700".into()]).unwrap()[0].found, 700);
    let broken = lab.videos.path().join("kaputt.woff2");
    let broken_files: [Vec<u8>; 4] = [b"wOF2".to_vec(), [b"wOF2".as_slice(), [0xff_u8; 200].as_slice()].concat(), b"Text".to_vec(), Vec::new()];
    for bytes in broken_files {
        std::fs::write(&broken, bytes).unwrap();
        assert!(import(&lab.project(), &[broken.to_string_lossy().into_owned()]).unwrap_err().contains("keine lesbare Schrift"));
    }
    assert!(!lab.videos.path().join("Schriften/kaputt").exists());
}

#[test]
fn google_fonts_ask_once_and_leave_the_license_beside_the_font() {
    let seen = Arc::new(AtomicUsize::new(0));
    let mut lab = lab(site(OFL, seen.clone()));
    let add = json!({"add": "zuerst", "weights": [400, 700]});
    lab.approve = Some(false);
    let refused = lab.host(async |host| (host.run("font", &add).await, host.run("font", &json!({"search": "x"})).await));
    assert!(refused.0.unwrap_err().contains("möchte keine Schriften") && refused.1.is_err());
    assert_eq!((lab.asked.lock().unwrap().len(), seen.load(Ordering::SeqCst)), (1, 0), "asked once, nothing sent");
    lab.memory = crate::studio::memory::Memory::default();
    lab.approve = Some(true);
    let told = lab.tool("font", add).unwrap().text;
    assert!(told.contains("„Zuers“: 400, 700") && told.contains("\"Zuers:700\""), "{told}");
    let folder = lab.videos.path().join("Schriften/Zuers");
    assert_eq!(std::fs::read_to_string(folder.join("OFL.txt")).unwrap(), OFL);
    let found = lab.tool("font", json!({"search": "serif"})).unwrap().text;
    assert!(found.contains("- Zuerst (Sans Serif): 400\n- Prüfe (Serif): 400, 700, kursiv") && !found.contains("Teuer"), "{found}");
    assert_eq!(lab.asked.lock().unwrap().len(), 2, "the consent is kept");
    assert!(lab.tool("font", json!({"add": "Teuer"})).unwrap_err().contains("freie Lizenz"));
    assert!(lab.tool("font", json!({"add": "Prüfe"})).unwrap_err().contains("fremden Adresse"));
    assert!(lab.tool("font", json!({"add": "Fehlt"})).unwrap_err().contains("gibt es bei Google Fonts nicht"));
    consent::set(&lab.root(), Topic::GoogleFonts, false).unwrap();
    lab.approve = Some(false);
    assert!(lab.tool("font", json!({"search": "serif"})).is_err(), "taking the consent back works at once");
}

#[test]
fn a_font_without_a_free_license_or_without_net_is_not_loaded() {
    let lab = lab(site("All rights reserved", Arc::default()));
    consent::set(&lab.root(), Topic::GoogleFonts, true).unwrap();
    assert!(lab.tool("font", json!({"add": "Zuerst"})).unwrap_err().contains("freie Lizenz"));
    assert!(!lab.videos.path().join("Schriften").exists());
    let mut offline = lab;
    offline.studio.fonts = Arc::new(Google::at("http://127.0.0.1:9", "http://127.0.0.1:9"));
    let error: Result<Value, String> = offline.tool("font", json!({"add": "Zuerst"})).map(|_| Value::Null);
    assert!(error.unwrap_err().contains("nicht erreichbar"));
}

fn packed(font: &[u8]) -> Vec<u8> {
    let count = usize::from(u16::from_be_bytes([font[4], font[5]]));
    let number = |at: usize| u32::from_be_bytes(*font[at..].first_chunk().unwrap()) as usize;
    let (mut directory, mut tables) = (Vec::<u8>::new(), Vec::<u8>::new());
    for record in (0..count).map(|table| 12 + table * 16) {
        let (tag, from, length) = (&font[record..record + 4], number(record + 8), number(record + 12));
        let as_it_is = if matches!(tag, b"glyf" | b"loca") { 3 << 6 } else { 0 };
        directory.push(63 | as_it_is);
        directory.extend(tag);
        let groups: Vec<u8> = (0..5).rev().map(|group| (length >> (7 * group)) as u8 & 0x7f).skip_while(|group| *group == 0).collect();
        directory.extend(groups.iter().enumerate().map(|(place, group)| if place + 1 < groups.len() { group | 0x80 } else { *group }));
        tables.extend(&font[from..from + length]);
    }
    assert!((1 << 16..1 << 20).contains(&tables.len()));
    let mut stream = (1_u32 << 2 | (tables.len() as u32 - 1) << 4 | 1 << 24).to_le_bytes().to_vec();
    stream.extend(tables);
    stream.push(3);
    let mut out = [b"wOF2".as_slice(), &font[..4]].concat();
    out.extend(((48 + directory.len() + stream.len()) as u32).to_be_bytes());
    out.extend([font[4], font[5], 0, 0]);
    out.extend((font.len() as u32).to_be_bytes());
    out.extend((stream.len() as u32).to_be_bytes());
    out.extend([0; 24]);
    out.extend(directory);
    out.extend(stream);
    out
}

#[test]
fn a_web_font_becomes_a_normal_one() {
    let lab = Lab::new();
    let place = lab.videos.path().join("Netz.woff2");
    std::fs::write(&place, packed(&renamed(INTER_REGULAR, "Netz1"))).unwrap();
    let added = import(&lab.project(), &[place.to_string_lossy().into_owned()]).unwrap();
    assert_eq!((added[0].family.as_str(), added[0].weights.as_slice()), ("Netz1", [400].as_slice()));
    assert!(lab.videos.path().join("Schriften/Netz1/Netz.ttf").is_file());
}

#[test]
#[ignore = "fragt Google Fonts wirklich"]
fn the_real_google_fonts_answers_as_expected() {
    let lab = lab(Google::default());
    consent::set(&lab.root(), Topic::GoogleFonts, true).unwrap();
    for (family, weights) in [("Fraunces", json!([400, 700])), ("Roboto", json!([])), ("Pacifico", json!([])), ("Noto Sans JP", json!([700]))] {
        println!("{}", lab.tool("font", json!({"add": family, "weights": weights})).unwrap().text);
    }
    println!("{}", lab.tool("font", json!({"search": "handwriting"})).unwrap().text);
    let kept = std::fs::read_dir(lab.videos.path().join("Schriften")).unwrap().flatten();
    assert!(kept.map(|folder| folder.path()).all(|folder| ["OFL.txt", "LICENSE.txt"].iter().any(|name| folder.join(name).is_file())));
}
