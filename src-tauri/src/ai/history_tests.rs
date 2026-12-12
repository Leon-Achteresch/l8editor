use super::*;
use serde_json::json;

fn prompt(text: &str) -> Message {
    Message { role: Role::User, content: vec![Block::Text { text: text.into() }] }
}

fn call(id: &str) -> Message {
    Message { role: Role::Assistant, content: vec![Block::ToolUse { id: id.into(), name: "get_project".into(), input: json!({}) }] }
}

fn result(id: &str, content: String) -> Message {
    Message { role: Role::User, content: vec![Block::ToolResult { tool_use_id: id.into(), content, is_error: false, image: None }] }
}

fn content_of(message: &Message) -> &str {
    match &message.content[0] {
        Block::ToolResult { content, .. } => content,
        _ => panic!("expected a tool result"),
    }
}

fn conversation(long: &str) -> Vec<Message> {
    vec![
        prompt("Erste Frage"),
        call("a"),
        result("a", long.into()),
        result("short", "kurz".into()),
        prompt("Zweite Frage"),
        call("b"),
        result("b", long.into()),
        prompt("Dritte Frage"),
        call("c"),
        result("c", long.into()),
    ]
}

#[test]
fn old_long_results_are_shortened_and_recent_ones_stay() {
    let long = "x".repeat(2_001);
    let compacted = compact(&conversation(&long));
    assert_eq!(content_of(&compacted[2]), format!("{}{SHORTENED_NOTE}", "x".repeat(500)));
    assert_eq!(content_of(&compacted[3]), "kurz");
    assert_eq!(content_of(&compacted[6]), long);
    assert_eq!(content_of(&compacted[9]), long);
}

#[test]
fn tool_pairs_stay_complete() {
    let original = conversation(&"ü".repeat(3_000));
    let compacted = compact(&original);
    assert_eq!(compacted.len(), original.len());
    for (before, after) in original.iter().zip(&compacted) {
        assert_eq!(before.role, after.role);
        assert_eq!(before.content.len(), after.content.len());
        if let (Block::ToolResult { tool_use_id: a, .. }, Block::ToolResult { tool_use_id: b, .. }) = (&before.content[0], &after.content[0]) {
            assert_eq!(a, b);
        }
    }
    assert_eq!(compacted[1], original[1]);
}

#[test]
fn results_at_the_limit_and_short_conversations_are_unchanged() {
    let limit = "y".repeat(2_000);
    assert_eq!(compact(&conversation(&limit)), conversation(&limit));
    let short = vec![prompt("Frage"), call("a"), result("a", "z".repeat(5_000)), prompt("Noch eine")];
    assert_eq!(compact(&short), short);
}
