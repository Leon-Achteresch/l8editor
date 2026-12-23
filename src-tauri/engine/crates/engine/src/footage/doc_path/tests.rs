use std::sync::{Arc, Mutex};

use l8engine_project::{Footage, ItemId, ItemKind, Proxy};
use serde_json::json;

use crate::{Event, Services, Session};

/// File access that records every path it is asked about.
#[derive(Default)]
struct Recording(Mutex<Vec<String>>);

impl Recording {
    fn note(&self, path: &str) {
        self.0.lock().unwrap().push(path.to_string());
    }
}

impl Services for Recording {
    fn read_file(&self, path: &str) -> std::io::Result<Vec<u8>> {
        self.note(path);
        std::fs::read(path)
    }
    fn write_file(&self, path: &str, data: &[u8]) -> std::io::Result<()> {
        std::fs::write(path, data)
    }
    fn exists(&self, path: &str) -> bool {
        self.note(path);
        std::path::Path::new(path).exists()
    }
    fn stamp(&self, path: &str) -> Option<(u64, u128)> {
        self.note(path);
        let meta = std::fs::metadata(path).ok()?;
        Some((meta.len(), meta.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_nanos()))
    }
}

/// Probes every file as a still. Only the Unix part of the test below imports files.
#[cfg(unix)]
struct Stills;

#[cfg(unix)]
impl crate::Importer for Stills {
    fn probe(&self, path: &str) -> Result<Footage, String> {
        if !std::path::Path::new(path).is_file() {
            return Err(format!("{path}: no such file"));
        }
        Ok(Footage { path: path.into(), kind: l8engine_project::FootageKind::Still, width: 64, height: 32, has_video: true, ..Default::default() })
    }
}

fn footage_id(s: &Session, name: &str) -> ItemId {
    s.project.items.values().find(|i| i.name == name).unwrap().id
}

fn footage<'a>(s: &'a Session, name: &str) -> &'a Footage {
    match &s.project.item(footage_id(s, name)).unwrap().kind {
        ItemKind::Footage(f) => f,
        _ => panic!("{name} is not footage"),
    }
}

