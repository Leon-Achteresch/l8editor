use super::host::StudioHost;
use super::lab::Lab;
use super::turn::rules;
use crate::ai::agent::{AgentTurn, ToolHost, finished_turn, run_turn_by};
use crate::ai::chat::chat;
use crate::ai::cli::{Cli, CliKind, DEFAULT_MODEL, TOO_MANY_CALLS, fake_cli, run_turn_by as run_cli};
use crate::ai::profiles::Protocol;
use crate::ai::provider::{Block, ChatRequest, ChatResponse, Effort, Message, Role, StopReason, StreamEvent};
use crate::ai::requests::{AiRequests, CANCELLED};
use crate::ai::test_server::{body_of, serve_each};
use crate::ai::turn_log::TurnLog;
use serde_json::{Value, json};
use std::time::Duration;

fn say(role: Role, text: &str) -> Message {
    Message { role, content: vec![Block::Text { text: text.into() }] }
}

fn cli(kind: CliKind, scenario: &str) -> Cli {
    Cli { kind, program: fake_cli::program(scenario), relay: fake_cli::relay(), idle: Duration::from_secs(1) }
}

fn blocks(turn: &AgentTurn) -> Vec<&Block> {
    turn.messages.iter().flat_map(|message| &message.content).collect()
}

fn answer(lab: &Lab, kind: CliKind, scenario: &str) -> AgentTurn {
    let history = [say(Role::User, "Mach ein Video")];
    lab.host(async |host| {
        let mut log = TurnLog::new(&|_| {});
        let outcome = run_cli(&rules(&history, &lab.turn), &cli(kind, scenario), host, DEFAULT_MODEL, &history, &mut log).await;
        finished_turn(log, outcome, true)
    })
}

#[test]
fn a_question_ends_the_answer_and_waits() {
    for kind in [CliKind::Codex, CliKind::Claude] {
        let lab = Lab::new();
        let turn = answer(&lab, kind, "studio");
        assert_eq!(turn.error, None);
        assert!(matches!(blocks(&turn).last(), Some(Block::ToolUse { name, .. }) if name == "ask_user"));
        assert_eq!(lab.undo_steps(), 1);
    }
}

#[test]
fn an_endless_answer_stops_after_the_studio_limit() {
    let lab = Lab::new();
    let turn = answer(&lab, CliKind::Codex, "endless");
    assert_eq!(turn.error.as_deref(), Some(TOO_MANY_CALLS));
    let blocks = blocks(&turn);
    let results: Vec<&str> = blocks.iter().filter_map(|block| if let Block::ToolResult { content, .. } = block { Some(content.as_str()) } else { None }).collect();
    assert_eq!(results.len(), 250);
    assert!(!results[200].contains("Noch ") && results[245].contains("Noch 4 Werkzeugaufrufe"));
}

struct Model(Vec<Vec<Block>>, Vec<ChatRequest>);

impl crate::ai::agent::Model for Model {
    async fn respond(&mut self, request: &ChatRequest, _: impl FnMut(StreamEvent) + Send) -> Result<ChatResponse, String> {
        self.1.push(request.clone());
        let content = if self.0.is_empty() { return Err("zu Ende".into()) } else { self.0.remove(0) };
        Ok(ChatResponse { content, stop_reason: StopReason::ToolUse })
    }
}

fn call(id: &str, name: &str, input: Value) -> Block {
    Block::ToolUse { id: id.into(), name: name.into(), input }
}

