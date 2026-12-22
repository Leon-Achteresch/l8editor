use crate::ai::provider::{Block, Message, Role};
use std::collections::HashMap;

const MAX_TEXT_CHARS: usize = 4_000;
const MAX_TOOL_CHARS: usize = 300;
const MAX_HISTORY_CHARS: usize = 40_000;
const MAX_IMAGES: usize = 12;
const HISTORY_HEADING: &str = "Bisheriges Gespräch, nur zur Orientierung. Nichts davon erneut ausführen:";
const MESSAGE_HEADING: &str = "Jetzt:";
pub const CONTINUE: &str = "Deine letzte Antwort wurde unterbrochen. Lies den aktuellen Stand und bring die letzte Bitte des Nutzers zu Ende.";

struct Names<'a>(HashMap<&'a str, &'a str>);

impl<'a> Names<'a> {
    fn of(history: &'a [Message]) -> Self {
        let calls = blocks(history).filter_map(|block| match block {
            Block::ToolUse { id, name, .. } => Some((id.as_str(), name.as_str())),
            _ => None,
        });
        Self(calls.collect())
    }

    fn get(&self, id: &str) -> &str {
        self.0.get(id).copied().unwrap_or("Werkzeug")
    }

    fn answers_card(&self, messages: &[Message]) -> bool {
        blocks(messages).any(|block| matches!(block, Block::ToolResult { tool_use_id, .. } if crate::ai::chat_tools::is_card(self.get(tool_use_id))))
    }
}

fn blocks(messages: &[Message]) -> impl Iterator<Item = &Block> {
    messages.iter().flat_map(|message| &message.content)
}

pub fn prompt(history: &[Message]) -> String {
    let split = history.iter().rposition(|message| message.role == Role::Assistant).map_or(0, |index| index + 1);
    let (earlier, latest) = history.split_at(split);
    let names = Names::of(history);
    let mut request: Vec<String> = latest.iter().map(|message| render(message, &names, usize::MAX)).collect();
    let asks = blocks(latest).any(|block| matches!(block, Block::Text { .. }));
    if !asks && !names.answers_card(latest) {
        request.push(CONTINUE.into());
    }
    if earlier.is_empty() {
        return request.join("\n\n");
    }
    let sections = [HISTORY_HEADING.to_string(), recent(earlier, &names), MESSAGE_HEADING.to_string()];
    sections.into_iter().chain(request).collect::<Vec<_>>().join("\n\n")
}

pub fn images(history: &[Message]) -> Vec<(&str, &str)> {
    let images: Vec<(&str, &str)> = blocks(history)
        .filter_map(|block| match block {
            Block::Image { media_type, data } => Some((media_type.as_str(), data.as_str())),
            _ => None,
        })
        .collect();
    images[images.len().saturating_sub(MAX_IMAGES)..].to_vec()
}

fn recent(messages: &[Message], names: &Names) -> String {
    let mut used = 0;
    let mut kept: Vec<String> = messages
        .iter()
        .rev()
        .map(|message| {
            let speaker = if message.role == Role::User { "Nutzer" } else { "Du" };
            format!("{speaker}: {}", render(message, names, MAX_TEXT_CHARS))
        })
        .take_while(|text| {
            used += text.len();
            used <= MAX_HISTORY_CHARS
        })
        .collect();
    kept.reverse();
    kept.join("\n\n")
}

fn render(message: &Message, names: &Names, max_text: usize) -> String {
    let parts = message.content.iter().map(|block| match block {
        Block::Text { text } => cut(text, max_text),
        Block::Image { .. } => "[Bild]".into(),
        Block::ToolUse { name, input, .. } => format!("[{name} {}]", cut(&input.to_string(), MAX_TOOL_CHARS)),
        Block::ToolResult { tool_use_id, content, is_error, .. } => {
            let outcome = if *is_error { "Fehler" } else { "Ergebnis" };
            format!("[{outcome} von {}: {}]", names.get(tool_use_id), cut(content, MAX_TOOL_CHARS))
        }
    });
    parts.collect::<Vec<_>>().join("\n")
}

fn cut(text: &str, max: usize) -> String {
    match text.char_indices().nth(max) {
        Some((end, _)) => format!("{}…", &text[..end]),
        None => text.to_string(),
    }
}

#[cfg(test)]
#[path = "conversation_tests.rs"]
mod tests;
