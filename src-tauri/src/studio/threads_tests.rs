use super::*;
use crate::ai::history::SHORTENED_NOTE;
use crate::ai::provider::{Block, Role};
use crate::studio::projects;
use serde_json::json;

fn text(role: Role, text: &str) -> Message {
    Message { role, content: vec![Block::Text { text: text.into() }] }
}

fn thread(id: &str, project: Option<&str>, updated_at: u64) -> Thread {
    Thread { meta: ThreadMeta { id: id.into(), project: project.map(str::to_string), title: format!("Chat {id}"), created_at: 1, updated_at, ..ThreadMeta::default() }, ..Thread::default() }
}

#[test]
fn a_thread_comes_back_with_its_queue_and_without_pictures() {
    let root = tempfile::tempdir().unwrap();
    let mut saved = thread("a-1", Some("C:/Videos/Café.ecproj"), 7);
    let result = |image: Option<&str>| Block::ToolResult { tool_use_id: "t".into(), content: "ok".into(), is_error: false, image: image.map(str::to_string) };
    saved.transcript.messages = vec![Message { role: Role::User, content: vec![Block::Image { media_type: "image/png".into(), data: "GEHEIM".into() }, result(Some("GEHEIM"))] }];
    saved.transcript.pending_results = vec![result(Some("GEHEIM"))];
    saved.queue = vec![json!({"id": "q", "text": "Danach", "images": [{"type": "image"}], "plan": true})];
    save(root.path(), saved.clone()).unwrap();
    let loaded = load(root.path(), "a-1").unwrap();
    assert_eq!(loaded.meta, saved.meta);
    assert_eq!(loaded.queue, saved.queue);
    assert_eq!(loaded.transcript.pending_results, [result(None)]);
    let file = folder(root.path(), "a-1").unwrap().join(CHAT_FILE);
    assert!(!std::fs::read_to_string(file).unwrap().contains("GEHEIM"));
}

#[test]
fn every_field_the_interface_knows_survives() {
    let root = tempfile::tempdir().unwrap();
    let context = json!({"media": [{"item": 3, "name": "Clip.mp4", "kind": "video", "seconds": 4.5, "width": 1920, "height": 1080, "audio": true}], "notes": [{"id": "n", "comp": 1, "from": 1.25, "to": null, "x": 10.5, "y": null, "text": "Größer"}], "styles": [], "layers": []});
    let given = json!({
        "id": "voll", "project": "C:/Videos/Film.ecproj", "title": "Titel", "createdAt": 1_767_000_000_000_u64, "updatedAt": 1_767_000_000_001_u64, "archived": true, "unread": true, "pinned": true, "order": 2.5, "parent": {"thread": "haupt", "call": "ruf"},
        "transcript": {"messages": [{"role": "user", "content": [{"type": "text", "text": "Hallo"}]}], "pendingResults": [{"type": "tool_result", "tool_use_id": "t", "content": "ok"}], "local": true},
        "queue": [{"id": "q", "state": "planned", "text": "Weiter", "context": context, "images": [{"type": "image", "media_type": "image/png", "data": "AAAA"}], "files": ["D:/a.mp4"], "plan": false}],
        "versions": [],
        "answers": [{"end": 2, "startedAt": 1, "workedUntil": null, "finishedAt": 9}]
    });
    save(root.path(), serde_json::from_value(given.clone()).unwrap()).unwrap();
    assert_eq!(serde_json::to_value(load(root.path(), "voll").unwrap()).unwrap(), given);
}

#[test]
fn long_answers_keep_every_message_and_old_results_get_short() {
    let root = tempfile::tempdir().unwrap();
    let mut saved = thread("a", None, 1);
    let result = |id: usize| Message { role: Role::User, content: vec![Block::ToolResult { tool_use_id: id.to_string(), content: "x".repeat(9_000), is_error: false, image: None }] };
    let answer = (0..250).flat_map(|id| [Message { role: Role::Assistant, content: vec![Block::ToolUse { id: id.to_string(), name: "look".into(), input: json!({}) }] }, result(id)]);
    saved.transcript.messages = [text(Role::User, "Eins")].into_iter().chain(answer).chain([text(Role::User, "Zwei"), text(Role::User, "Drei")]).collect();
    let count = saved.transcript.messages.len();
    save(root.path(), saved).unwrap();
    let loaded = load(root.path(), "a").unwrap();
    assert_eq!(loaded.transcript.messages.len(), count);
    assert!(matches!(&loaded.transcript.messages[2].content[0], Block::ToolResult { content, .. } if content.ends_with(SHORTENED_NOTE)));
}

