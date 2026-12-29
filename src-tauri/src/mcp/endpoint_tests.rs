use super::*;
use crate::agent_tools::Tier;
use crate::mcp::audit::{AuditEntry, Outcome, audit_path};
use crate::mcp::session::{DECLINED, READ_ONLY};
use crate::mcp::test_ui::TestUi;
use serde_json::json;
use std::io::{BufRead, BufReader as StdReader, Write};
use std::net::TcpStream as StdStream;

const READ_WAIT: Duration = Duration::from_secs(20);

struct Client {
    reader: StdReader<StdStream>,
    writer: StdStream,
}

impl Client {
    fn connect(dir: &Path, token: &str) -> Client {
        let file = config::read_endpoint(dir).expect("endpoint file");
        let stream = StdStream::connect((Ipv4Addr::LOCALHOST, file.port)).unwrap();
        stream.set_read_timeout(Some(READ_WAIT)).unwrap();
        let mut client = Client { reader: StdReader::new(stream.try_clone().unwrap()), writer: stream };
        client.send_line(token);
        client
    }

    fn send_line(&mut self, line: &str) {
        let _ = writeln!(self.writer, "{line}");
    }

    fn reply(&mut self) -> Option<Value> {
        let mut line = String::new();
        match self.reader.read_line(&mut line) {
            Ok(0) | Err(_) => None,
            Ok(_) => Some(serde_json::from_str(&line).unwrap()),
        }
    }

    fn closed(&mut self) -> bool {
        let mut line = String::new();
        loop {
            line.clear();
            match self.reader.read_line(&mut line) {
                Ok(0) => return true,
                Ok(_) => continue,
                Err(_) => return false,
            }
        }
    }

    fn request(&mut self, id: u64, method: &str, params: Value) -> Value {
        self.send_line(&json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params}).to_string());
        self.reply().expect("reply")
    }

    fn call(&mut self, id: u64, name: &str, arguments: Value) -> Value {
        self.request(id, "tools/call", json!({"name": name, "arguments": arguments}))["result"].clone()
    }
}

fn saved_engine(dir: &Path) -> Engine {
    let engine = Engine::start().unwrap();
    engine.call("file.saveAs".into(), json!({"path": dir.join("project.ecproj").to_string_lossy()})).unwrap();
    engine
}

fn token(dir: &Path) -> String {
    config::read_endpoint(dir).unwrap().token
}

fn text(result: &Value) -> &str {
    result["content"][0]["text"].as_str().unwrap_or_default()
}

fn audit(dir: &Path) -> Vec<AuditEntry> {
    std::fs::read_to_string(audit_path(dir))
        .unwrap_or_default()
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect()
}

fn started(dir: &Path, ui: TestUi, mode: McpMode) -> Running {
    start(dir, Engine::start().unwrap(), ui, mode).unwrap()
}

#[test]
fn the_switch_is_off_after_installation() {
    let dir = tempfile::tempdir().unwrap();
    let settings = config::load_settings(dir.path());
    assert!(!settings.enabled);
    let endpoint = McpEndpoint::default();
    endpoint.apply(dir.path(), &settings, &Engine::start().unwrap(), TestUi::default).unwrap();
    assert!(config::read_endpoint(dir.path()).is_none());
}

#[test]
fn switching_off_closes_the_endpoint_and_removes_its_file() {
    let dir = tempfile::tempdir().unwrap();
    let endpoint = McpEndpoint::default();
    let engine = Engine::start().unwrap();
    let on = McpSettings { enabled: true, mode: McpMode::Edit };
    endpoint.apply(dir.path(), &on, &engine, TestUi::default).unwrap();
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    assert!(client.request(1, "ping", json!({})).get("result").is_some());
    let port = config::read_endpoint(dir.path()).unwrap().port;
    endpoint.apply(dir.path(), &McpSettings { enabled: false, ..on }, &engine, TestUi::default).unwrap();
    assert!(config::read_endpoint(dir.path()).is_none());
    assert!(client.closed());
    let refuses = || StdStream::connect((Ipv4Addr::LOCALHOST, port)).is_err();
    assert!((0..100).any(|_| refuses() || { std::thread::sleep(Duration::from_millis(20)); false }));
}

