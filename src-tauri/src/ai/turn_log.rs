use super::provider::{Block, Message, Role};
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum TurnEvent {
    Text { text: String },
    Message { message: Message },
    Result { result: Block },
    Progress { text: String, share: f64 },
}

type Emit<'a> = &'a (dyn Fn(TurnEvent) + Sync);

pub fn answered(messages: &mut Vec<Message>, result: Block) {
    match messages.last_mut() {
        Some(message) if message.role == Role::User => message.content.push(result),
        _ => messages.push(Message { role: Role::User, content: vec![result] }),
    }
}

pub struct TurnLog<'a> {
    pub messages: Vec<Message>,
    pub pending_results: Vec<Block>,
    partial: String,
    emit: Emit<'a>,
}

impl<'a> TurnLog<'a> {
    pub fn new(emit: Emit<'a>) -> Self {
        Self { messages: Vec::new(), pending_results: Vec::new(), partial: String::new(), emit }
    }

    pub fn delta(&mut self, text: &str) {
        if text.is_empty() {
            return;
        }
        self.partial.push_str(text);
        (self.emit)(TurnEvent::Text { text: text.to_string() });
    }

    pub fn text(&mut self, text: &str) {
        if self.partial.is_empty() {
            self.delta(text);
        }
        self.flush();
    }

    pub fn assistant(&mut self, content: Vec<Block>) {
        self.partial.clear();
        if content.is_empty() {
            return;
        }
        let message = Message { role: Role::Assistant, content };
        self.messages.push(message.clone());
        (self.emit)(TurnEvent::Message { message });
    }

    pub fn flush(&mut self) {
        let text = std::mem::take(&mut self.partial);
        if !text.trim().is_empty() {
            self.assistant(vec![Block::Text { text }]);
        }
    }

    pub fn tool_use(&mut self, call: Block) {
        self.flush();
        self.assistant(vec![call]);
    }

    pub fn result(&mut self, result: Block) {
        answered(&mut self.messages, result.clone());
        (self.emit)(TurnEvent::Result { result });
    }

    pub fn interrupt(&mut self, reason: &str) {
        self.flush();
        for id in self.open_calls() {
            self.result(Block::ToolResult { tool_use_id: id, content: reason.to_string(), is_error: true, image: None });
        }
    }

    fn open_calls(&self) -> Vec<String> {
        let blocks = || self.messages.iter().flat_map(|message| &message.content).chain(&self.pending_results);
        let answered = |id: &str| blocks().any(|block| matches!(block, Block::ToolResult { tool_use_id, .. } if tool_use_id == id));
        blocks()
            .filter_map(|block| match block {
                Block::ToolUse { id, .. } if !answered(id) => Some(id.clone()),
                _ => None,
            })
            .collect()
    }
}

#[cfg(test)]
#[path = "turn_log_tests.rs"]
mod tests;
