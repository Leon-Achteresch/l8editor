use super::*;
use serde_json::json;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::mpsc;

fn serve_once(status: &'static str, body: &'static str) -> (String, mpsc::Receiver<String>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/v1/messages", listener.local_addr().unwrap());
    let (sent, received) = mpsc::channel();
    std::thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let mut reader = BufReader::new(stream.try_clone().unwrap());
        let mut head = String::new();
        let mut length = 0;
        loop {
            let mut line = String::new();
            reader.read_line(&mut line).unwrap();
            if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                length = value.trim().parse().unwrap();
            }
            head.push_str(&line);
            if line == "\r\n" {
                break;
            }
        }
        let mut payload = vec![0; length];
        reader.read_exact(&mut payload).unwrap();
        sent.send(head + &String::from_utf8(payload).unwrap()).unwrap();
        let mut stream = stream;
        write!(stream, "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len()).unwrap();
    });
    (url, received)
}

#[test]
fn sends_the_key_from_rust_and_returns_the_content_blocks() {
    let (url, request) = serve_once("200 OK", r#"{"content":[{"type":"text","text":"Hallo"}]}"#);
    let content = tauri::async_runtime::block_on(send(&url, "sk-ant-test", &json!({"messages": []}))).unwrap();
    assert_eq!(content, json!([{"type": "text", "text": "Hallo"}]));
    let request = request.recv().unwrap().to_ascii_lowercase();
    assert!(request.contains("x-api-key: sk-ant-test"));
    assert!(request.contains("anthropic-version: 2023-06-01"));
}

#[test]
fn maps_error_responses_to_messages() {
    let (url, _request) = serve_once("401 Unauthorized", r#"{"error":{"message":"invalid x-api-key"}}"#);
    let error = tauri::async_runtime::block_on(send(&url, "sk-ant-bad", &json!({}))).unwrap_err();
    assert_eq!(error, "Der API-Key ist ungültig.");
    let (url, _request) = serve_once("400 Bad Request", r#"{"error":{"message":"bad model"}}"#);
    let error = tauri::async_runtime::block_on(send(&url, "sk-ant-bad", &json!({}))).unwrap_err();
    assert_eq!(error, "Anthropic: bad model");
}

#[test]
fn cancelling_ends_a_running_request_and_frees_its_id() {
    let requests = AiRequests::default();
    let result = tauri::async_runtime::block_on(async {
        let work = requests.run("chat-1", std::future::pending::<Result<(), String>>());
        let cancel = async {
            tokio::task::yield_now().await;
            assert!(requests.cancel("chat-1"));
        };
        tokio::join!(work, cancel).0
    });
    assert_eq!(result, Err(CANCELLED.to_string()));
    assert!(!requests.cancel("chat-1"));
    let again = tauri::async_runtime::block_on(requests.run("chat-1", async { Ok(1) }));
    assert_eq!(again, Ok(1));
}