#[test]
fn each_start_writes_a_private_file_with_a_fresh_token() {
    let dir = tempfile::tempdir().unwrap();
    let first = {
        let _running = started(dir.path(), TestUi::default(), McpMode::Edit);
        token(dir.path())
    };
    let running = started(dir.path(), TestUi::default(), McpMode::Edit);
    let second = token(dir.path());
    assert_eq!(second.len(), 64);
    assert_ne!(first, second);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mode = std::fs::metadata(config::endpoint_path(dir.path())).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
    }
    drop(running);
}

#[test]
fn a_wrong_token_is_disconnected_without_an_answer() {
    let dir = tempfile::tempdir().unwrap();
    let _running = started(dir.path(), TestUi::default(), McpMode::Edit);
    let mut client = Client::connect(dir.path(), "wrong");
    client.send_line(&json!({"jsonrpc": "2.0", "id": 1, "method": "ping"}).to_string());
    assert!(client.reply().is_none());
}

#[test]
fn the_right_token_serves_initialize_and_lists_only_app_tools() {
    let dir = tempfile::tempdir().unwrap();
    let _running = started(dir.path(), TestUi::default(), McpMode::Edit);
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let init = client.request(1, "initialize", json!({"protocolVersion": "2025-06-18"}));
    assert_eq!(init["result"]["protocolVersion"], "2025-06-18");
    let tools = client.request(2, "tools/list", json!({}));
    let names: Vec<&str> = tools["result"]["tools"].as_array().unwrap().iter().filter_map(|tool| tool["name"].as_str()).collect();
    assert!(names.contains(&"get_project") && names.contains(&"command_run") && names.contains(&"save_project"));
    assert!(!names.iter().any(|name| name.starts_with("ui_") || *name == "control"));
}

#[test]
fn read_only_mode_lists_and_runs_only_reading_tools() {
    let dir = tempfile::tempdir().unwrap();
    let ui = TestUi::default();
    let changes = ui.changes.clone();
    let _running = started(dir.path(), ui, McpMode::Read);
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let tools = client.request(1, "tools/list", json!({}));
    assert!(tools["result"]["tools"].as_array().unwrap().iter().all(|tool| tool["name"] != "command_run"));
    let refused = client.call(2, "command_run", json!({"id": "comp.new", "params": {"width": 64, "height": 36}}));
    assert_eq!(refused["isError"], true);
    assert_eq!(text(&refused), READ_ONLY);
    let read = client.call(3, "get_project", json!({}));
    assert_eq!(read["isError"], false);
    assert_eq!(text(&client.call(4, "history", json!({"goto": 0}))), READ_ONLY);
    assert_eq!(client.call(5, "history", json!({}))["isError"], false);
    assert_eq!(changes.load(Ordering::Relaxed), 0);
    let outcomes: Vec<Outcome> = audit(dir.path()).iter().map(|entry| entry.outcome).collect();
    assert_eq!(outcomes, [Outcome::ReadOnly, Outcome::Ok, Outcome::ReadOnly, Outcome::Ok]);
}

#[test]
fn a_declined_confirmation_does_not_run_the_tool() {
    let dir = tempfile::tempdir().unwrap();
    let ui = TestUi::default();
    let asked = ui.asked.clone();
    let _running = start(dir.path(), saved_engine(dir.path()), ui, McpMode::Edit).unwrap();
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let target = dir.path().join("saved.ecproj");
    let result = client.call(1, "save_project", json!({"path": target.to_string_lossy()}));
    assert_eq!(result["isError"], true);
    assert_eq!(text(&result), DECLINED);
    assert_eq!(asked.load(Ordering::Relaxed), 1);
    assert!(!target.exists());
    let entry = &audit(dir.path())[0];
    assert_eq!((entry.tool.as_str(), entry.tier, entry.outcome), ("save_project", Some(Tier::Confirm), Outcome::Declined));
}

