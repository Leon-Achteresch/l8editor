use super::accept::Package;
use super::names::MEDIA_FOLDER;
use super::test_support::{Forged, accept_from, exec, first_footage, footage_project, listing, message};
use super::{DAMAGED, TOO_NEW};
use l8engine_engine::project::{Project, SCHEMA_VERSION};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use tempfile::TempDir;

const PICTURE: &str = "Medien/1/Bild.png";

struct Desk {
    root: TempDir,
}

impl Desk {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        std::fs::create_dir(root.path().join("Ziel")).unwrap();
        Self { root }
    }

    fn target(&self) -> PathBuf {
        self.root.path().join("Ziel")
    }

    fn refuses(&self, forged: &Forged, reason: &str, case: &str) {
        let package = self.root.path().join("paket.l8pack");
        forged.save(&package);
        assert_eq!(message(accept_from(&package, &self.target())), reason, "{case}");
        assert!(listing(&self.target()).is_empty(), "{case}: nothing stays behind");
        assert_eq!(listing(self.root.path()), ["Ziel", "paket.l8pack"], "{case}: nothing outside the target");
    }

    fn accepts(&self, forged: &Forged) -> (PathBuf, Project) {
        let package = self.root.path().join("paket.l8pack");
        forged.save(&package);
        let document = accept_from(&package, &self.target()).unwrap_or_else(|_| panic!("must be accepted"));
        let project = Project::from_json(&std::fs::read_to_string(&document).unwrap()).unwrap();
        (document, project)
    }
}

fn valid() -> Forged {
    Forged::new(&footage_project(PICTURE), &[(PICTURE, b"pixels")])
}

#[test]
fn hostile_file_names_never_leave_the_target_folder() {
    for name in [
        "../evil.png",
        "Medien/../../evil.png",
        "Medien/1/../../../evil.png",
        "Medien\\1\\..\\..\\..\\evil.png",
        "Medien/1/..\\..\\..\\evil.png",
        "/evil.png",
        "C:\\evil.png",
        "C:/evil.png",
        "Medien/C:/evil.png",
        "\\\\server\\share\\evil.png",
        "//server/share/evil.png",
        "Medien/1/NUL.png",
        "Medien/1/com1.png",
        "Medien/CON/evil.png",
        "Medien/1/evil.png:hidden.png",
        "Medien/1/evil.png.",
        "Medien/1/evil.png ",
        "Medien/1/evil.exe",
        "Medien/1/evil.bat",
        "Medien/1/evil.lnk",
        "Medien/1/desktop.ini",
        "Medien/1/evil.jsx",
        "Schriften/1/evil.dll",
        "Medien/1/\u{0}.png",
        "evil.png",
        "Film.ecproj",
        "",
    ] {
        Desk::new().refuses(&Forged::new(&footage_project(name), &[(name, b"evil")]), DAMAGED, name);
    }
}

#[test]
fn names_that_meet_on_one_disk_are_refused() {
    let files: [(&str, &[u8]); 2] = [("Medien/1/a.png", b"1"), ("medien/1/A.png", b"2")];
    Desk::new().refuses(&Forged::new(&Project::default(), &files), DAMAGED, "other folder case");
    let files: [(&str, &[u8]); 2] = [("Medien/1/a.png", b"1"), ("Medien/1/A.PNG", b"2")];
    Desk::new().refuses(&Forged::new(&Project::default(), &files), DAMAGED, "other name case");
    let files: [(&str, &[u8]); 2] = [("Medien/1/a.png", b"1"), ("Medien/1/a.png/b.png", b"2")];
    let desk = Desk::new();
    let package = desk.root.path().join("paket.l8pack");
    Forged::new(&Project::default(), &files).save(&package);
    message(accept_from(&package, &desk.target()));
    assert!(listing(&desk.target()).is_empty(), "a file used as a folder");
}

