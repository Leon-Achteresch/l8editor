use super::*;
use crate::ai::profiles::Protocol;
use crate::ai::provider::Tool;
use crate::ai::requests::{AiRequests, CANCELLED};
use crate::ai::test_server::{body_of, serve};

const SSE: &str = "text/event-stream";

fn request() -> ChatRequest {
    ChatRequest {
        model: "qwen3".into(),
        system: Some("Sei knapp.".into()),
        messages: vec![
            Message { role: Role::User, content: vec![Block::Text { text: "Ebene 2?".into() }] },
            Message {
                role: Role::Assistant,
                content: vec![Block::ToolUse { id: "call_a".into(), name: "get_layer".into(), input: json!({"layer": 2}) }],
            },
            Message {
                role: Role::User,
                content: vec![Block::ToolResult { tool_use_id: "call_a".into(), content: "{\"name\":\"Titel\"}".into(), is_error: false, image: None }],
            },
        ],
        tools: vec![Tool { name: "get_layer".into(), description: "Ebene lesen".into(), input_schema: json!({"type": "object"}) }],
        max_tokens: 1024,
        single_tool_call: false,
    }
}

fn run(endpoint: &Endpoint) -> (Result<ChatResponse, String>, Vec<StreamEvent>) {
    let mut events = Vec::new();
    let result = tauri::async_runtime::block_on(chat(endpoint, &request(), |event| events.push(event)));
    (result, events)
}

#[test]
fn streams_text_and_converts_the_conversation() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, concat!(
        "data: {\"choices\":[{\"delta\":{\"role\":\"assistant\",\"content\":\"Die Ebene \"}}]}\n\n",
        "data: {\"choices\":[{\"delta\":{\"content\":\"heißt Titel.\"},\"finish_reason\":\"stop\"}]}\n\n",
        "data: [DONE]\n\n",
    ), false);
    let (result, events) = run(&served.endpoint);
    let response = result.unwrap();
    assert_eq!(response.content, vec![Block::Text { text: "Die Ebene heißt Titel.".into() }]);
    assert_eq!(response.stop_reason, StopReason::EndTurn);
    assert_eq!(events.len(), 2);
    let sent = served.request.recv().unwrap();
    assert!(sent.to_ascii_lowercase().contains("authorization: bearer sk-test-key-1234"));
    let body = body_of(&sent);
    let roles: Vec<&str> = body["messages"].as_array().unwrap().iter().map(|m| m["role"].as_str().unwrap()).collect();
    assert_eq!(roles, ["system", "user", "assistant", "tool"]);
    assert_eq!(body["messages"][2]["tool_calls"][0]["function"]["arguments"], json!("{\"layer\":2}"));
    assert_eq!(body["messages"][3]["tool_call_id"], json!("call_a"));
    assert_eq!(body["tools"][0]["function"]["name"], json!("get_layer"));
    assert!(body.get("parallel_tool_calls").is_none());
}

#[test]
fn assembles_streamed_tool_calls() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, concat!(
        "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_1\",\"function\":{\"name\":\"set_property\",\"arguments\":\"{\\\"layer\\\":1,\"}}]}}]}\n\n",
        "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"\\\"value\\\":50}\"}}]}}]}\n\n",
        "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":1,\"function\":{\"name\":\"undo\",\"arguments\":\"\"}}]},\"finish_reason\":\"tool_calls\"}]}\n\n",
        "data: [DONE]\n\n",
    ), false);
    let (result, events) = run(&served.endpoint);
    let response = result.unwrap();
    assert_eq!(response.stop_reason, StopReason::ToolUse);
    let [first, Block::ToolUse { id, name, input }] = response.content.as_slice() else { panic!("{:?}", response.content) };
    assert_eq!(first, &Block::ToolUse { id: "call_1".into(), name: "set_property".into(), input: json!({"layer": 1, "value": 50}) });
    assert_eq!((name.as_str(), input), ("undo", &json!({})));
    assert!(!id.is_empty() && id != "call_1");
    assert_eq!(events, vec![StreamEvent::ToolUse { name: "set_property".into() }, StreamEvent::ToolUse { name: "undo".into() }]);
}

#[test]
fn maps_error_responses_and_stream_errors() {
    let served = serve(Protocol::OpenAiCompatible, "404 Not Found", "application/json", r#"{"error":{"message":"model not found"}}"#, false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Test: model not found");
    let served = serve(Protocol::OpenAiCompatible, "401 Unauthorized", "application/json", "{}", false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Der API-Key ist ungültig.");
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, "data: {\"error\":{\"message\":\"out of memory\"}}\n\n", false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Test: out of memory");
}

#[test]
fn a_too_long_conversation_is_named() {
    let served = serve(Protocol::OpenAiCompatible, "400 Bad Request", "application/json", r#"{"error":{"message":"This model's maximum context length is 8192 tokens.","code":"context_length_exceeded"}}"#, false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Das Gespräch ist zu lang für dieses Modell.");
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, "data: {\"error\":\"the request exceeds the available context length\"}\n\n", false);
    assert_eq!(run(&served.endpoint).0.unwrap_err(), "Das Gespräch ist zu lang für dieses Modell.");
}

#[test]
fn an_unreachable_server_is_named() {
    let endpoint = Endpoint { label: "Ollama".into(), base_url: "http://127.0.0.1:9/v1".into(), key: None, protocol: Protocol::OpenAiCompatible };
    assert_eq!(run(&endpoint).0.unwrap_err(), "Ollama ist nicht erreichbar. Läuft der Server?");
}

#[test]
fn a_cancelled_stream_ends_at_once() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, "", true);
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
    let served = serve(Protocol::OpenAiCompatible, "200 OK", "application/json", r#"{"object":"list","data":[{"id":"qwen3"},{"id":"llama3.2"}]}"#, false);
    let models = tauri::async_runtime::block_on(models(&served.endpoint)).unwrap();
    assert_eq!(models, vec!["qwen3", "llama3.2"]);
}

#[test]
fn sends_only_the_image_info_with_a_hint() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, "data: {\"choices\":[{\"delta\":{\"content\":\"Gut.\"},\"finish_reason\":\"stop\"}]}\n\n", false);
    let mut request = request();
    request.messages[2].content = vec![Block::ToolResult { tool_use_id: "call_a".into(), content: "{\"width\":768}".into(), is_error: false, image: Some("UE5HREFUQQ==".into()) }];
    tauri::async_runtime::block_on(chat(&served.endpoint, &request, |_| {})).unwrap();

    let sent = served.request.recv().unwrap();
    assert!(!sent.contains("UE5HREFUQQ=="));
    let body = body_of(&sent);
    assert_eq!(body["messages"][3], json!({"role": "tool", "tool_call_id": "call_a", "content": "{\"width\":768}\n(Bild nicht übermittelt)"}));
}

#[test]
fn attached_images_are_sent_as_data_urls_next_to_the_text() {
    let image = Block::Image { media_type: "image/jpeg".into(), data: "AAAA".into() };
    let mut request = request();
    request.messages = vec![Message { role: Role::User, content: vec![image, Block::Text { text: "In diesem Stil".into() }] }];
    let content = &body(&request)["messages"][1]["content"];
    assert_eq!(content[0], json!({"type": "text", "text": "In diesem Stil"}));
    assert_eq!(content[1], json!({"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,AAAA"}}));
}