#[test]
fn an_edit_runs_in_the_live_session_and_is_audited_without_content() {
    let dir = tempfile::tempdir().unwrap();
    let ui = TestUi::default();
    let changes = ui.changes.clone();
    let engine = Engine::start().unwrap();
    let _running = start(dir.path(), engine.clone(), ui, McpMode::Edit).unwrap();
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let result = client.call(1, "command_run", json!({"id": "comp.new", "params": {"name": "SecretComp", "width": 64, "height": 36}}));
    assert_eq!(result["isError"], false);
    assert_eq!(changes.load(Ordering::Relaxed), 1);
    assert!(engine.call("project.summary".into(), json!({})).unwrap().to_string().contains("SecretComp"));
    let log = std::fs::read_to_string(audit_path(dir.path())).unwrap();
    assert!(!log.contains("SecretComp"));
    let entry = &audit(dir.path())[0];
    assert_eq!((entry.tool.as_str(), entry.tier, entry.outcome), ("command_run", Some(Tier::Edit), Outcome::Ok));
    assert!(entry.time > 0);
}

#[test]
fn blocked_tools_are_refused_and_audited() {
    let dir = tempfile::tempdir().unwrap();
    let _running = started(dir.path(), TestUi::default(), McpMode::Edit);
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let result = client.call(1, "ui_click", json!({}));
    assert_eq!(result["isError"], true);
    assert_eq!(audit(dir.path())[0].outcome, Outcome::Unavailable);
}

#[test]
fn switching_to_read_only_during_a_confirmation_refuses_the_approved_call() {
    let dir = tempfile::tempdir().unwrap();
    let ui = TestUi { approve: true, ..TestUi::default() };
    let while_asking = ui.while_asking.clone();
    let running = start(dir.path(), saved_engine(dir.path()), ui, McpMode::Edit).unwrap();
    while_asking.lock().unwrap().replace(running.read_only.clone());
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let target = dir.path().join("saved.ecproj");
    let result = client.call(1, "save_project", json!({"path": target.to_string_lossy()}));
    assert_eq!(text(&result), READ_ONLY);
    assert!(!target.exists());
    assert_eq!(audit(dir.path())[0].outcome, Outcome::ReadOnly);
}

#[test]
fn without_pro_edits_are_refused_with_the_purchase_hint_and_reading_stays_free() {
    let dir = tempfile::tempdir().unwrap();
    let ui = TestUi { approve: true, locked: Some(crate::license::MCP_LOCKED), ..TestUi::default() };
    let (asked, changes) = (ui.asked.clone(), ui.changes.clone());
    let engine = Engine::start().unwrap();
    let _running = start(dir.path(), engine.clone(), ui, McpMode::Edit).unwrap();
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let edit = client.call(1, "command_run", json!({"id": "comp.new", "params": {"name": "Gesperrt", "width": 64, "height": 36}}));
    assert_eq!((edit["isError"].as_bool(), text(&edit)), (Some(true), crate::license::MCP_LOCKED));
    assert!(text(&edit).contains("Einstellungen → Lizenz"));
    let confirm = client.call(2, "save_project", json!({"path": dir.path().join("p.ecproj").to_string_lossy()}));
    assert_eq!(text(&confirm), crate::license::MCP_LOCKED);
    let read = client.call(3, "get_project", json!({}));
    assert_eq!(read["isError"], false);
    assert_eq!((asked.load(Ordering::Relaxed), changes.load(Ordering::Relaxed)), (0, 0));
    assert!(!engine.call("project.summary".into(), json!({})).unwrap().to_string().contains("Gesperrt"));
    let outcomes: Vec<Outcome> = audit(dir.path()).iter().map(|entry| entry.outcome).collect();
    assert_eq!(outcomes, [Outcome::Locked, Outcome::Locked, Outcome::Ok]);
}

fn undo_labels(engine: &Engine) -> Vec<String> {
    serde_json::from_value(engine.call("project.summary".into(), json!({})).unwrap()["undo"].clone()).unwrap()
}

