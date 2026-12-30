use super::*;
use crate::ai::provider::{Message, Role, Tool};
use crate::ai::requests::{AiRequests, CANCELLED};
use crate::ai::test_server::{body_of, serve};
use crate::ai::profiles::Protocol;

const SSE: &str = "text/event-stream";

fn request() -> ChatRequest {
    ChatRequest {
        model: "claude-sonnet-5-5".into(),
        system: Some("Sei knapp.".into()),
        messages: vec![Message { role: Role::User, content: vec![Block::Text { text: "Hallo".into() }] }],
        tools: vec![Tool { name: "get_project".into(), description: "Projekt lesen".into(), input_schema: json!({"type": "object"}) }],
        max_tokens: 1024,
        single_tool_call: true,
        effort: None,
        tool_images: false,
    }
}

fn run(endpoint: &Endpoint) -> (Result<ChatResponse, String>, Vec<StreamEvent>) {
    let mut events = Vec::new();
    let result = tauri::async_runtime::block_on(chat(endpoint, &request(), |event| events.push(event)));
    (result, events)
}

#[test]
fn streams_text_and_sends_the_key_only_in_rust() {
    let served = serve(Protocol::Anthropic, "200 OK", SSE, concat!(
        "event: message_start\ndata: {\"type\":\"message_start\"}\n\n",
        "event: content_block_start\ndata: {\"index\":0,\"content_block\":{\"type\":\"text\",\"text\":\"\"}}\n\n",
        "event: content_block_delta\ndata: {\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"Hal\"}}\n\n",
        "event: content_block_delta\r\ndata: {\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"lo\"}}\r\n\r\n",
        "event: message_delta\ndata: {\"delta\":{\"stop_reason\":\"end_turn\"}}\n\n",
        "event: message_stop\ndata: {}\n\n",
    ), false);
    let (result, events) = run(&served.endpoint);
    let response = result.unwrap();
    assert_eq!(response.content, vec![Block::Text { text: "Hallo".into() }]);
    assert_eq!(response.stop_reason, StopReason::EndTurn);
    assert_eq!(events, vec![StreamEvent::Text { text: "Hal".into() }, StreamEvent::Text { text: "lo".into() }]);
    let sent = served.request.recv().unwrap();
    assert!(sent.to_ascii_lowercase().contains("x-api-key: sk-test-key-1234"));
    let body = body_of(&sent);
    assert_eq!(body["stream"], json!(true));
    assert_eq!(body["system"], json!([{"type": "text", "text": "Sei knapp.", "cache_control": {"type": "ephemeral"}}]));
    assert_eq!(body["tools"][0]["cache_control"], json!({"type": "ephemeral"}));
    assert_eq!(body["tool_choice"]["disable_parallel_tool_use"], json!(true));
}

#[test]
fn assembles_a_streamed_tool_call() {
    let served = serve(Protocol::Anthropic, "200 OK", SSE, concat!(
        "event: content_block_start\ndata: {\"index\":0,\"content_block\":{\"type\":\"tool_use\",\"id\":\"toolu_1\",\"name\":\"get_layer\",\"input\":{}}}\n\n",
        "event: content_block_delta\ndata: {\"index\":0,\"delta\":{\"type\":\"input_json_delta\",\"partial_json\":\"{\\\"layer\\\":\"}}\n\n",
        "event: content_block_delta\ndata: {\"index\":0,\"delta\":{\"type\":\"input_json_delta\",\"partial_json\":\" 2}\"}}\n\n",
        "event: message_delta\ndata: {\"delta\":{\"stop_reason\":\"tool_use\"}}\n\n",
    ), false);
    let (result, events) = run(&served.endpoint);
    let response = result.unwrap();
    assert_eq!(response.content, vec![Block::ToolUse { id: "toolu_1".into(), name: "get_layer".into(), input: json!({"layer": 2}) }]);
    assert_eq!(response.stop_reason, StopReason::ToolUse);
    assert_eq!(events, vec![StreamEvent::ToolUse { name: "get_layer".into() }]);
}

