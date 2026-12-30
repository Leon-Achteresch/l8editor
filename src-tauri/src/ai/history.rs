use super::provider::{Block, Message, Role};

const LONG_RESULT_CHARS: usize = 2_000;
const KEPT_CHARS: usize = 500;
const RECENT_USER_MESSAGES: usize = 2;
const FULL_RESULTS: usize = 40;
const RESULT_CHUNK: usize = 20;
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

fn is_long_past(position: usize, count: usize) -> bool {
    position < count.saturating_sub(FULL_RESULTS) / RESULT_CHUNK * RESULT_CHUNK
}

pub fn shorten_past(messages: &[Message], most_images: usize) -> Vec<Message> {
    let mut messages = messages.to_vec();
    let results = |messages: &[Message]| messages.iter().flat_map(|message| &message.content).filter(|block| matches!(block, Block::ToolResult { .. })).count();
    let pictures = messages.iter().flat_map(|message| &message.content).filter(|block| matches!(block, Block::ToolResult { image: Some(_), .. })).count();
    let count = results(&messages);
    let chunk = (most_images / 2).max(1);
    let dropped = pictures.saturating_sub(most_images).div_ceil(chunk) * chunk;
    let (mut position, mut picture) = (0, 0);
    for block in messages.iter_mut().flat_map(|message| &mut message.content) {
        let Block::ToolResult { content, image, .. } = block else { continue };
        if is_long_past(position, count) {
            shorten(content);
        }
        position += 1;
        if image.is_some() {
            if picture < dropped {
                *image = None;
            }
            picture += 1;
        }
    }
    messages
}

#[cfg(test)]
#[path = "history_tests.rs"]
mod tests;