#[test]
fn a_patch_changes_only_what_it_names() {
    let root = tempfile::tempdir().unwrap();
    save(root.path(), thread("a", Some("C:/a.ecproj"), 5)).unwrap();
    let patch = |value| serde_json::from_value::<ThreadPatch>(value).unwrap();
    let renamed = update(root.path(), "a", patch(json!({"title": "Neu", "unread": true}))).unwrap();
    assert_eq!((renamed.title.as_str(), renamed.unread, renamed.archived, renamed.updated_at), ("Neu", true, false, 5));
    assert_eq!(renamed.project.as_deref(), Some("C:/a.ecproj"));
    assert_eq!(update(root.path(), "a", patch(json!({"project": null}))).unwrap().project, None);
    assert_eq!(load(root.path(), "a").unwrap().meta.title, "Neu");
    assert_eq!(update(root.path(), "weg", patch(json!({}))), Err(GONE.into()));
}

#[test]
fn a_damaged_thread_hides_no_other_and_is_kept_aside() {
    let root = tempfile::tempdir().unwrap();
    for id in ["gut", "ohne-meta", "ohne-chat", "kaputt"] {
        save(root.path(), thread(id, None, 1)).unwrap();
    }
    let file = |id: &str, name: &str| folder(root.path(), id).unwrap().join(name);
    std::fs::write(file("ohne-meta", META_FILE), "{halb").unwrap();
    std::fs::write(file("ohne-chat", CHAT_FILE), [0xff, 0x00]).unwrap();
    std::fs::write(file("kaputt", META_FILE), "").unwrap();
    std::fs::write(file("kaputt", CHAT_FILE), "[]").unwrap();
    let mut known: Vec<String> = all(root.path()).into_iter().map(|meta| meta.id).collect();
    known.sort();
    assert_eq!(known, ["gut", "ohne-chat", "ohne-meta"]);
    assert_eq!(load(root.path(), "ohne-meta").unwrap().meta.title, "Chat ohne-meta");
    assert!(load(root.path(), "ohne-chat").unwrap().transcript.messages.is_empty());
    assert_eq!(std::fs::read(file("ohne-chat", "chat.damaged")).unwrap(), [0xff, 0x00]);
    assert_eq!(load(root.path(), "kaputt").unwrap_err(), GONE);
}

#[test]
fn ids_never_leave_the_folder() {
    let root = tempfile::tempdir().unwrap();
    for id in ["", "..", "a/b", "a\\b", "C:", "nul", "ä", &"x".repeat(65)] {
        assert!(save(root.path(), thread(id, None, 1)).is_err(), "{id}");
        assert!(delete(root.path(), id).is_err(), "{id}");
    }
    assert!(all(root.path()).is_empty());
}

#[test]
fn deleting_a_chat_leaves_the_project_alone() {
    let root = tempfile::tempdir().unwrap();
    let project = root.path().join("Video.ecproj");
    std::fs::write(&project, "{}").unwrap();
    save(root.path(), thread("a", project.to_str(), 1)).unwrap();
    delete(root.path(), "a").unwrap();
    delete(root.path(), "a").unwrap();
    assert!(project.is_file() && all(root.path()).is_empty());
}

#[test]
fn deleting_a_chat_takes_its_subagents_along() {
    let root = tempfile::tempdir().unwrap();
    let child = |id: &str, parent: &str| {
        let chat = thread(id, None, 1);
        Thread { meta: ThreadMeta { parent: Some(crate::studio::types::Parent { thread: parent.into(), call: "a".into() }), ..chat.meta }, ..chat }
    };
    for chat in [thread("a", None, 1), thread("b", None, 1), child("a1", "a"), child("a2", "a"), child("b1", "b")] {
        save(root.path(), chat).unwrap();
    }
    delete(root.path(), "a").unwrap();
    let mut left: Vec<String> = all(root.path()).into_iter().map(|thread| thread.id).collect();
    left.sort();
    assert_eq!(left, ["b", "b1"]);
}