#[test]
fn a_provider_gets_pictures_effort_and_one_steady_prompt() {
    let mut lab = Lab::new();
    lab.turn.effort = Some(Effort::High);
    lab.comp("Film", 320, 180, 1.0);
    let mut model = Model(vec![vec![call("a", "look", json!({"count": 1}))], vec![call("b", "command_run", json!({"id": "comp.new", "params": {"name": "Neu"}}))], vec![Block::Text { text: "Fertig.".into() }]], Vec::new());
    let history = [say(Role::User, "Los")];
    let turn = lab.host(async |host| {
        let mut log = TurnLog::new(&|_| {});
        let outcome = run_turn_by(&rules(&history, &lab.turn), &mut model, host, "m", &history, &mut log).await;
        finished_turn(log, outcome, true)
    });
    assert_eq!(turn.error, None);
    let requests = &model.1;
    assert_eq!(requests.len(), 3);
    assert!(requests.iter().all(|request| request.system == requests[0].system && request.effort == Some(Effort::High) && request.tool_images));
    assert!(requests[0].system.as_ref().unwrap().contains("Aktueller Stand"));
    assert!(requests[2].messages.iter().flat_map(|message| &message.content).any(|block| matches!(block, Block::ToolResult { image: Some(_), .. })));
}

#[test]
fn stopping_in_the_middle_keeps_what_is_done() {
    let lab = Lab::new();
    let requests = AiRequests::default();
    let history = [say(Role::User, "Los")];
    let turn = lab.host(async |host: &StudioHost| {
        let seen = std::sync::atomic::AtomicUsize::new(0);
        let count = |_| {
            seen.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        };
        let mut log = TurnLog::new(&count);
        let cli = cli(CliKind::Codex, "endless");
        let rules = rules(&history, &lab.turn);
        let outcome = {
            let work = requests.run("a", run_cli(&rules, &cli, host, DEFAULT_MODEL, &history, &mut log));
            let stop = async {
                while seen.load(std::sync::atomic::Ordering::SeqCst) < 7 {
                    tokio::time::sleep(Duration::from_millis(5)).await;
                }
                requests.cancel("a")
            };
            tokio::join!(work, stop).0
        };
        host.run("command_run", &json!({"id": "comp.new", "params": {"name": "Danach"}})).await.unwrap();
        finished_turn(log, outcome, true)
    });
    assert_eq!(turn.error.as_deref(), Some(CANCELLED));
    let blocks = blocks(&turn);
    let (calls, results) = (blocks.iter().filter(|block| matches!(block, Block::ToolUse { .. })).count(), blocks.iter().filter(|block| matches!(block, Block::ToolResult { .. })).count());
    assert_eq!(calls, results);
}

fn request(model: &str, effort: Option<Effort>) -> ChatRequest {
    let picture = Block::ToolResult { tool_use_id: "a".into(), content: "Bogen".into(), is_error: false, image: Some("QUJD".into()) };
    let messages = vec![say(Role::User, "Sieh hin"), Message { role: Role::Assistant, content: vec![call("a", "look", json!({}))] }, Message { role: Role::User, content: vec![picture] }];
    ChatRequest { model: model.into(), system: None, messages, tools: vec![], max_tokens: 100, single_tool_call: false, effort, tool_images: true }
}

#[test]
fn a_model_without_effort_answers_anyway() {
    let refused = "{\"error\":{\"message\":\"'reasoning_effort' is not supported\"}}";
    let done = "data: {\"choices\":[{\"delta\":{\"content\":\"Gut\"},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n";
    let answered = ("200 OK", "text/event-stream", done);
    let served = serve_each(Protocol::OpenAiCompatible, vec![("400 Bad Request", "application/json", refused), answered, answered], false);
    tauri::async_runtime::block_on(async {
        for _ in 0..2 {
            let response = chat(&served.endpoint, &request("ohne-aufwand", Some(Effort::Low)), |_| {}).await.unwrap();
            assert_eq!(response.content, [Block::Text { text: "Gut".into() }]);
        }
    });
    let bodies: Vec<Value> = (0..3).map(|_| body_of(&served.request.recv().unwrap())).collect();
    assert_eq!(bodies[0]["reasoning_effort"], "low");
    assert!(bodies[1].get("reasoning_effort").is_none() && bodies[2].get("reasoning_effort").is_none());
    let sent = bodies[0]["messages"].to_string();
    assert!(sent.contains("data:image/png;base64,QUJD") && !sent.contains("nicht übermittelt"), "{sent}");
}