#[test]
fn maps_error_responses_and_stream_errors() {
    let served = serve(Protocol::Anthropic, "401 Unauthorized", "application/json", r#"{"error":{"message":"invalid x-api-key"}}"#, false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Der API-Key ist ungültig.");
    let served = serve(Protocol::Anthropic, "400 Bad Request", "application/json", r#"{"error":{"message":"bad model"}}"#, false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Anthropic: bad model");
    let served = serve(Protocol::Anthropic, "200 OK", SSE, "event: error\ndata: {\"type\":\"error\",\"error\":{\"message\":\"Overloaded\"}}\n\n", false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Anthropic: Overloaded");
}

#[test]
fn a_too_long_conversation_is_named() {
    let served = serve(Protocol::Anthropic, "400 Bad Request", "application/json", r#"{"error":{"type":"invalid_request_error","message":"prompt is too long: 210000 tokens > 200000 maximum"}}"#, false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Das Gespräch ist zu lang für dieses Modell.");
}

#[test]
fn caches_the_message_before_the_new_one() {
    let served = serve(Protocol::Anthropic, "200 OK", SSE, "event: message_delta\ndata: {\"delta\":{\"stop_reason\":\"end_turn\"}}\n\n", false);
    let mut request = request();
    request.messages.push(Message { role: Role::Assistant, content: vec![Block::Text { text: "Hi".into() }, Block::Text { text: "Was tun?".into() }] });
    request.messages.push(Message { role: Role::User, content: vec![Block::Text { text: "Titel größer".into() }] });
    tauri::async_runtime::block_on(chat(&served.endpoint, &request, |_| {})).unwrap();

    let body = body_of(&served.request.recv().unwrap());
    assert_eq!(body["messages"][1]["content"][1]["cache_control"], json!({"type": "ephemeral"}));
    assert!(body["messages"][1]["content"][0].get("cache_control").is_none());
    assert!(body["messages"][0]["content"][0].get("cache_control").is_none());
    assert!(body["messages"][2]["content"][0].get("cache_control").is_none());
}

#[test]
fn a_cancelled_stream_ends_at_once() {
    let served = serve(Protocol::Anthropic, "200 OK", SSE, "", true);
    let requests = AiRequests::default();
    let chat_request = request();
    let result = tauri::async_runtime::block_on(async {
        let work = requests.run("chat-1", chat(&served.endpoint, &chat_request, |_| {}));
        let cancel = async {
            while served.request.try_recv().is_err() {
                tokio::time::sleep(std::time::Duration::from_millis(10)).await;
            }
            assert!(requests.cancel("chat-1"));
        };
        tokio::join!(work, cancel).0
    });
    assert_eq!(result, Err(CANCELLED.to_string()));
}

#[test]
fn lists_models() {
    let served = serve(Protocol::Anthropic, "200 OK", "application/json", r#"{"data":[{"id":"claude-sonnet-5-5"},{"id":"claude-haiku-5-5"}]}"#, false);
    let models = tauri::async_runtime::block_on(models(&served.endpoint)).unwrap();
    assert_eq!(models, vec!["claude-sonnet-5-5", "claude-haiku-5-5"]);
}

#[test]
fn sends_a_preview_as_an_image_block_inside_the_tool_result() {
    let served = serve(Protocol::Anthropic, "200 OK", SSE, "event: message_delta\ndata: {\"delta\":{\"stop_reason\":\"end_turn\"}}\n\n", false);
    let mut request = request();
    request.messages.push(Message { role: Role::Assistant, content: vec![Block::ToolUse { id: "toolu_1".into(), name: "render_preview".into(), input: json!({}) }] });
    request.messages.push(Message {
        role: Role::User,
        content: vec![
            Block::ToolResult { tool_use_id: "toolu_1".into(), content: "{\"width\":768}".into(), is_error: false, image: Some("UE5HREFUQQ==".into()) },
            Block::ToolResult { tool_use_id: "toolu_2".into(), content: "Fehler".into(), is_error: true, image: None },
        ],
    });
    tauri::async_runtime::block_on(chat(&served.endpoint, &request, |_| {})).unwrap();

    let body = body_of(&served.request.recv().unwrap());
    assert_eq!(body["messages"][2]["content"][0], json!({
        "type": "tool_result",
        "tool_use_id": "toolu_1",
        "content": [
            {"type": "text", "text": "{\"width\":768}"},
            {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": "UE5HREFUQQ=="}},
        ],
    }));
    assert_eq!(body["messages"][2]["content"][1], json!({"type": "tool_result", "tool_use_id": "toolu_2", "content": "Fehler", "is_error": true}));
    assert_eq!(body["messages"][0], json!({"role": "user", "content": [{"type": "text", "text": "Hallo"}]}));
}

#[test]
fn attached_images_are_sent_as_image_blocks() {
    let image = Block::Image { media_type: "image/jpeg".into(), data: "AAAA".into() };
    let mut request = request();
    request.messages = vec![Message { role: Role::User, content: vec![image, Block::Text { text: "In diesem Stil".into() }] }];
    let content = &body(&request)["messages"][0]["content"];
    assert_eq!(content[0], json!({"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": "AAAA"}}));
    assert_eq!(content[1]["text"], "In diesem Stil");
}
