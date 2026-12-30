use super::chat::refuses_effort;
use super::http::{CONTEXT_TOO_LONG, client, exceeds_context, is_success, read_json, read_sse};
use super::profiles::Endpoint;
use super::provider::{Block, ChatRequest, ChatResponse, Message, Role, StopReason, StreamEvent, ToolCallDraft, new_call_id};
use serde_json::{Value, json};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Mutex, PoisonError};

const IMAGE_NOT_SENT: &str = "(Bild nicht übermittelt)";
const IMAGES_REFUSED: &str = "Dieses Modell hat die Bilder abgelehnt. Ich arbeite nur mit dem Text weiter.\n\n";
const IMAGE_WORDS: [&str; 4] = ["image", "images", "vision", "multimodal"];
const NO_CREDIT: &str = "Dein Guthaben bei diesem Anbieter ist aufgebraucht.";
const INVALID_REQUEST: [u16; 3] = [400, 415, 422];
const UNRELATED_TO_IMAGES: [u16; 5] = [401, 402, 403, 408, 429];

static WITHOUT_VISION: Mutex<BTreeSet<(String, String)>> = Mutex::new(BTreeSet::new());

pub(super) fn unreachable(endpoint: &Endpoint) -> String {
    format!("{} ist nicht erreichbar. Läuft der Server?", endpoint.label)
}

pub(super) fn error_message(endpoint: &Endpoint, status: u16, data: &Value) -> String {
    if status == 401 || status == 403 {
        return "Der API-Key ist ungültig.".into();
    }
    let message = data
        .pointer("/error/message")
        .or_else(|| data.get("error"))
        .and_then(Value::as_str);
    let code = data.pointer("/error/code").and_then(Value::as_str);
    if code == Some("insufficient_quota") {
        return NO_CREDIT.into();
    }
    if code == Some("context_length_exceeded") || message.is_some_and(exceeds_context) {
        return CONTEXT_TOO_LONG.into();
    }
    match message {
        Some(message) => format!("{}: {message}", endpoint.label),
        None => format!("{} antwortet mit {status}.", endpoint.label),
    }
}

