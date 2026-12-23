use super::*;
use crate::ai::cli::status;
use serde_json::json;

fn events(kind: CliKind, event: Value) -> Vec<CliEvent> {
    parse(kind, &event.to_string())
}

#[test]
fn codex_messages_and_endings_are_read() {
    let codex = |event| events(CliKind::Codex, event);
    assert_eq!(codex(json!({"type": "item.completed", "item": {"type": "agent_message", "text": "Hallo"}})), [CliEvent::Text("Hallo".into())]);
    assert_eq!(codex(json!({"type": "turn.completed", "usage": {}})), [CliEvent::Done]);
    assert_eq!(codex(json!({"type": "turn.failed", "error": {"message": "Kaputt"}})), [CliEvent::Failed("Kaputt".into())]);
    assert!(codex(json!({"type": "error", "message": "Reconnecting"})).is_empty());
    assert_eq!(codex(json!({"type": "item.started", "item": {"type": "mcp_tool_call", "tool": "get_comp"}})), [CliEvent::Call("get_comp".into())]);
    assert!(codex(json!({"type": "item.started", "item": {"type": "tool_call", "tool": "exec"}})).is_empty());
    assert!(codex(json!({"type": "item.completed", "item": {"type": "mcp_tool_call", "tool": "get_comp"}})).is_empty());
}

#[test]
fn claude_streams_text_and_reports_failures_from_the_result() {
    let claude = |event| events(CliKind::Claude, event);
    let delta = json!({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Hal"}}, "parent_tool_use_id": null});
    assert_eq!(claude(delta), [CliEvent::Delta("Hal".into())]);
    let answer = json!({"type": "assistant", "message": {"model": "m", "content": [{"type": "thinking", "thinking": "x"}, {"type": "text", "text": "Hallo"}]}});
    assert_eq!(claude(answer), [CliEvent::Text("Hallo".into())]);
    let call = |name: &str| json!({"type": "assistant", "message": {"model": "m", "content": [{"type": "text", "text": "Los"}, {"type": "tool_use", "name": name}]}});
    assert_eq!(claude(call("mcp__l8editor__get_comp")), [CliEvent::Text("Los".into()), CliEvent::Call("get_comp".into())]);
    assert_eq!(claude(call("ToolSearch")), [CliEvent::Text("Los".into())]);
    let synthetic = json!({"type": "assistant", "message": {"model": "<synthetic>", "content": [{"type": "text", "text": "Not logged in"}]}});
    assert!(claude(synthetic).is_empty());
    let nested = json!({"type": "assistant", "parent_tool_use_id": "t1", "message": {"model": "m", "content": [{"type": "text", "text": "Intern"}]}});
    assert!(claude(nested).is_empty());
    assert_eq!(claude(json!({"type": "result", "subtype": "success", "is_error": false, "result": "Hallo"})), [CliEvent::Done]);
    let failed = json!({"type": "result", "subtype": "success", "is_error": true, "result": "Not logged in · Please run /login"});
    assert_eq!(claude(failed), [CliEvent::Failed("Not logged in · Please run /login".into())]);
    let aborted = json!({"type": "result", "subtype": "error_during_execution", "errors": ["Abbruch"]});
    assert_eq!(claude(aborted), [CliEvent::Failed("Abbruch".into())]);
}

#[test]
fn broken_lines_are_skipped() {
    for line in ["", "kein json", "{\"type\":", "[]", "null", "42", "{}"] {
        assert!(parse(CliKind::Codex, line).is_empty() && parse(CliKind::Claude, line).is_empty(), "{line}");
    }
}

#[test]
fn failures_say_what_to_do() {
    let claude = |detail| failure_message(CliKind::Claude, detail);
    let codex = |detail| failure_message(CliKind::Codex, detail);
    assert_eq!(claude("Not logged in · Please run /login"), status::signed_out(CliKind::Claude));
    assert_eq!(codex("Error: Not logged in. Run `codex login` or set CODEX_API_KEY."), status::signed_out(CliKind::Codex));
    assert!(codex("You’ve hit your usage limit. Try again at Dec 31st.").starts_with("Das Nutzungslimit deines Kontos ist erreicht. Codex meldet: You’ve hit"));
    assert!(claude("You've hit your session limit · resets 3:45pm").contains("Nutzungslimit"));
    assert!(claude("API Error: Unable to connect to API (ConnectionRefused)").contains("Internet"));
    assert!(codex("stream disconnected before completion: error sending request for url").contains("Internet"));
    assert!(codex("error: unexpected argument '--no-subagents' found").contains("Aktualisiere Codex"));
    assert_eq!(claude("Prompt is too long"), CONTEXT_TOO_LONG);
    assert!(claude("").contains("beendet, bevor eine Antwort kam"));
    assert_eq!(codex("Etwas Neues\nmit Details"), "Codex meldet: Etwas Neues");
    assert!(codex(&"x".repeat(5_000)).chars().count() < 330);
}

#[test]
fn status_output_is_only_trusted_when_it_clearly_says_signed_out() {
    assert!(status::reports_signed_out(CliKind::Codex, "Not logged in\n"));
    assert!(!status::reports_signed_out(CliKind::Codex, "Logged in using ChatGPT\n"));
    assert!(status::reports_signed_out(CliKind::Claude, "{\"loggedIn\": false}"));
    assert!(!status::reports_signed_out(CliKind::Claude, "{\"loggedIn\": true}"));
    assert!(!status::reports_signed_out(CliKind::Claude, "error: unknown command 'status'"));
}

#[test]
fn only_visible_codex_models_are_offered() {
    let catalog = json!({"models": [{"slug": "a", "visibility": "list"}, {"slug": "b", "visibility": "hide"}, {"visibility": "list"}]}).to_string();
    assert_eq!(status::listed_models(&format!("Warnung\n{catalog}\n")), ["a"]);
    assert!(status::listed_models("kein katalog").is_empty());
}