#[test]
fn contents_must_match_the_list_and_its_checksums() {
    let cases: [(&str, fn(&mut Value)); 8] = [
        ("wrong checksum", |manifest| manifest["files"][0]["sha256"] = json!("00")),
        ("wrong project checksum", |manifest| manifest["files"][1]["sha256"] = json!("00")),
        ("wrong size", |manifest| manifest["files"][0]["size"] = json!(1u64 << 50)),
        ("unlisted file", |manifest| {
            manifest["files"].as_array_mut().unwrap().remove(0);
        }),
        ("listed but absent file", |manifest| {
            manifest["files"].as_array_mut().unwrap().push(json!({"path": "Medien/2/fehlt.png", "size": 1, "sha256": ""}));
        }),
        ("listed twice", |manifest| {
            let first = manifest["files"][0].clone();
            manifest["files"].as_array_mut().unwrap().push(first);
        }),
        ("other format", |manifest| manifest["format"] = json!("zip")),
        ("no list", |manifest| *manifest = json!([])),
    ];
    for (case, change) in cases {
        Desk::new().refuses(&Forged { change, ..valid() }, DAMAGED, case);
    }
}

#[test]
fn newer_packages_and_projects_ask_for_an_update() {
    let cases: [(&str, fn(&mut Value)); 2] = [
        ("format", |manifest| *manifest = json!({"format": "l8editor-handover", "version": 2, "anything": "else"})),
        ("project", |manifest| manifest["schema"] = json!(SCHEMA_VERSION + 1)),
    ];
    for (case, change) in cases {
        Desk::new().refuses(&Forged { change, ..valid() }, TOO_NEW, case);
    }
    let mut project = footage_project(PICTURE);
    project.schema = SCHEMA_VERSION + 1;
    let desk = Desk::new();
    let package = desk.root.path().join("paket.l8pack");
    Forged::new(&project, &[(PICTURE, b"pixels")]).save(&package);
    assert!(message(accept_from(&package, &desk.target())).contains("newer"));
    assert!(listing(&desk.target()).is_empty());
}

#[test]
fn damaged_or_foreign_files_are_refused_with_one_clear_message() {
    let desk = Desk::new();
    let package = desk.root.path().join("paket.l8pack");
    valid().save(&package);
    let data = std::fs::read(&package).unwrap();
    for broken in [vec![], b"PK\x05\x06".to_vec(), vec![0; 4096], data[..data.len() / 2].to_vec(), [data.clone(), vec![0; 10]].concat()] {
        std::fs::write(&package, broken).unwrap();
        assert_eq!(message(accept_from(&package, &desk.target())), DAMAGED);
    }
    let picture = data.windows(6).position(|window| window == b"pixels").unwrap();
    let mut changed = data;
    changed[picture] ^= 1;
    std::fs::write(&package, changed).unwrap();
    assert!(Package::open(&package).is_ok(), "the list alone is fine");
    assert_eq!(message(accept_from(&package, &desk.target())), DAMAGED);
    assert!(listing(&desk.target()).is_empty());
}

#[test]
fn paths_to_other_files_on_this_computer_are_cut_from_the_project() {
    let secret = tempfile::tempdir().unwrap();
    let secret_file = secret.path().join("geheim.png");
    std::fs::write(&secret_file, b"secret").unwrap();
    for path in [secret_file.to_str().unwrap(), "\\\\server\\share\\geheim.png", "//server/share/geheim.png", "../../geheim.png", "file:///C:/geheim.png"] {
        let desk = Desk::new();
        let mut project = footage_project(path);
        let id = *project.items.keys().next().unwrap();
        let mut footage = first_footage(&project).clone();
        footage.sequence = vec![path.into()];
        project.item_mut(id).unwrap().proxy = Some(Box::new(l8engine_engine::project::Proxy { footage, enabled: true }));
        let (_, opened) = desk.accepts(&Forged::new(&project, &[]));
        let footage = first_footage(&opened);
        assert_eq!((footage.path.as_str(), footage.missing), ("geheim.png", true), "{path}");
        let proxy = &opened.item(id).unwrap().proxy.as_ref().unwrap().footage;
        assert_eq!((proxy.path.as_str(), proxy.sequence.as_slice()), ("geheim.png", ["geheim.png".to_string()].as_slice()), "{path}");
    }
}

