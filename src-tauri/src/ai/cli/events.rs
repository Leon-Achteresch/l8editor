use super::CliKind;
use super::launch::SERVER;
use crate::ai::http::{CONTEXT_TOO_LONG, exceeds_context};
use serde_json::Value;

const MAX_DETAIL_CHARS: usize = 300;
const SYNTHETIC_MODEL: &str = "<synthetic>";
const SIGNED_OUT: [&str; 5] = ["not logged in", "please run /login", "unauthorized", "authentication", "invalid api key"];
const LIMIT_REACHED: [&str; 5] = ["usage limit", "rate limit", "session limit", "weekly limit", "hit your limit"];
const OFFLINE: [&str; 7] = ["unable to connect", "connection error", "connectionrefused", "error sending request", "stream disconnected", "enotfound", "network"];
const OUTDATED: [&str; 5] = ["unexpected argument", "unknown option", "unknown feature flag", "unknown configuration field", "unrecognized subcommand"];

#[derive(Debug, PartialEq)]
pub enum CliEvent {
    Delta(String),
    Text(String),
    Call(String),
    Done,
    Failed(String),
}

pub fn parse(kind: CliKind, line: &str) -> Vec<CliEvent> {
    let Ok(value) = serde_json::from_str::<Value>(line.trim()) else { return Vec::new() };
    match kind {
        CliKind::Codex => codex(&value).into_iter().collect(),
        CliKind::Claude => claude(&value),
    }
}

fn text(value: &Value, pointer: &str) -> Option<String> {
    value.pointer(pointer).and_then(Value::as_str).filter(|text| !text.is_empty()).map(str::to_string)
}

fn codex(event: &Value) -> Option<CliEvent> {
    match event["type"].as_str()? {
        "item.completed" if event["item"]["type"] == "agent_message" => text(event, "/item/text").map(CliEvent::Text),
        "item.started" if event["item"]["type"] == "mcp_tool_call" => text(event, "/item/tool").map(CliEvent::Call),
        "turn.completed" => Some(CliEvent::Done),
        "turn.failed" => Some(CliEvent::Failed(text(event, "/error/message").unwrap_or_default())),
        _ => None,
    }
}

fn claude(event: &Value) -> Vec<CliEvent> {
    if event["parent_tool_use_id"].is_string() {
        return Vec::new();
    }
    match event["type"].as_str() {
        Some("stream_event") if event["event"]["delta"]["type"] == "text_delta" => {
            text(event, "/event/delta/text").map(CliEvent::Delta).into_iter().collect()
        }
        Some("assistant") if event["message"]["model"] != SYNTHETIC_MODEL => event["message"]["content"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(claude_block)
            .collect(),
        Some("result") if event["is_error"] == true || event["subtype"] != "success" => vec![CliEvent::Failed(claude_failure(event))],
        Some("result") => vec![CliEvent::Done],
        _ => Vec::new(),
    }
}

fn claude_block(block: &Value) -> Option<CliEvent> {
    match block["type"].as_str()? {
        "text" => text(block, "/text").map(CliEvent::Text),
        "tool_use" => block["name"].as_str()?.strip_prefix("mcp__")?.strip_prefix(SERVER)?.strip_prefix("__").map(|name| CliEvent::Call(name.to_string())),
        _ => None,
    }
}

fn claude_failure(event: &Value) -> String {
    text(event, "/result").or_else(|| text(event, "/errors/0")).or_else(|| text(event, "/subtype")).unwrap_or_default()
}

pub fn failure_message(kind: CliKind, detail: &str) -> String {
    let lower = detail.to_ascii_lowercase();
    let mentions = |hints: &[&str]| hints.iter().any(|hint| lower.contains(hint));
    let short: String = detail.trim().lines().next().unwrap_or_default().chars().take(MAX_DETAIL_CHARS).collect();
    let name = kind.name();
    if exceeds_context(detail) {
        CONTEXT_TOO_LONG.into()
    } else if mentions(&LIMIT_REACHED) {
        format!("Das Nutzungslimit deines Kontos ist erreicht. {name} meldet: {short}")
    } else if mentions(&SIGNED_OUT) {
        super::status::signed_out(kind)
    } else if mentions(&OFFLINE) {
        format!("{name} hat keine Verbindung. Prüfe das Internet und versuche es erneut.")
    } else if mentions(&OUTDATED) {
        format!("Diese Version von {name} passt nicht zu l8editor. Aktualisiere {name}.")
    } else if short.is_empty() {
        format!("{name} wurde beendet, bevor eine Antwort kam. Versuche es erneut.")
    } else {
        format!("{name} meldet: {short}")
    }
}

#[cfg(test)]
#[path = "events_tests.rs"]
mod tests;
