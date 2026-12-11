use super::*;
use crate::l8engine::Engine;
use crate::mcp::config::McpMode;
use crate::mcp::endpoint::start;
use crate::mcp::test_ui::TestUi;
use std::io::Cursor;

#[derive(Clone, Default)]
struct Captured(Arc<Mutex<Vec<u8>>>);

impl Write for Captured {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl Captured {
    fn replies(&self) -> Vec<Value> {
        let bytes = self.0.lock().unwrap().clone();
        String::from_utf8(bytes).unwrap().lines().map(|line| serde_json::from_str(line).unwrap()).collect()
    }
}

fn session(messages: &[Value]) -> Cursor<Vec<u8>> {
    Cursor::new(messages.iter().map(|message| format!("{message}\n")).collect::<String>().into_bytes())
}

fn relayed(dir: &Path, messages: &[Value]) -> Vec<Value> {
    let output = Captured::default();
    relay(dir, session(messages), output.clone()).unwrap();
    output.replies()
}

#[test]
fn a_client_initializes_lists_and_calls_tools_through_the_running_app() {
    let dir = tempfile::tempdir().unwrap();
    let engine = Engine::start().unwrap();
    let _running = start(dir.path(), engine.clone(), TestUi::default(), McpMode::Edit).unwrap();
    let replies = relayed(dir.path(), &[
        json!({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}}),
        json!({"jsonrpc": "2.0", "method": "notifications/initialized"}),
        json!({"jsonrpc": "2.0", "id": 2, "method": "tools/list"}),
        json!({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "command_run", "arguments": {"id": "comp.new", "params": {"name": "Relayed", "width": 64, "height": 36}}}}),
    ]);
    let ids: Vec<&Value> = replies.iter().map(|reply| &reply["id"]).collect();
    assert_eq!(ids, [&json!(1), &json!(2), &json!(3)]);
    assert_eq!(replies[0]["result"]["protocolVersion"], "2025-06-18");
    assert!(replies[1]["result"]["tools"].as_array().unwrap().iter().any(|tool| tool["name"] == "command_run"));
    assert_eq!(replies[2]["result"]["isError"], false);
    assert!(engine.call("project.summary".into(), json!({})).unwrap().to_string().contains("Relayed"));
}

#[test]
fn without_a_running_endpoint_every_request_gets_the_disabled_error() {
    let dir = tempfile::tempdir().unwrap();
    let replies = relayed(dir.path(), &[
        json!({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}),
        json!({"jsonrpc": "2.0", "method": "notifications/initialized"}),
        json!({"jsonrpc": "2.0", "id": "two", "method": "tools/list"}),
    ]);
    assert_eq!(replies.len(), 2);
    assert_eq!(replies[1]["id"], "two");
    assert!(replies.iter().all(|reply| reply["error"]["code"] == -32002 && reply["error"]["message"] == DISABLED));
}

#[test]
fn a_switched_off_endpoint_answers_with_the_disabled_error() {
    let dir = tempfile::tempdir().unwrap();
    drop(start(dir.path(), Engine::start().unwrap(), TestUi::default(), McpMode::Edit).unwrap());
    let replies = relayed(dir.path(), &[json!({"jsonrpc": "2.0", "id": 1, "method": "ping"})]);
    assert_eq!(replies[0]["error"]["message"], DISABLED);
}

#[test]
fn a_stale_endpoint_file_with_a_wrong_token_answers_with_the_disabled_error() {
    let dir = tempfile::tempdir().unwrap();
    let running = start(dir.path(), Engine::start().unwrap(), TestUi::default(), McpMode::Edit).unwrap();
    let mut file = config::read_endpoint(dir.path()).unwrap();
    file.token = "stale".into();
    config::write_endpoint(dir.path(), &file).unwrap();
    let replies = relayed(dir.path(), &[
        json!({"jsonrpc": "2.0", "id": 1, "method": "ping"}),
        json!({"jsonrpc": "2.0", "id": 2, "method": "ping"}),
    ]);
    drop(running);
    assert_eq!(replies.len(), 2);
    assert!(replies.iter().all(|reply| reply["error"]["message"] == DISABLED), "{replies:?}");
}

#[test]
fn a_broken_input_still_delivers_replies_already_requested() {
    let dir = tempfile::tempdir().unwrap();
    let _running = start(dir.path(), Engine::start().unwrap(), TestUi::default(), McpMode::Edit).unwrap();
    let mut bytes = format!("{}\n", json!({"jsonrpc": "2.0", "id": 1, "method": "ping"})).into_bytes();
    bytes.extend_from_slice(b"\xff\xfe\n");
    let output = Captured::default();
    assert!(relay(dir.path(), Cursor::new(bytes), output.clone()).is_err());
    assert_eq!(output.replies()[0]["id"], 1);
}