fn items(engine: &Engine) -> usize {
    engine.call("project.summary".into(), json!({})).unwrap()["items"].as_array().unwrap().len()
}

fn add_comp(client: &mut Client) {
    let made = client.call(1, "command_run", json!({"id": "comp.new", "params": {"width": 16, "height": 16}}));
    assert_eq!(made["isError"], false, "{made}");
}

#[test]
fn changes_a_program_makes_in_a_row_are_one_undo_step_of_its_own() {
    let dir = tempfile::tempdir().unwrap();
    let engine = Engine::start().unwrap();
    let _running = start(dir.path(), engine.clone(), TestUi::default(), McpMode::Edit).unwrap();
    let user = |command: &str| engine.call(command.into(), json!({})).unwrap();
    let new_comp = || engine.call("comp.new".into(), json!({"width": 16, "height": 16})).unwrap();
    new_comp();
    let own = undo_labels(&engine);

    let mut first = Client::connect(dir.path(), &token(dir.path()));
    (0..3).for_each(|_| add_comp(&mut first));
    assert_eq!(undo_labels(&engine), [own.clone(), vec!["MCP".into()]].concat());
    user("edit.undo");
    assert_eq!(items(&engine), 1);
    user("edit.redo");
    add_comp(&mut first);
    assert_eq!((items(&engine), undo_labels(&engine).len()), (5, own.len() + 1));

    new_comp();
    add_comp(&mut first);
    let mut second = Client::connect(dir.path(), &token(dir.path()));
    add_comp(&mut second);
    assert_eq!(undo_labels(&engine)[own.len()..], ["MCP".to_string(), own[0].clone(), "MCP".into()]);
    for left in [6, 5, 1, 0] {
        user("edit.undo");
        assert_eq!(items(&engine), left);
    }
}

#[test]
fn a_program_takes_back_its_own_changes_but_never_a_step_of_the_user() {
    let dir = tempfile::tempdir().unwrap();
    let engine = Engine::start().unwrap();
    let _running = start(dir.path(), engine.clone(), TestUi::default(), McpMode::Edit).unwrap();
    engine.call("comp.new".into(), json!({"width": 16, "height": 16})).unwrap();
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    (0..2).for_each(|_| add_comp(&mut client));
    for (tool, left) in [("undo", 2), ("undo", 1), ("redo", 2), ("undo", 1)] {
        assert_eq!(client.call(1, tool, json!({}))["isError"], false);
        assert_eq!(items(&engine), left, "{tool}");
    }
    let refused = client.call(1, "undo", json!({}));
    assert_eq!((&refused["isError"], text(&refused)), (&json!(true), crate::agent_wait::NOT_YOURS));
    assert_eq!((items(&engine), undo_labels(&engine).len()), (1, 1));
    for left in [2, 3] {
        assert_eq!(client.call(1, "redo", json!({}))["isError"], false);
        assert_eq!(items(&engine), left);
    }
}

#[test]
fn changes_over_many_connections_are_one_step_too() {
    let dir = tempfile::tempdir().unwrap();
    let engine = Engine::start().unwrap();
    let _running = start(dir.path(), engine.clone(), TestUi::default(), McpMode::Edit).unwrap();
    engine.call("comp.new".into(), json!({"width": 16, "height": 16})).unwrap();
    engine.call("layer.newSolid".into(), json!({})).unwrap();
    let own = undo_labels(&engine);
    for n in 0..40 {
        let mut client = Client::connect(dir.path(), &token(dir.path()));
        let made = client.call(1, "command_run", json!({"id": "project.setProjectComment", "params": {"comment": n.to_string()}}));
        assert_eq!(made["isError"], false, "{made}");
    }
    assert_eq!(undo_labels(&engine), [own, vec!["MCP".into()]].concat());
}