#[test]
fn pinning_and_order_are_kept_and_old_files_stay_readable() {
    let root = tempfile::tempdir().unwrap();
    save(root.path(), thread("a", None, 5)).unwrap();
    let old = json!({"id": "a", "project": null, "title": "Alt", "createdAt": 1, "updatedAt": 5, "archived": false, "unread": true});
    std::fs::write(folder(root.path(), "a").unwrap().join("meta.json"), old.to_string()).unwrap();
    let known = meta(root.path(), "a").unwrap();
    assert_eq!((known.title.as_str(), known.unread, known.pinned, known.order, known.parent), ("Alt", true, false, None, None));
    let patch = |value: Value| serde_json::from_value::<ThreadPatch>(value).unwrap();
    let pinned = update(root.path(), "a", patch(json!({"pinned": true, "order": 1.5}))).unwrap();
    assert_eq!((pinned.pinned, pinned.order, pinned.updated_at), (true, Some(1.5), 5));
    assert_eq!(update(root.path(), "a", patch(json!({"title": "Neu"}))).unwrap().order, Some(1.5));
    assert_eq!(update(root.path(), "a", patch(json!({"order": null}))).unwrap().order, None);
}

#[test]
fn projects_group_their_chats_newest_first() {
    let root = tempfile::tempdir().unwrap();
    let there = root.path().join("Café Ü.ecproj");
    std::fs::write(&there, "{}").unwrap();
    let there = there.to_string_lossy().into_owned();
    let other = if cfg!(windows) { there.to_uppercase() } else { there.clone() };
    save(root.path(), thread("alt", Some(&there), 10)).unwrap();
    save(root.path(), thread("neu", Some(&other), 30)).unwrap();
    save(root.path(), thread("weg", Some("/nirgends/Weg.ecproj"), 20)).unwrap();
    save(root.path(), thread("lose", None, 40)).unwrap();
    let projects = projects::list(root.path());
    let shape: Vec<(Option<&str>, bool, u64, usize)> = projects.iter().map(|project| (project.path.as_deref(), project.exists, project.updated_at, project.threads.len())).collect();
    assert_eq!(shape, [(None, false, 40, 1), (Some(other.as_str()), true, 30, 2), (Some("/nirgends/Weg.ecproj"), false, 20, 1)]);
    assert_eq!(projects[2].name, "Weg");
    assert_eq!(projects[1].threads[0].id, "neu");
    let json = serde_json::to_value(&projects[1]).unwrap();
    assert!(json["updatedAt"].is_u64() && json["threads"][0]["createdAt"].is_u64());
}

#[test]
fn a_new_project_never_takes_an_existing_folder() {
    let videos = tempfile::tempdir().unwrap();
    let places = [videos.path().join("fehlt/\0"), videos.path().to_path_buf()];
    let first = projects::create(&places, "Café: Morgenrot").unwrap();
    let second = projects::create(&places, "Café: Morgenrot").unwrap();
    assert!(first.ends_with("L8 Studio/Café Morgenrot/Café Morgenrot.ecproj"), "{first:?}");
    assert!(second.ends_with("L8 Studio/Café Morgenrot 2/Café Morgenrot.ecproj"), "{second:?}");
    assert!(first.parent().unwrap().is_dir() && !first.exists());
    assert!(projects::create(&[], "x").is_err());
}

#[cfg(windows)]
#[test]
fn a_locked_chat_is_an_error_and_never_an_empty_chat() {
    use std::os::windows::fs::OpenOptionsExt;
    let root = tempfile::tempdir().unwrap();
    let mut saved = thread("a", None, 7);
    saved.transcript.messages = vec![text(Role::User, "Wichtig")];
    save(root.path(), saved).unwrap();
    let folder = folder(root.path(), "a").unwrap();
    let lock = |name: &str| std::fs::OpenOptions::new().read(true).share_mode(0).open(folder.join(name)).unwrap();
    let held = lock(CHAT_FILE);
    let freed = std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(120));
        drop(held);
    });
    assert_eq!(load(root.path(), "a").unwrap().transcript.messages.len(), 1, "a short lock is waited for");
    freed.join().unwrap();
    for name in [CHAT_FILE, META_FILE] {
        let held = lock(name);
        assert!(load(root.path(), "a").unwrap_err().contains("benutzt die Datei"), "{name}");
        drop(held);
    }
    let held = lock(META_FILE);
    assert_ne!(meta(root.path(), "a").unwrap_err(), GONE);
    drop(held);
    assert_eq!(load(root.path(), "a").unwrap().transcript.messages.len(), 1);
    assert!(!folder.join("chat.damaged").exists());
}
