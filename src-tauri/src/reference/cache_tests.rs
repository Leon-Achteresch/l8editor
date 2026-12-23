use super::super::command::ReferenceSheet;
use super::super::measures::Measures;
use super::*;

fn entry(name: &str) -> Entry {
    let sheet = ReferenceSheet { media_type: "image/png".into(), data: String::new(), width: 1, height: 1, times: vec![0.5], caption: String::new() };
    let reference = Reference { name: name.into(), width: 1, height: 1, duration: 1.0, start: 0.0, end: 1.0, still: false, profile: "Profil".into(), detailed_sheet: sheet.clone(), sheet };
    let measures =
        Measures { size: (1, 1), seconds: 1.0, still: false, per_second: 0.0, typical: 0.0, moving: 0.0, shot: None, easings: vec![], brightness: 0.0, saturation: 0.0, ground: 0.0 };
    Entry { reference, measures, complete: true }
}

#[test]
fn the_key_follows_file_content_and_range() {
    let dir = tempfile::tempdir().unwrap();
    let video = dir.path().join("a.mp4");
    std::fs::write(&video, b"eins").unwrap();
    let range = Some(Range { start: 1.0, end: 2.0 });
    let first = file_of(dir.path(), &video, None).unwrap();
    assert_eq!(file_of(dir.path(), &video, None).unwrap(), first);
    assert_ne!(file_of(dir.path(), &video, range).unwrap(), first);
    std::fs::write(&video, b"anders").unwrap();
    assert_ne!(file_of(dir.path(), &video, None).unwrap(), first);
    assert_eq!(file_of(dir.path(), &dir.path().join("fehlt.mp4"), None), None);
}

#[test]
fn entries_come_back_and_damaged_ones_are_ignored() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join(FOLDER).join("a.json");
    assert_eq!(load(&file), None);
    save(&file, &entry("a")).unwrap();
    assert_eq!(load(&file), Some(entry("a")));
    std::fs::write(&file, b"{\"name\":").unwrap();
    assert_eq!(load(&file), None);
}

#[test]
fn the_oldest_entries_leave_first() {
    let dir = tempfile::tempdir().unwrap();
    let folder = dir.path().join(FOLDER);
    std::fs::create_dir_all(&folder).unwrap();
    for index in 0..MAX_ENTRIES + 2 {
        let path = folder.join(format!("{index:03}.json"));
        std::fs::write(&path, b"{}").unwrap();
        let time = UNIX_EPOCH + std::time::Duration::from_secs(1_000 + index as u64);
        std::fs::File::options().write(true).open(&path).unwrap().set_modified(time).unwrap();
    }
    save(&folder.join("neu.json"), &entry("neu")).unwrap();
    assert!(folder.join("neu.json").exists() && !folder.join("000.json").exists() && !folder.join("002.json").exists());
    assert_eq!(std::fs::read_dir(&folder).unwrap().count(), MAX_ENTRIES);
}

#[test]
fn an_entry_is_found_by_the_start_of_its_key() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join(FOLDER).join("0123456789abcdef.json");
    assert_eq!(find(dir.path(), "0123456789ab"), None);
    save(&file, &entry("a")).unwrap();
    assert_eq!(id_of(&file), Some("0123456789ab"));
    assert_eq!(find(dir.path(), "0123456789ab"), Some(entry("a")));
    for unknown in ["", "0123", "0123456789abcdef", "ffffffffffff"] {
        assert_eq!(find(dir.path(), unknown), None, "{unknown}");
    }
}