#[test]
fn many_small_changes_of_a_program_never_push_out_the_steps_of_the_user() {
    let dir = tempfile::tempdir().unwrap();
    let engine = Engine::start().unwrap();
    let _running = start(dir.path(), engine.clone(), TestUi::default(), McpMode::Edit).unwrap();
    let layer = {
        engine.call("comp.new".into(), json!({"width": 16, "height": 16})).unwrap();
        engine.call("layer.newSolid".into(), json!({})).unwrap()["layer"].clone()
    };
    let opacity = |value: u32| json!({"layer": layer, "path": "transform/opacity", "value": value, "merge": "drag"});
    engine.call("prop.set".into(), opacity(70)).unwrap();
    let own = undo_labels(&engine);

    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let steps: Vec<Value> = std::iter::once(json!({"id": "prop.set", "params": opacity(20)}))
        .chain((0..80).map(|n| json!({"id": "project.setProjectComment", "params": {"comment": n.to_string()}})))
        .collect();
    for part in steps.chunks(41) {
        assert_eq!(client.call(1, "command_batch", json!({"steps": part}))["isError"], false);
    }
    assert_eq!(undo_labels(&engine), [own, vec!["MCP".into()]].concat());
    let shown = || engine.call("prop.get".into(), json!({"layer": layer, "path": "transform/opacity"})).unwrap()["value"].as_f64();
    assert_eq!(shown(), Some(20.0));
    engine.call("edit.undo".into(), json!({})).unwrap();
    assert_eq!(shown(), Some(70.0));
    (0..3).for_each(|_| drop(engine.call("edit.undo".into(), json!({})).unwrap()));
    assert_eq!(items(&engine), 0);
}

#[test]
fn a_program_can_cancel_its_own_waiting_analysis_and_keeps_its_later_requests() {
    let dir = tempfile::tempdir().unwrap();
    let engine = Engine::start().unwrap();
    let _running = start(dir.path(), engine.clone(), TestUi::default(), McpMode::Edit).unwrap();
    engine.call("comp.new".into(), json!({"width": 640, "height": 360, "duration": 120, "frameRate": 60})).unwrap();
    let layer = engine.call("layer.newSolid".into(), json!({})).unwrap()["layer"].clone();
    let mut client = Client::connect(dir.path(), &token(dir.path()));
    let before = items(&engine);
    let analyse = json!({"name": "command_run", "arguments": {"id": "layer.sceneEditDetection", "params": {"layer": layer, "mode": "detect", "wait": true}}});
    client.send_line(&json!({"jsonrpc": "2.0", "id": 7, "method": "tools/call", "params": analyse}).to_string());
    client.send_line(&json!({"jsonrpc": "2.0", "id": 8, "method": "ping"}).to_string());
    let edit = json!({"name": "command_run", "arguments": {"id": "comp.new", "params": {"width": 16, "height": 16}}});
    client.send_line(&json!({"jsonrpc": "2.0", "id": 9, "method": "tools/call", "params": edit}).to_string());
    client.send_line(&json!({"jsonrpc": "2.0", "method": "notifications/cancelled", "params": {"requestId": 9}}).to_string());
    client.send_line(&json!({"jsonrpc": "2.0", "method": "notifications/cancelled", "params": {"requestId": 99}}).to_string());
    std::thread::sleep(Duration::from_millis(200));
    assert_eq!(engine.call("jobs.list".into(), json!({})).unwrap()["running"].as_array().map(Vec::len), Some(1));
    client.send_line(&json!({"jsonrpc": "2.0", "method": "notifications/cancelled", "params": {"requestId": 7}}).to_string());
    let stopped = client.reply().unwrap();
    assert_eq!((&stopped["id"], text(&stopped["result"])), (&json!(7), crate::agent_wait::STOPPED));
    assert_eq!(client.reply().unwrap()["id"], 8);
    assert_eq!((client.request(10, "ping", json!({}))["id"].clone(), items(&engine)), (json!(10), before));
    assert_eq!(engine.call("jobs.list".into(), json!({})).unwrap()["finished"][0]["status"], "cancelled");
    assert_eq!(audit(dir.path()).iter().map(|entry| entry.outcome).collect::<Vec<_>>(), [Outcome::Failed]);
}
