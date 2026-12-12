use super::provider::{Block, Message, Role};

const LONG_RESULT_CHARS: usize = 2_000;
const KEPT_CHARS: usize = 500;
const RECENT_USER_MESSAGES: usize = 2;
pub const SHORTENED_NOTE: &str = "… (gekürzt, bei Bedarf neu lesen)";

fn is_user_prompt(message: &Message) -> bool {
    message.role == Role::User && message.content.iter().any(|block| matches!(block, Block::Text { .. }))
}

fn shorten(content: &mut String) {
    if content.chars().count() <= LONG_RESULT_CHARS {
        return;
    }
    *content = content.chars().take(KEPT_CHARS).collect::<String>() + SHORTENED_NOTE;
}

pub fn compact(messages: &[Message]) -> Vec<Message> {
    let mut messages = messages.to_vec();
    let prompts: Vec<usize> = messages.iter().enumerate().filter(|(_, message)| is_user_prompt(message)).map(|(index, _)| index).collect();
    let Some(&boundary) = prompts.len().checked_sub(RECENT_USER_MESSAGES).and_then(|index| prompts.get(index)) else {
        return messages;
    };
    for message in &mut messages[..boundary] {
        for block in &mut message.content {
            if let Block::ToolResult { content, .. } = block {
                shorten(content);
            }
        }
    }
    messages
}

#[cfg(test)]
#[path = "history_tests.rs"]
mod tests;