fn text_of(blocks: &[Block]) -> String {
    blocks
        .iter()
        .filter_map(|block| match block {
            Block::Text { text } => Some(text.as_str()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("\n\n")
}

fn images_of(blocks: &[Block]) -> Vec<Value> {
    blocks
        .iter()
        .filter_map(|block| match block {
            Block::Image { media_type, data } => Some(json!({"type": "image_url", "image_url": {"url": format!("data:{media_type};base64,{data}")}})),
            _ => None,
        })
        .collect()
}

fn tool_images(message: &Message) -> Vec<Value> {
    let images = message.content.iter().filter_map(|block| match block {
        Block::ToolResult { image: Some(image), .. } => Some(json!({"type": "image_url", "image_url": {"url": format!("data:image/png;base64,{image}")}})),
        _ => None,
    });
    images.collect()
}

fn convert(message: &Message, with_tool_images: bool, out: &mut Vec<Value>) {
    let text = text_of(&message.content);
    match message.role {
        Role::User => {
            for block in &message.content {
                if let Block::ToolResult { tool_use_id, content, image, .. } = block {
                    let content = if image.is_some() && !with_tool_images { format!("{content}\n{IMAGE_NOT_SENT}") } else { content.clone() };
                    out.push(json!({"role": "tool", "tool_call_id": tool_use_id, "content": content}));
                }
            }
            let images: Vec<Value> = images_of(&message.content).into_iter().chain(tool_images(message).into_iter().filter(|_| with_tool_images)).collect();
            if !images.is_empty() {
                let parts: Vec<Value> = Some(json!({"type": "text", "text": text})).filter(|_| !text.is_empty()).into_iter().chain(images).collect();
                out.push(json!({"role": "user", "content": parts}));
            } else if !text.is_empty() {
                out.push(json!({"role": "user", "content": text}));
            }
        }
        Role::Assistant => {
            let calls: Vec<Value> = message
                .content
                .iter()
                .filter_map(|block| match block {
                    Block::ToolUse { id, name, input } => Some(json!({
                        "id": id,
                        "type": "function",
                        "function": {"name": name, "arguments": input.to_string()},
                    })),
                    _ => None,
                })
                .collect();
            let mut assistant = json!({"role": "assistant", "content": if text.is_empty() { Value::Null } else { json!(text) }});
            if !calls.is_empty() {
                assistant["tool_calls"] = json!(calls);
            }
            out.push(assistant);
        }
    }
}

fn body(request: &ChatRequest) -> Value {
    let mut messages = Vec::new();
    if let Some(system) = request.system.as_deref().filter(|system| !system.is_empty()) {
        messages.push(json!({"role": "system", "content": system}));
    }
    for message in &request.messages {
        convert(message, request.tool_images, &mut messages);
    }
    let mut body = json!({
        "model": request.model,
        "messages": messages,
        "max_tokens": request.max_tokens,
        "stream": true,
    });
    if let Some(effort) = request.effort {
        body["reasoning_effort"] = json!(effort.name());
    }
    if !request.tools.is_empty() {
        body["tools"] = json!(request
            .tools
            .iter()
            .map(|tool| json!({"type": "function", "function": {"name": tool.name, "description": tool.description, "parameters": tool.input_schema}}))
            .collect::<Vec<_>>());
        if request.single_tool_call {
            body["parallel_tool_calls"] = json!(false);
        }
    }
    body
}

pub(super) fn request(endpoint: &Endpoint, builder: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
    match endpoint.key.as_deref() {
        Some(key) => builder.bearer_auth(key),
        None => builder,
    }
}

#[derive(Default)]
struct Stream {
    text: String,
    calls: BTreeMap<u64, ToolCallDraft>,
    stop_reason: Option<StopReason>,
}

impl Stream {
    fn feed(&mut self, endpoint: &Endpoint, data: &str, on_event: &mut impl FnMut(StreamEvent)) -> Result<(), String> {
        if data.trim() == "[DONE]" {
            return Ok(());
        }
        let value: Value = serde_json::from_str(data).map_err(|_| format!("{} hat eine ungültige Antwort geliefert.", endpoint.label))?;
        if value.get("error").is_some() {
            return Err(error_message(endpoint, 0, &value));
        }
        let Some(choice) = value.pointer("/choices/0") else { return Ok(()) };
        if let Some(text) = choice.pointer("/delta/content").and_then(Value::as_str).filter(|text| !text.is_empty()) {
            self.text.push_str(text);
            on_event(StreamEvent::Text { text: text.to_string() });
        }
        for call in choice.pointer("/delta/tool_calls").and_then(Value::as_array).into_iter().flatten() {
            self.call(call, on_event);
        }
        if let Some(reason) = choice.get("finish_reason").and_then(Value::as_str) {
            self.stop_reason = Some(stop_reason(reason));
        }
        Ok(())
    }

    fn call(&mut self, call: &Value, on_event: &mut impl FnMut(StreamEvent)) {
        let index = call.get("index").and_then(Value::as_u64).unwrap_or_default();
        let draft = self.calls.entry(index).or_default();
        if let Some(id) = call.get("id").and_then(Value::as_str) {
            draft.id = id.to_string();
        }
        if let Some(name) = call.pointer("/function/name").and_then(Value::as_str).filter(|name| !name.is_empty()) {
            if draft.name.is_empty() {
                on_event(StreamEvent::ToolUse { name: name.to_string() });
            }
            draft.name.push_str(name);
        }
        if let Some(arguments) = call.pointer("/function/arguments").and_then(Value::as_str) {
            draft.arguments.push_str(arguments);
        }
    }

    fn finish(self) -> Result<ChatResponse, String> {
        let mut content = Vec::new();
        if !self.text.is_empty() {
            content.push(Block::Text { text: self.text });
        }
        let has_calls = !self.calls.is_empty();
        for mut call in self.calls.into_values() {
            if call.id.is_empty() {
                call.id = new_call_id();
            }
            content.push(call.finish()?);
        }
        let stop_reason = match self.stop_reason {
            Some(StopReason::EndTurn) | None if has_calls => StopReason::ToolUse,
            Some(reason) => reason,
            None => StopReason::Other,
        };
        Ok(ChatResponse { content, stop_reason })
    }
}

fn stop_reason(reason: &str) -> StopReason {
    match reason {
        "stop" => StopReason::EndTurn,
        "tool_calls" | "function_call" => StopReason::ToolUse,
        "length" => StopReason::MaxTokens,
        _ => StopReason::Other,
    }
}

pub(super) enum Reply {
    Done(ChatResponse),
    Refused(u16, Value),
}

pub(super) async fn exchange(
    endpoint: &Endpoint,
    chat: &ChatRequest,
    mut on_event: impl FnMut(StreamEvent),
) -> Result<Reply, String> {
    let url = format!("{}/chat/completions", endpoint.base_url);
    let response = request(endpoint, client()?.post(url).json(&body(chat)))
        .send()
        .await
        .map_err(|_| unreachable(endpoint))?;
    let status = response.status().as_u16();
    if !is_success(status) {
        return Ok(Reply::Refused(status, read_json(response).await));
    }
    let mut stream = Stream::default();
    read_sse(response, |_, data| stream.feed(endpoint, data, &mut on_event)).await?;
    stream.finish().map(Reply::Done)
}

pub async fn chat(endpoint: &Endpoint, chat: &ChatRequest, mut on_event: impl FnMut(StreamEvent)) -> Result<ChatResponse, String> {
    let Some(text_only) = without_images(chat) else {
        return answer(endpoint, exchange(endpoint, chat, on_event).await?);
    };
    let model = (endpoint.base_url.clone(), chat.model.clone());
    let known = without_vision().contains(&model);
    if !known {
        let first = exchange(endpoint, chat, &mut on_event).await?;
        if !matches!(&first, Reply::Refused(status, data) if !(chat.effort.is_some() && refuses_effort(&data.to_string())) && may_refuse_images(endpoint, *status, data)) {
            return answer(endpoint, first);
        }
    }
    let announces = !known || chat.messages.last().is_some_and(has_image);
    let mut noted = !announces;
    let second = exchange(endpoint, &text_only, |event| {
        if !std::mem::replace(&mut noted, true) {
            on_event(StreamEvent::Text { text: IMAGES_REFUSED.into() });
        }
        on_event(event);
    });
    let mut response = answer(endpoint, second.await?)?;
    without_vision().insert(model);
    if !announces {
        return Ok(response);
    }
    match response.content.first_mut() {
        Some(Block::Text { text }) => text.insert_str(0, IMAGES_REFUSED),
        _ => response.content.insert(0, Block::Text { text: IMAGES_REFUSED.trim_end().into() }),
    }
    Ok(response)
}

fn answer(endpoint: &Endpoint, reply: Reply) -> Result<ChatResponse, String> {
    match reply {
        Reply::Done(response) => Ok(response),
        Reply::Refused(status, data) => Err(error_message(endpoint, status, &data)),
    }
}

fn without_vision() -> std::sync::MutexGuard<'static, BTreeSet<(String, String)>> {
    WITHOUT_VISION.lock().unwrap_or_else(PoisonError::into_inner)
}

fn has_image(message: &Message) -> bool {
    message.content.iter().any(|block| matches!(block, Block::Image { .. }))
}

fn may_refuse_images(endpoint: &Endpoint, status: u16, data: &Value) -> bool {
    if UNRELATED_TO_IMAGES.contains(&status) || error_message(endpoint, status, data) == CONTEXT_TOO_LONG {
        return false;
    }
    let answer = data.to_string().to_ascii_lowercase();
    INVALID_REQUEST.contains(&status) || answer.split(|letter: char| !letter.is_ascii_alphanumeric()).any(|word| IMAGE_WORDS.contains(&word))
}

fn without_images(chat: &ChatRequest) -> Option<ChatRequest> {
    let mut chat = chat.clone();
    let mut removed = chat.tool_images && chat.messages.iter().any(|message| !tool_images(message).is_empty());
    chat.tool_images = false;
    for block in chat.messages.iter_mut().flat_map(|message| &mut message.content) {
        if matches!(block, Block::Image { .. }) {
            *block = Block::Text { text: IMAGE_NOT_SENT.into() };
            removed = true;
        }
    }
    removed.then_some(chat)
}

pub async fn models(endpoint: &Endpoint) -> Result<Vec<String>, String> {
    let url = format!("{}/models", endpoint.base_url);
    let response = request(endpoint, client()?.get(url))
        .send()
        .await
        .map_err(|_| unreachable(endpoint))?;
    let status = response.status().as_u16();
    let data = read_json(response).await;
    if !is_success(status) {
        return Err(error_message(endpoint, status, &data));
    }
    if !data.is_object() {
        return Err(format!("{} antwortet nicht wie ein KI-Server. Stimmt die Adresse? Oft endet sie auf /v1.", endpoint.label));
    }
    Ok(super::profiles::model_ids(&data))
}

#[cfg(test)]
#[path = "openai_compatible_tests.rs"]
mod tests;