/// Footage paths to other computers stored in a project are never looked at: not on open, by
/// the footage check, by the changed-on-disk scan, by Edit Original or by Reveal in Finder. A
/// relative path is taken from the project's folder, and a file the user imports in this session
/// is used as given until the project is saved and opened again.
#[test]
fn footage_on_other_computers_is_never_looked_at() {
    let root = std::env::temp_dir().join(format!("ec-doc-path-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    let dir = root.join("job");
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::create_dir_all(root.join("media")).unwrap();
    std::fs::write(dir.join("clip.png"), b"x").unwrap();
    std::fs::write(root.join("media").join("far.png"), b"x").unwrap();
    let mut stored = vec![("unc", r"\\192.0.2.1\share\x.png".to_string()), ("url", "file://192.0.2.1/s/x.png".to_string()), ("beside", "clip.png".to_string())];
    // Linux reads `//tmp/…/far.png` as the local file: a sink that skipped the check would find it.
    if cfg!(unix) {
        stored.push(("slashes", format!("/{}", root.join("media").join("far.png").display())));
    }
    let mut s = Session::default();
    for (name, path) in &stored {
        let f = Footage { path: path.clone(), width: 64, height: 48, has_video: true, ..Default::default() };
        Arc::make_mut(&mut s.project).add_item(name, crate::color::Label::None, None, ItemKind::Footage(f));
    }
    let project = dir.join("p.ecproj");
    s.execute("file.saveAs", json!({"path": project.to_string_lossy()})).unwrap();

    let rec = Arc::new(Recording::default());
    let mut o = Session { services: rec.clone(), ..Default::default() };
    o.execute("file.open", json!({"path": project.to_string_lossy()})).unwrap();
    for (name, _) in &stored {
        assert_eq!(footage(&o, name).missing, *name != "beside", "{name}");
    }
    assert_eq!(std::path::Path::new(&footage(&o, "beside").path), dir.join("clip.png"));
    let r = o.execute("footage.check", json!({"wait": true})).unwrap();
    assert_eq!(r["missing"].as_u64(), Some(stored.len() as u64 - 1), "{r}");
    o.execute("footage.reloadChanged", json!({})).unwrap();
    o.drain_events();
    for (name, _) in &stored {
        o.state.project_selection = vec![footage_id(&o, name)];
        let opened = o.execute("edit.editOriginal", json!({}));
        let revealed = o.execute("file.revealInFinder", json!({}));
        assert_eq!((opened.is_ok(), revealed.is_ok()), (*name == "beside", *name == "beside"), "{name}: {opened:?} {revealed:?}");
    }
    let urls: Vec<String> = o.drain_events().into_iter().filter_map(|e| if let Event::OpenUrl(u) = e { Some(u) } else { None }).collect();
    assert_eq!(urls.len(), 2, "{urls:?}");

    let seen = rec.0.lock().unwrap().clone();
    assert!(seen.iter().any(|p| std::path::Path::new(p) == dir.join("clip.png")), "{seen:?}");
    // Only files in the temporary folder (the project's folder, where moved footage is looked for).
    let local = root.to_string_lossy().into_owned();
    for p in &seen {
        assert!(p.starts_with(&local), "looked at {p}");
    }

    // Chosen in this session, the same file is followed as given (as a file on a NAS would be)…
    #[cfg(unix)]
    {
        let far = stored.iter().find(|(n, _)| *n == "slashes").unwrap().1.clone();
        o.importer = Some(Arc::new(Stills));
        o.execute("file.import", json!({"paths": [far.clone()]})).unwrap();
        let imported = |s: &Session| -> Vec<ItemId> {
            s.project.items.values().filter(|i| matches!(&i.kind, ItemKind::Footage(f) if f.path == far)).map(|i| i.id).collect()
        };
        let id = *imported(&o).iter().find(|id| matches!(&o.project.item(**id).unwrap().kind, ItemKind::Footage(f) if !f.missing)).unwrap();
        o.state.project_selection = vec![id];
        o.execute("edit.editOriginal", json!({})).unwrap();
        o.execute("file.revealInFinder", json!({})).unwrap();
        assert!(o.execute("footage.check", json!({"wait": true, "items": [id.0]})).unwrap()["missing"] == 0);
        // …and is a stored path again once the project is saved and opened.
        o.execute("file.save", json!({})).unwrap();
        let mut q = Session::default();
        q.execute("file.open", json!({"path": project.to_string_lossy()})).unwrap();
        let ids = imported(&q);
        assert_eq!(ids.len(), 2);
        for id in ids {
            assert!(matches!(&q.project.item(id).unwrap().kind, ItemKind::Footage(f) if f.missing));
            q.state.project_selection = vec![id];
            assert!(q.execute("edit.editOriginal", json!({})).is_err());
            assert!(q.execute("file.revealInFinder", json!({})).is_err());
        }
    }
    let _ = std::fs::remove_dir_all(&root);
}

const FAR: &str = r"\\192.0.2.1\share\x.png";

fn far_footage() -> Footage {
    Footage { path: FAR.into(), width: 64, height: 48, has_video: true, ..Default::default() }
}

fn is_far(f: &Footage) -> bool {
    f.path.contains("192.0.2.1")
}

fn work_with_everything(s: &mut Session, folder: &std::path::Path) {
    let far: Vec<(ItemId, String)> =
        s.project.items.values().filter_map(|i| if let ItemKind::Footage(f) = &i.kind { is_far(f).then(|| (i.id, f.path.clone())) } else { None }).collect();
    s.execute("footage.check", json!({"wait": true})).unwrap();
    s.execute("footage.reloadChanged", json!({})).unwrap();
    s.execute("footage.missing", json!({})).unwrap();
    s.execute("file.checkOutput", json!({"path": folder.join("out.mp4").to_string_lossy()})).unwrap();
    s.execute("file.collectFiles", json!({"folder": folder.join("collected").to_string_lossy()})).unwrap();
    for (id, path) in far {
        assert_eq!(s.execute("file.checkOutput", json!({"path": path})).unwrap()["blocked"], true);
        s.state.project_selection = vec![id];
        assert!(s.execute("edit.editOriginal", json!({})).is_err());
        assert!(s.stored_paths.read(s.services.as_ref(), &path).is_err());
    }
}

#[test]
fn templates_timelines_and_proxies_follow_footage_like_a_project_does() {
    let root = std::env::temp_dir().join(format!("ec-doc-kinds-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    std::fs::create_dir_all(root.join("collected")).unwrap();
    std::fs::write(root.join("near.png"), b"x").unwrap();
    std::fs::write(root.join("near-2.png"), b"x").unwrap();
    let at = |name: &str| root.join(name).to_string_lossy().into_owned();

    let mut s = Session::default();
    let comp = s.execute("comp.new", json!({"name": "Main", "width": 64, "height": 48, "frameRate": 25, "duration": 2})).unwrap()["comp"].as_u64().unwrap();
    let project = Arc::make_mut(&mut s.project);
    let far = project.add_item("far", crate::color::Label::None, None, ItemKind::Footage(far_footage()));
    project.add_item("near", crate::color::Label::None, None, ItemKind::Footage(Footage { path: "near.png".into(), ..far_footage() }));
    let half = project.add_item("half", crate::color::Label::None, None, ItemKind::Footage(Footage { path: "near-2.png".into(), ..far_footage() }));
    project.item_mut(half).unwrap().proxy = Some(Box::new(Proxy { footage: far_footage(), enabled: true }));
    s.execute("layer.addItem", json!({"comp": comp, "item": far.0})).unwrap();
    s.execute("file.saveAs", json!({"path": at("p.ecproj")})).unwrap();
    s.execute("file.exportTimeline", json!({"comp": comp, "path": at("cut.xml"), "prerender": "none"})).unwrap();
    let entries = [
        ("manifest.json".to_string(), json!({"format": "l8engine-template", "version": 1, "name": "T", "comp": comp}).to_string().into_bytes()),
        ("project.ecproj".to_string(), std::fs::read(at("p.ecproj")).unwrap()),
    ];
    std::fs::write(at("t.ectemplate"), l8engine_lottie::zip::store(&entries)).unwrap();

    let calls = [
        ("file.open", json!({"path": at("p.ecproj")})),
        ("file.importProject", json!({"path": at("p.ecproj")})),
        ("essential.importTemplate", json!({"path": at("t.ectemplate"), "addToComp": false})),
        ("templates.create", json!({"path": at("t.ectemplate")})),
        ("file.importTimeline", json!({"path": at("cut.xml")})),
    ];
    for (command, params) in calls {
        let rec = Arc::new(Recording::default());
        let mut o = Session { services: rec.clone(), ..Default::default() };
        o.execute(command, params).unwrap_or_else(|error| panic!("{command}: {error}"));
        let refused: Vec<&Footage> = o.project.items.values().filter_map(|i| if let ItemKind::Footage(f) = &i.kind { is_far(f).then_some(f) } else { None }).collect();
        assert!(matches!(refused[..], [f] if f.missing && o.stored_path(&f.path).is_err()), "{command}: {refused:?}");
        if command != "file.importTimeline" {
            let proxy = o.project.item(footage_id(&o, "half")).unwrap().proxy.clone().unwrap().footage;
            assert!(proxy.missing && proxy.path == FAR, "{command}");
            assert_eq!(std::path::Path::new(&footage(&o, "near").path), root.join("near.png"), "{command}");
            assert!(!footage(&o, "near").missing, "{command}");
        }
        work_with_everything(&mut o, &root);
        let local = root.to_string_lossy().into_owned();
        for path in rec.0.lock().unwrap().iter() {
            assert!(path.starts_with(&local), "{command} looked at {path}");
        }
    }
    let _ = std::fs::remove_dir_all(&root);
}

#[test]
fn a_template_keeps_the_media_it_brings() {
    let root = std::env::temp_dir().join(format!("ec-doc-own-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    std::fs::create_dir_all(&root).unwrap();
    let mut s = Session::default();
    let comp = s.execute("comp.new", json!({"width": 64, "height": 48})).unwrap()["comp"].as_u64().unwrap();
    let packed = Footage { path: "media/7/clip.png".into(), ..far_footage() };
    Arc::make_mut(&mut s.project).add_item("clip", crate::color::Label::None, None, ItemKind::Footage(packed));
    let entries = [
        ("manifest.json".to_string(), json!({"format": "l8engine-template", "version": 1, "name": "T", "comp": comp}).to_string().into_bytes()),
        ("project.ecproj".to_string(), s.project.to_file_json().unwrap().into_bytes()),
        ("media/7/clip.png".to_string(), b"x".to_vec()),
    ];
    let path = root.join("t.ectemplate");
    std::fs::write(&path, l8engine_lottie::zip::store(&entries)).unwrap();
    for (command, params) in [
        ("essential.importTemplate", json!({"path": path.to_string_lossy(), "addToComp": false})),
        ("templates.create", json!({"path": path.to_string_lossy(), "footageDir": root.join("out").to_string_lossy()})),
    ] {
        let mut o = Session::default();
        o.execute(command, params).unwrap();
        let brought = footage(&o, "clip").clone();
        assert!(!brought.missing && std::path::Path::new(&brought.path).is_file(), "{command} {}", brought.path);
        assert_eq!(o.stored_paths.read(o.services.as_ref(), &brought.path).unwrap(), b"x", "{command}");
        assert_eq!(o.execute("footage.check", json!({"wait": true})).unwrap()["missing"], 0, "{command}");
    }
    let _ = std::fs::remove_dir_all(&root);
}

#[test]
fn stored_paths_resolve_against_the_project() {
    let doc = std::env::temp_dir().join("art").join("intro.ecproj");
    let doc = doc.to_str().unwrap();
    assert_eq!(super::resolve("clip.mov", Some(doc)), Ok(std::env::temp_dir().join("art").join("clip.mov")));
    assert_eq!(super::resolve("clip.mov", None), Err(super::NotFollowed::NoProjectFolder));
    assert_eq!(super::resolve("../logo.png", None), Err(super::NotFollowed::NoProjectFolder));
    // A drive path is not a local file on Unix, with or without a project: it is not a missing project.
    #[cfg(unix)]
    for stored in [r"C:\x.mov", "C:x.mov"] {
        assert_eq!(super::resolve(stored, None), Err(super::NotFollowed::Refused(super::Refused::Invalid)), "{stored}");
    }
    assert_eq!(super::resolve(r"\\192.0.2.1\share\x.mov", Some(doc)), Err(super::NotFollowed::Refused(super::Refused::Network)));
    assert_eq!(super::resolve("jar:clip.mov", Some(doc)), Err(super::NotFollowed::Refused(super::Refused::Url)));
    // Windows reads a colon in a name as an alternate data stream; elsewhere it is a plain character.
    if cfg!(windows) {
        assert_eq!(super::resolve("shots/take:1.mov", Some(doc)), Err(super::NotFollowed::Refused(super::Refused::Invalid)));
    } else {
        assert_eq!(super::resolve("shots/take:1.mov", Some(doc)), Ok(std::env::temp_dir().join("art").join("shots").join("take:1.mov")));
    }
    // A Windows drive path names no file on other platforms.
    #[cfg(unix)]
    assert_eq!(super::resolve(r"C:\art\clip.mov", Some(doc)), Err(super::NotFollowed::Refused(super::Refused::Invalid)));
    #[cfg(windows)]
    assert!(super::resolve(r"\\server\share\x.mov", Some(r"\\SERVER\share\job\intro.ecproj")).is_ok());
}
