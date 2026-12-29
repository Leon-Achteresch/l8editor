use super::*;
use serde_json::json;

const PROJECT: &str = "C:\\Projekte\\Demo.ecproj";

fn text(role: Role, text: &str) -> Message {
    Message { role, content: vec![Block::Text { text: text.into() }] }
}

fn transcript(messages: Vec<Message>) -> Transcript {
    Transcript { messages, pending_results: Vec::new(), local: true }
}

#[test]
fn a_conversation_comes_back_for_its_project_only() {
    let dir = tempfile::tempdir().unwrap();
    let kept = transcript(vec![text(Role::User, "Titel rot"), text(Role::Assistant, "Erledigt.")]);
    save(dir.path(), PROJECT, kept.clone()).unwrap();
    assert_eq!(load(dir.path(), PROJECT).unwrap(), Some(kept));
    assert_eq!(load(dir.path(), "C:\\Projekte\\Anderes.ecproj").unwrap(), None);
    let names: Vec<String> = std::fs::read_dir(dir.path().join(FOLDER)).unwrap().map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned()).collect();
    assert_eq!(names.len(), 1);
    assert!(!names[0].contains("Demo"));
}

#[test]
fn images_are_never_written() {
    let dir = tempfile::tempdir().unwrap();
    let result = |image: Option<&str>| Block::ToolResult { tool_use_id: "a".into(), content: "{\"width\":768}".into(), is_error: false, image: image.map(str::to_string) };
    let messages = vec![
        Message { role: Role::User, content: vec![Block::Image { media_type: "image/png".into(), data: "GEHEIM".into() }] },
        Message { role: Role::Assistant, content: vec![Block::ToolUse { id: "a".into(), name: "render_preview".into(), input: json!({}) }] },
        Message { role: Role::User, content: vec![result(Some("GEHEIM"))] },
    ];
    save(dir.path(), PROJECT, Transcript { messages, pending_results: vec![result(Some("GEHEIM"))], local: false }).unwrap();
    assert!(!std::fs::read_to_string(file_of(dir.path(), PROJECT)).unwrap().contains("GEHEIM"));
    let loaded = load(dir.path(), PROJECT).unwrap().unwrap();
    assert_eq!(loaded.messages[0].content, [Block::Text { text: IMAGE_NOTE.into() }]);
    assert_eq!(loaded.messages[2].content, [result(None)]);
    assert_eq!(loaded.pending_results, [result(None)]);
}

#[test]
fn only_the_newest_messages_stay_and_they_start_with_a_request() {
    let dir = tempfile::tempdir().unwrap();
    let call = |id: usize| Message { role: Role::Assistant, content: vec![Block::ToolUse { id: id.to_string(), name: "get_comp".into(), input: json!({}) }] };
    let done = |id: usize| Message { role: Role::User, content: vec![Block::ToolResult { tool_use_id: id.to_string(), content: "{}".into(), is_error: false, image: None }] };
    let messages: Vec<Message> = (0..70).flat_map(|turn| [text(Role::User, &format!("Bitte {turn}")), call(turn), done(turn), text(Role::Assistant, "Fertig.")]).collect();
    let last = messages.last().cloned();
    save(dir.path(), PROJECT, transcript(messages)).unwrap();
    let kept = load(dir.path(), PROJECT).unwrap().unwrap().messages;
    assert!(kept.len() <= MAX_MESSAGES && kept.len() > MAX_MESSAGES - 4);
    assert!(starts_conversation(&kept[0]));
    assert_eq!(kept.last().cloned(), last);
}

#[test]
fn a_single_very_long_answer_keeps_its_request() {
    let dir = tempfile::tempdir().unwrap();
    let call = |id: usize| Message { role: Role::Assistant, content: vec![Block::ToolUse { id: id.to_string(), name: "get_comp".into(), input: json!({}) }] };
    let done = |id: usize| Message { role: Role::User, content: vec![Block::ToolResult { tool_use_id: id.to_string(), content: "{}".into(), is_error: false, image: None }] };
    let steps = (0..130).flat_map(|step| [call(step), done(step)]);
    let messages: Vec<Message> = [text(Role::User, "Alles ordnen")].into_iter().chain(steps).collect();
    save(dir.path(), PROJECT, transcript(messages)).unwrap();
    let kept = load(dir.path(), PROJECT).unwrap().unwrap().messages;
    assert!(kept.len() <= MAX_MESSAGES && kept.len() > MAX_MESSAGES - 4, "{}", kept.len());
    assert_eq!(kept[0], text(Role::User, "Alles ordnen"));
    assert_eq!(kept[1].role, Role::Assistant);
    assert_eq!(kept.last(), Some(&done(129)));
}

#[test]
fn damaged_or_empty_files_start_an_empty_chat() {
    let dir = tempfile::tempdir().unwrap();
    let file = file_of(dir.path(), PROJECT);
    std::fs::create_dir_all(file.parent().unwrap()).unwrap();
    for content in ["", "{", "[]", "{\"messages\": [{\"role\": \"robot\"}]}", "{\"messages\": []}"] {
        std::fs::write(&file, content).unwrap();
        assert_eq!(load(dir.path(), PROJECT), Ok(None), "{content}");
    }
    save(dir.path(), PROJECT, transcript(vec![text(Role::User, "Neu")])).unwrap();
    assert!(load(dir.path(), PROJECT).unwrap().is_some());
}

#[test]
fn deleting_twice_is_fine() {
    let dir = tempfile::tempdir().unwrap();
    save(dir.path(), PROJECT, transcript(vec![text(Role::User, "Hallo")])).unwrap();
    assert_eq!(delete(dir.path(), PROJECT), Ok(()));
    assert_eq!(load(dir.path(), PROJECT), Ok(None));
    assert_eq!(delete(dir.path(), PROJECT), Ok(()));
}
