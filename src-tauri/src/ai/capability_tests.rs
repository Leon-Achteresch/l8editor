use super::*;
use crate::ai::test_server::{body_of, serve};

const SSE: &str = "text/event-stream";

fn check(checks: &ModelChecks, endpoint: &Endpoint) -> Result<ToolSupport, String> {
    tauri::async_runtime::block_on(checks.check(endpoint, "qwen3", false))
}

#[test]
fn a_tool_call_means_the_model_can_use_tools() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, concat!(
        "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"c1\",\"function\":{\"name\":\"get_project\",\"arguments\":\"{}\"}}]},\"finish_reason\":\"tool_calls\"}]}\n\n",
        "data: [DONE]\n\n",
    ), false);
    let checks = ModelChecks::default();
    assert_eq!(check(&checks, &served.endpoint), Ok(ToolSupport::Tools));
    let body = body_of(&served.request.recv().unwrap());
    assert_eq!(body["model"], json!("qwen3"));
    assert_eq!(body["tools"][0]["function"]["name"], json!("get_project"));
    assert_eq!(check(&checks, &served.endpoint), Ok(ToolSupport::Tools));
}

#[test]
fn a_text_answer_means_the_model_cannot_use_tools() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, concat!(
        "data: {\"choices\":[{\"delta\":{\"content\":\"Ich kann das Projekt nicht lesen.\"},\"finish_reason\":\"stop\"}]}\n\n",
        "data: [DONE]\n\n",
    ), false);
    assert_eq!(check(&ModelChecks::default(), &served.endpoint), Ok(ToolSupport::Text));
}

#[test]
fn a_provider_refusing_tools_is_reported_as_rejected() {
    let served = serve(Protocol::OpenAiCompatible, "400 Bad Request", "application/json", "{\"error\":{\"message\":\"qwen3 does not support tools\"}}", false);
    assert_eq!(check(&ModelChecks::default(), &served.endpoint), Ok(ToolSupport::Rejected));
}

#[test]
fn an_unreachable_server_is_an_error_and_not_remembered() {
    let endpoint = Endpoint { label: "Ollama".into(), base_url: "http://127.0.0.1:9/v1".into(), key: None, protocol: Protocol::OpenAiCompatible };
    let checks = ModelChecks::default();
    assert_eq!(check(&checks, &endpoint), Err("Ollama ist nicht erreichbar. Läuft der Server?".into()));
    assert!(checks.0.lock().unwrap().is_empty());
}

#[test]
fn anthropic_profiles_are_not_probed() {
    let endpoint = Endpoint { label: "Anthropic".into(), base_url: "http://127.0.0.1:9/v1".into(), key: None, protocol: Protocol::Anthropic };
    assert_eq!(check(&ModelChecks::default(), &endpoint), Ok(ToolSupport::Tools));
}

#[test]
fn other_client_errors_are_errors_and_not_rejections() {
    let served = serve(Protocol::OpenAiCompatible, "400 Bad Request", "application/json", "{\"error\":{\"message\":\"model qwen3 not found\"}}", false);
    assert_eq!(check(&ModelChecks::default(), &served.endpoint), Err("Test: model qwen3 not found".into()));
}

#[test]
fn a_truncated_answer_decides_nothing() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", SSE, concat!(
        "data: {\"choices\":[{\"delta\":{\"content\":\"Ich denke nach\"},\"finish_reason\":\"length\"}]}\n\n",
        "data: [DONE]\n\n",
    ), false);
    let checks = ModelChecks::default();
    assert!(check(&checks, &served.endpoint).is_err());
    assert!(checks.0.lock().unwrap().is_empty());
}

#[test]
fn a_recheck_probes_again() {
    let first = serve(Protocol::OpenAiCompatible, "200 OK", SSE, "data: {\"choices\":[{\"delta\":{\"content\":\"Nein.\"},\"finish_reason\":\"stop\"}]}\n\n", false);
    let checks = ModelChecks::default();
    assert_eq!(check(&checks, &first.endpoint), Ok(ToolSupport::Text));
    assert!(tauri::async_runtime::block_on(checks.check(&first.endpoint, "qwen3", true)).is_err());
}
