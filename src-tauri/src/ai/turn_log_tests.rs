use super::*;
use serde_json::json;
use std::sync::Mutex;

fn call(id: &str) -> Block {
    Block::ToolUse { id: id.into(), name: "get_comp".into(), input: json!({}) }
}

fn done(id: &str) -> Block {
    Block::ToolResult { tool_use_id: id.into(), content: "{}".into(), is_error: false, image: None }
}

fn text(text: &str) -> Block {
    Block::Text { text: text.into() }
}

fn message(role: Role, content: Vec<Block>) -> Message {
    Message { role, content }
}

#[test]
fn text_streams_first_and_becomes_a_message_before_the_next_tool() {
    let events = Mutex::new(Vec::new());
    let emit = |event| events.lock().unwrap().push(event);
    let mut log = TurnLog::new(&emit);
    log.delta("Ich ");
    log.delta("");
    log.delta("lese.");
    log.tool_use(call("a"));
    log.result(done("a"));
    log.text("Fertig.");

    let expected = [
        message(Role::Assistant, vec![text("Ich lese.")]),
        message(Role::Assistant, vec![call("a")]),
        message(Role::User, vec![done("a")]),
        message(Role::Assistant, vec![text("Fertig.")]),
    ];
    assert_eq!(log.messages, expected);
    assert_eq!(
        *events.lock().unwrap(),
        [
            TurnEvent::Text { text: "Ich ".into() },
            TurnEvent::Text { text: "lese.".into() },
            TurnEvent::Message { message: expected[0].clone() },
            TurnEvent::Message { message: expected[1].clone() },
            TurnEvent::Result { result: done("a") },
            TurnEvent::Text { text: "Fertig.".into() },
            TurnEvent::Message { message: expected[3].clone() },
        ]
    );
}

#[test]
fn a_complete_text_after_its_own_deltas_is_not_repeated() {
    let mut log = TurnLog::new(&|_| {});
    log.delta("Hal");
    log.delta("lo");
    log.text("Hallo");
    assert_eq!(log.messages, [message(Role::Assistant, vec![text("Hallo")])]);
}

#[test]
fn an_interruption_keeps_partial_text_and_answers_only_open_calls() {
    let mut log = TurnLog::new(&|_| {});
    log.assistant(vec![call("a"), call("b")]);
    log.result(done("a"));
    log.interrupt("Abgebrochen.");
    let stopped = Block::ToolResult { tool_use_id: "b".into(), content: "Abgebrochen.".into(), is_error: true, image: None };
    assert_eq!(log.messages[1], message(Role::User, vec![done("a"), stopped]));

    let mut partial = TurnLog::new(&|_| {});
    partial.delta("Ich fange");
    partial.interrupt("Abgebrochen.");
    assert_eq!(partial.messages, [message(Role::Assistant, vec![text("Ich fange")])]);

    let mut silent = TurnLog::new(&|_| {});
    silent.interrupt("Abgebrochen.");
    assert!(silent.messages.is_empty());
}

#[test]
fn events_use_the_names_the_chat_reads() {
    let event = serde_json::to_value(TurnEvent::Message { message: message(Role::Assistant, vec![text("Hi")]) }).unwrap();
    assert_eq!(event, json!({"type": "message", "message": {"role": "assistant", "content": [{"type": "text", "text": "Hi"}]}}));
    let event = serde_json::to_value(TurnEvent::Result { result: done("a") }).unwrap();
    assert_eq!(event, json!({"type": "result", "result": {"type": "tool_result", "tool_use_id": "a", "content": "{}"}}));
}