#[test]
fn effects_and_outputs_cannot_reach_other_files() {
    let mut backend = super::test_support::backend();
    exec(&mut backend, "comp.new", json!({"width": 16, "height": 16}));
    exec(&mut backend, "layer.newSolid", json!({"color": "#ff0000"}));
    exec(&mut backend, "effect.apply", json!({"effect": "ec.utility.applylut"}));
    exec(&mut backend, "effect.apply", json!({"effect": "ec.color.lumetri"}));
    exec(&mut backend, "renderQueue.add", json!({}));
    let mut project = (*backend.session().unwrap().project).clone();
    let mut shares = ["\\\\server\\share\\look.cube", " //server/LUT_3D/look.cube", "\n\\\\\u{A0}server\\share\\a\nb\\look.cube"].into_iter();
    super::references::each_property(&mut project, &mut |property| {
        if ["lut", "inputLutFile", "lookFile"].contains(&property.match_id.rsplit('/').next().unwrap()) {
            property.value = l8engine_engine::keyframe::Value::Str(shares.next().unwrap().into());
        }
    });
    project.render_queue[0].output.output = "..\\..\\Start\\[compName]".into();
    project.render_queue[0].output.destination_root = Some("C:\\Windows".into());
    project.render_queue[0].status = l8engine_engine::project::render_queue::RenderStatus::Failed("C:\\Windows\\a.mp4".into());
    project.render_queue[0].last_output = Some("C:\\Windows\\a.mp4".into());
    project.render_prefs.overflow_folders = vec!["C:\\Windows".into()];
    assert!(project.to_json().contains("server"));
    let (_, opened) = Desk::new().accepts(&Forged::new(&project, &[]));
    let text = opened.to_json();
    assert_eq!(text.matches("look.cube").count(), 3);
    assert!(!text.contains("server") && !text.contains("Windows") && !text.contains(".."), "{text}");
    assert_eq!(opened.render_queue[0].output.output, "[compName]");
}

#[test]
fn free_texts_cannot_smuggle_network_files_but_stay_readable() {
    let mut backend = super::test_support::backend();
    exec(&mut backend, "comp.new", json!({"width": 16, "height": 16}));
    exec(&mut backend, "layer.newSolid", json!({"color": "#ff0000"}));
    exec(&mut backend, "effect.apply", json!({"effect": "ec.obsolete.basictext"}));
    for (text, expected) in [
        ("\\\\server\\share\\look.cube", "look.cube"),
        ("//server/share/look.cube", "look.cube"),
        ("\\\\?\\UNC\\server\\share\\look.cube", "look.cube"),
        ("\\??\\UNC\\server\\share\\look.cube", "look.cube"),
        ("//\u{A0}server/share/look.cube", "look.cube"),
        ("// Kapitel 1", "// Kapitel 1"),
        ("C:\\> dir", "C:\\> dir"),
        ("/usr/bin", "/usr/bin"),
    ] {
        exec(&mut backend, "prop.set", json!({"path": "effects/#1/text", "value": text}));
        let (_, mut opened) = Desk::new().accepts(&Forged::new(&backend.session().unwrap().project, &[]));
        let mut found = vec![];
        super::references::each_property(&mut opened, &mut |property| {
            if let (true, l8engine_engine::keyframe::Value::Str(text)) = (property.match_id == "text", &property.value) {
                found.push(text.clone());
            }
        });
        assert_eq!(found, [expected], "{text}");
    }
}

#[test]
fn hostile_project_names_become_plain_folder_names() {
    let cases: [(fn(&mut Value), &str); 4] = [
        (|manifest| manifest["name"] = json!("..\\..\\Start"), ".._._Start"),
        (|manifest| manifest["name"] = json!("C:/Windows"), "C__Windows"),
        (|manifest| manifest["name"] = json!("NUL"), "_NUL"),
        (|manifest| manifest["name"] = json!(".."), "Datei"),
    ];
    for (change, expected) in cases {
        let desk = Desk::new();
        let (document, _) = desk.accepts(&Forged { change, ..valid() });
        assert_eq!(listing(&desk.target()), [expected]);
        assert_eq!(document, desk.target().join(expected).join(format!("{expected}.ecproj")));
        let mut names = [format!("{expected}.ecproj"), MEDIA_FOLDER.into(), "handover.json".into()];
        names.sort();
        assert_eq!(listing(&desk.target().join(expected)), names);
    }
}

#[test]
fn a_missing_target_folder_or_package_is_explained() {
    let desk = Desk::new();
    let package = desk.root.path().join("paket.l8pack");
    assert!(message(accept_from(&package, &desk.target())).contains("nicht gelesen"));
    valid().save(&package);
    assert!(message(accept_from(&package, Path::new(&desk.root.path().join("fehlt")))).contains("Zielordner"));
}
