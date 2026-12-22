use super::*;
use crate::ai::chat_tools::DRAFT_ISSUE_TOOL;
use serde_json::json;

fn text(text: &str) -> Block {
    Block::Text { text: text.into() }
}

fn call(id: &str, name: &str) -> Block {
    Block::ToolUse { id: id.into(), name: name.into(), input: json!({"id": "comp.new"}) }
}

fn result(id: &str, content: &str, is_error: bool) -> Block {
    Block::ToolResult { tool_use_id: id.into(), content: content.into(), is_error, image: None }
}

fn user(content: Vec<Block>) -> Message {
    Message { role: Role::User, content }
}

fn assistant(content: Vec<Block>) -> Message {
    Message { role: Role::Assistant, content }
}

#[test]
fn a_first_message_is_sent_as_it_was_typed() {
    assert_eq!(prompt(&[user(vec![text("Mach den Titel rot.")])]), "Mach den Titel rot.");
}

#[test]
fn earlier_messages_come_first_and_the_new_one_last() {
    let history = [
        user(vec![text("Leg eine Komposition an.")]),
        assistant(vec![call("a", "command_run")]),
        user(vec![result("a", "{\"comp\":1}", false)]),
        assistant(vec![text("Angelegt.")]),
        user(vec![text("Jetzt ein Titel.")]),
    ];
    let sent = prompt(&history);
    assert!(sent.starts_with(HISTORY_HEADING));
    assert!(sent.contains("Nutzer: Leg eine Komposition an."));
    assert!(sent.contains("Du: [command_run {\"id\":\"comp.new\"}]"));
    assert!(sent.contains("[Ergebnis von command_run: {\"comp\":1}]"));
    assert!(sent.ends_with("Jetzt:\n\nJetzt ein Titel."));
    assert!(!sent.contains(CONTINUE));
}

#[test]
fn a_retry_after_an_interruption_asks_to_continue() {
    let history = [
        user(vec![text("Mach zwei Titel.")]),
        assistant(vec![call("a", "command_run")]),
        user(vec![result("a", "Vom Nutzer abgebrochen.", true)]),
    ];
    let sent = prompt(&history);
    assert!(sent.contains("[Fehler von command_run: Vom Nutzer abgebrochen.]"));
    assert!(sent.ends_with(CONTINUE));
}

#[test]
fn a_card_result_needs_no_further_request() {
    let history = [
        user(vec![text("Zoom spinnt.")]),
        assistant(vec![call("d", DRAFT_ISSUE_TOOL)]),
        user(vec![result("d", "Vom Nutzer verworfen, nicht angelegt.", false)]),
    ];
    assert!(prompt(&history).ends_with("[Ergebnis von draft_issue: Vom Nutzer verworfen, nicht angelegt.]"));
}

#[test]
fn long_histories_keep_the_newest_messages_and_the_full_request() {
    let long = "ä".repeat(MAX_TEXT_CHARS + 50);
    let mut history: Vec<Message> = (0..40).flat_map(|turn| [user(vec![text(&format!("Frage {turn} {long}"))]), assistant(vec![text("Ja.")])]).collect();
    let request = "ö".repeat(MAX_HISTORY_CHARS);
    history.push(user(vec![text(&request)]));
    let sent = prompt(&history);
    assert!(sent.ends_with(&request));
    assert!(sent.contains("Frage 39") && !sent.contains("Frage 0 "));
    assert!(sent.len() < 2 * MAX_HISTORY_CHARS + request.len());
}

#[test]
fn only_the_newest_images_are_sent() {
    let image = |number: usize| Block::Image { media_type: "image/png".into(), data: number.to_string() };
    let history: Vec<Message> = (0..MAX_IMAGES + 3).map(|number| user(vec![image(number)])).collect();
    let sent = images(&history);
    assert_eq!(sent.len(), MAX_IMAGES);
    assert_eq!(sent.first(), Some(&("image/png", "3")));
}
