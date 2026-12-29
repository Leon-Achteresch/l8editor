use super::http::{CONTEXT_TOO_LONG, client, exceeds_context, is_success, read_json, read_sse};
use super::profiles::Endpoint;
use super::provider::{Block, ChatRequest, ChatResponse, Message, StopReason, StreamEvent, ToolCallDraft};
use serde_json::{Value, json};
use std::collections::BTreeMap;

pub const BASE_URL: &str = "https://api.anthropic.com/v1";
const API_VERSION: &str = "2023-06-01";
const UNREACHABLE: &str = "Anthropic ist nicht erreichbar. Internetverbindung prüfen.";

fn error_message(status: u16, data: &Value) -> String {
    match status {
        401 => "Der API-Key ist ungültig.".into(),
        429 => "Zu viele Anfragen. Bitte kurz warten.".into(),
        529 => "Anthropic ist gerade überlastet. Bitte erneut versuchen.".into(),
        _ => match data.pointer("/error/message").and_then(Value::as_str) {
            Some(message) if exceeds_context(message) => CONTEXT_TOO_LONG.into(),
            Some(message) => format!("Anthropic: {message}"),
            None => format!("Anthropic antwortet mit {status}."),
        },
    }
}

fn message(message: &Message) -> Value {
    let content: Vec<Value> = message.content.iter().map(block).collect();
    json!({"role": message.role, "content": content})
}

fn block(block: &Block) -> Value {
    match block {
        Block::ToolResult { tool_use_id, content, is_error, image: Some(image) } => {
            let mut result = json!({
                "type": "tool_result",
                "tool_use_id": tool_use_id,
                "content": [
                    {"type": "text", "text": content},
                    {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": image}},
                ],
            });
            if *is_error {
                result["is_error"] = json!(true);
            }
            result
        }
        Block::Image { media_type, data } => json!({"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}}),
        other => json!(other),
    }
}

fn cache_point() -> Value {
    json!({"type": "ephemeral"})
}

fn messages(request: &ChatRequest) -> Vec<Value> {
    let mut messages: Vec<Value> = request.messages.iter().map(message).collect();
    let previous = messages.len().checked_sub(2).and_then(|index| messages.get_mut(index));
    if let Some(last_block) = previous.and_then(|message| message["content"].as_array_mut()).and_then(|content| content.last_mut()) {
        last_block["cache_control"] = cache_point();
    }
    messages
}

fn body(request: &ChatRequest) -> Value {
    let mut body = json!({
        "model": request.model,
        "max_tokens": request.max_tokens,
        "messages": messages(request),
        "stream": true,
    });
    if let Some(system) = request.system.as_deref().filter(|system| !system.is_empty()) {
        body["system"] = json!([{"type": "text", "text": system, "cache_control": cache_point()}]);
    }
    if let Some(effort) = request.effort {
        body["output_config"] = json!({"effort": effort.name()});
    }
    if !request.tools.is_empty() {
        let mut tools = json!(request.tools);
        if let Some(last) = tools.as_array_mut().and_then(|tools| tools.last_mut()) {
            last["cache_control"] = cache_point();
        }
        body["tools"] = tools;
        body["tool_choice"] = json!({"type": "auto", "disable_parallel_tool_use": request.single_tool_call});
    }
    body
}

fn request(endpoint: &Endpoint, builder: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
    let builder = builder.header("anthropic-version", API_VERSION);
    match endpoint.key.as_deref() {
        Some(key) => builder.header("x-api-key", key),
        None => builder,
    }
}

enum Part {
    Text(String),
    Tool(ToolCallDraft),
}

#[derive(Default)]
struct Stream {
    parts: BTreeMap<u64, Part>,
    stop_reason: Option<StopReason>,
}

impl Stream {
    fn feed(&mut self, event: &str, data: &str, on_event: &mut impl FnMut(StreamEvent)) -> Result<(), String> {
        let value: Value = serde_json::from_str(data).map_err(|_| "Anthropic hat eine ungültige Antwort geliefert.".to_string())?;
        let index = value.get("index").and_then(Value::as_u64).unwrap_or_default();
        match event {
            "content_block_start" => self.start(index, &value["content_block"], on_event),
            "content_block_delta" => self.delta(index, &value["delta"], on_event),
            "message_delta" => {
                self.stop_reason = value.pointer("/delta/stop_reason").and_then(Value::as_str).map(stop_reason);
            }
            "error" => return Err(error_message(0, &value)),
            _ => {}
        }
        Ok(())
    }

    fn start(&mut self, index: u64, block: &Value, on_event: &mut impl FnMut(StreamEvent)) {
        let text = |key: &str| block.get(key).and_then(Value::as_str).unwrap_or_default().to_string();
        let part = match block.get("type").and_then(Value::as_str) {
            Some("tool_use") => {
                on_event(StreamEvent::ToolUse { name: text("name") });
                Part::Tool(ToolCallDraft { id: text("id"), name: text("name"), arguments: String::new() })
            }
            _ => Part::Text(text("text")),
        };
        self.parts.insert(index, part);
    }

    fn delta(&mut self, index: u64, delta: &Value, on_event: &mut impl FnMut(StreamEvent)) {
        let piece = |key: &str| delta.get(key).and_then(Value::as_str).unwrap_or_default();
        match self.parts.get_mut(&index) {
            Some(Part::Text(text)) => {
                let added = piece("text");
                if !added.is_empty() {
                    text.push_str(added);
                    on_event(StreamEvent::Text { text: added.to_string() });
                }
            }
            Some(Part::Tool(tool)) => tool.arguments.push_str(piece("partial_json")),
            None => {}
        }
    }

    fn finish(self) -> Result<ChatResponse, String> {
        let mut content = Vec::new();
        for part in self.parts.into_values() {
            match part {
                Part::Text(text) if text.is_empty() => {}
                Part::Text(text) => content.push(Block::Text { text }),
                Part::Tool(tool) => content.push(tool.finish()?),
            }
        }
        Ok(ChatResponse { content, stop_reason: self.stop_reason.unwrap_or(StopReason::Other) })
    }
}

fn stop_reason(reason: &str) -> StopReason {
    match reason {
        "end_turn" | "stop_sequence" => StopReason::EndTurn,
        "tool_use" => StopReason::ToolUse,
        "max_tokens" => StopReason::MaxTokens,
        _ => StopReason::Other,
    }
}

pub async fn chat(
    endpoint: &Endpoint,
    chat: &ChatRequest,
    mut on_event: impl FnMut(StreamEvent),
) -> Result<ChatResponse, String> {
    let url = format!("{}/messages", endpoint.base_url);
    let response = request(endpoint, client()?.post(url).json(&body(chat)))
        .send()
        .await
        .map_err(|_| UNREACHABLE.to_string())?;
    let status = response.status().as_u16();
    if !is_success(status) {
        return Err(error_message(status, &read_json(response).await));
    }
    let mut stream = Stream::default();
    read_sse(response, |event, data| stream.feed(event, data, &mut on_event)).await?;
    stream.finish()
}

pub async fn models(endpoint: &Endpoint) -> Result<Vec<String>, String> {
    let url = format!("{}/models?limit=100", endpoint.base_url);
    let response = request(endpoint, client()?.get(url))
        .send()
        .await
        .map_err(|_| UNREACHABLE.to_string())?;
    let status = response.status().as_u16();
    let data = read_json(response).await;
    if !is_success(status) {
        return Err(error_message(status, &data));
    }
    Ok(super::profiles::model_ids(&data))
}

#[cfg(test)]
#[path = "anthropic_tests.rs"]
mod tests;
