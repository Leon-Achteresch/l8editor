use super::support::*;
use crate::collab::backup::before_session;
use crate::collab::protocol::End;
use crate::l8engine::Engine;
use serde_json::json;
use std::path::Path;

fn auto_save(engine: &Engine) {
    engine
        .with(|backend| {
            let session = backend.session().unwrap();
            session.autosave_now().unwrap();
            session.autosave_wait().unwrap();
        })
        .unwrap()
        .recv()
        .unwrap();
}

fn saved(folder: &Path, mark: &str) -> usize {
    std::fs::read_dir(folder).unwrap().filter(|entry| entry.as_ref().unwrap().file_name().to_string_lossy().contains(mark)).count()
}

#[test]
fn the_state_from_before_the_session_can_be_brought_back_however_many_auto_saves_follow() {
    let folder = tempfile::tempdir().unwrap();
    let file = folder.path().join("Film.ecproj").to_string_lossy().into_owned();
    let engine = studio();
    let layers: Vec<u64> = (0..5).map(|index| layer(&engine, &format!("Ebene {index}"))).collect();
    must(&engine, "file.saveAs", json!({"path":file}));
    layer(&engine, "Ungespeichert");
    let slot =
        |engine: &Engine| engine.with(|backend| backend.session().map(|session| (session.autosave.last_slot, session.is_dirty()))).unwrap().recv().unwrap();
    let before = slot(&engine);
    let backup = before_session(&engine).unwrap();
    assert_eq!((slot(&engine), backup.project.as_deref()), (before, Some(file.as_str())));
    let host = host(&engine);
    let (anna, _a) = join(&host, "Anna");
    assert!(!host.edited_by_guests());
    must(&anna, "edit.clear", json!({"layers":layers}));
    settled(&engine, &[&anna]);
    assert!(host.edited_by_guests());
    for _ in 0..12 {
        auto_save(&engine);
    }
    host.end(End::Stopped);
    auto_save(&engine);
    let path = backup.path.to_string_lossy().into_owned();
    let restored = || {
        must(&engine, "file.open", json!({"path":path}));
        must(&engine, "l8.adoptBackup", json!({"path":path,"project":backup.project}));
        let summary = must(&engine, "project.summary", json!({}));
        assert_eq!((names(&engine).len(), &summary["dirty"]), (6, &json!(true)));
        summary["path"].clone()
    };
    assert_eq!(restored(), json!(file));
    must(&engine, "file.save", json!({}));
    assert_eq!(restored(), json!(null), "a newer project file is not replaced without asking");
}

#[test]
fn only_the_copies_of_later_sessions_displace_the_one_of_a_session() {
    let folder = tempfile::tempdir().unwrap();
    let file = folder.path().join("Film.ecproj");
    let engine = studio();
    must(&engine, "file.saveAs", json!({"path":file}));
    auto_save(&engine);
    let made: Vec<_> = (0..12).map(|_| before_session(&engine).unwrap().path).collect();
    assert_eq!(made.iter().map(|path| path.is_file()).collect::<Vec<_>>(), [vec![false; 2], vec![true; 10]].concat());
    let kept = made[2].parent().unwrap();
    assert_eq!((saved(kept, "before session"), saved(kept, "auto-save")), (10, 1));
    let listed = must(&engine, "l8.backups", json!({}));
    let items = listed["items"].as_array().unwrap();
    assert_eq!(items.iter().filter(|item| item["beforeSession"] == true).count(), 10);
    assert_eq!(items.len(), 11);
}

#[test]
fn a_session_without_a_place_for_its_copy_does_not_start() {
    let folder = tempfile::tempdir().unwrap();
    let engine = studio();
    must(&engine, "file.saveAs", json!({"path":folder.path().join("Film.ecproj")}));
    std::fs::write(folder.path().join("L8 Engine Auto-Save"), "belegt").unwrap();
    assert!(before_session(&engine).unwrap_err().contains("ließ sich nicht anlegen"));
}
