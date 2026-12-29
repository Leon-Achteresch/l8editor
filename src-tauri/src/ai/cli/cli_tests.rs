use super::*;
use crate::ai::agent::{AgentTurn, EngineTools, ToolOutput, finished_turn};
use crate::undo_run::{ANSWER_LABEL, UndoRun};
use crate::ai::chat_tools::{DRAFT_ISSUE_TOOL, ENGINE_TOOLS};
use crate::ai::glossary::EXPLAIN_TERM_TOOL;
use crate::ai::guide::SHOW_STEPS_TOOL;
use crate::ai::provider::Role;
use crate::ai::requests::{AiRequests, CANCELLED};
use crate::ai::turn_log::TurnEvent;
use crate::confirm::{ConfirmRequest, Confirmations};
use crate::l8engine::Engine;
use l8engine_automation::tools::Reply;
use serde_json::{Value, json};
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

const BOTH: [CliKind; 2] = [CliKind::Codex, CliKind::Claude];

fn fake(kind: CliKind, scenario: &str) -> Cli {
    Cli { kind, program: fake_cli::program(scenario), relay: fake_cli::relay(), idle: Duration::from_secs(20) }
}

fn block_on<T>(future: impl Future<Output = T>) -> T {
    tauri::async_runtime::block_on(future)
}

fn user(text: &str) -> Vec<Message> {
    vec![Message { role: Role::User, content: vec![Block::Text { text: text.into() }] }]
}

#[derive(Default)]
struct Calls(AtomicUsize);

impl ToolHost for Calls {
    async fn run(&self, name: &str, _: &Value) -> Result<ToolOutput, String> {
        self.0.fetch_add(1, Ordering::SeqCst);
        Ok(format!("{{\"ran\":\"{name}\"}}").into())
    }
}

fn answer(cli: &Cli, host: &impl ToolHost, text: &str) -> AgentTurn {
    let mut log = TurnLog::new(&|_| {});
    let outcome = block_on(run_turn(cli, host, DEFAULT_MODEL, &user(text), &mut log));
    finished_turn(log, outcome, false)
}

fn texts(turn: &AgentTurn) -> Vec<String> {
    let blocks = turn.messages.iter().flat_map(|message| &message.content);
    blocks
        .filter_map(|block| match block {
            Block::Text { text } => Some(text.clone()),
            _ => None,
        })
        .collect()
}

fn decline(_: &ConfirmRequest) -> Result<(), String> {
    Err("Kein Fenster".into())
}

fn comps(engine: &Engine) -> usize {
    match engine.tool("get_project".into(), json!({})).unwrap() {
        Reply::Json(project) => project["items"].as_array().unwrap().iter().filter(|item| item["type"] == "Composition").count(),
        Reply::Image { .. } => 0,
    }
}

#[test]
fn a_cli_answer_changes_the_open_project_and_undoes_as_one_step() {
    for kind in BOTH {
        let engine = Engine::start().unwrap();
        let confirmations = Confirmations::default();
        let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: Some(UndoRun::labelled(ANSWER_LABEL)) };
        let events = Mutex::new(Vec::new());
        let emit = |event| events.lock().unwrap().push(event);
        let mut log = TurnLog::new(&emit);
        block_on(async {
            run_turn(&fake(kind, "success"), &host, DEFAULT_MODEL, &user("Leg eine Komposition an"), &mut log).await.unwrap();
        });
        let undo = host.undo.clone().unwrap();
        let step = engine.with(move |backend| backend.session().and_then(|session| undo.only_step(session))).unwrap().recv().unwrap();
        assert!(step.is_some());
        let turn = finished_turn(log, Ok(()), true);
        assert_eq!(texts(&turn), ["Ich lege los.", "Komposition angelegt."]);
        assert_eq!(turn.messages.len(), 4);
        assert!(matches!(&turn.messages[2].content[0], Block::ToolResult { is_error: false, .. }));
        assert_eq!(comps(&engine), 1);
        let streamed: String = events.lock().unwrap().iter().filter_map(|event| if let TurnEvent::Text { text } = event { Some(text.as_str()) } else { None }).collect();
        assert_eq!(streamed, "Ich lege los.Komposition angelegt.");
        engine.tool("undo".into(), json!({})).unwrap();
        assert_eq!(comps(&engine), 0);
    }
}

#[test]
fn the_cli_sees_exactly_the_agent_tools() {
    for kind in BOTH {
        let host = Calls::default();
        let turn = answer(&fake(kind, "tools"), &host, "Was kannst du?");
        assert_eq!(turn.error, None);
        let seen: Value = serde_json::from_str(texts(&turn).last().unwrap()).unwrap();
        let expected: Vec<&str> = ENGINE_TOOLS.iter().copied().chain([EXPLAIN_TERM_TOOL, DRAFT_ISSUE_TOOL, SHOW_STEPS_TOOL]).collect();
        assert_eq!(seen["names"], json!(expected));
        assert_eq!(seen["blocked"], true);
        assert_eq!(seen["resources"], Value::Null);
        assert_eq!(host.0.load(Ordering::SeqCst), 0);
    }
}

#[test]
fn a_card_ends_the_answer_and_waits_for_the_user() {
    for kind in BOTH {
        let turn = answer(&fake(kind, "card"), &Calls::default(), "Zoom spinnt");
        assert_eq!(turn.error, None);
        assert_eq!(turn.messages.len(), 1);
        assert!(matches!(&turn.messages[0].content[0], Block::ToolUse { name, .. } if name == DRAFT_ISSUE_TOOL));
    }
}

#[test]
fn an_impossible_guide_goes_back_to_the_cli_until_it_fits() {
    for kind in BOTH {
        let engine = Engine::start().unwrap();
        engine.call("comp.new".into(), json!({"name": "Main", "width": 1920, "height": 1080, "frameRate": 30, "duration": 5})).unwrap();
        let confirmations = Confirmations::default();
        let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: None };
        let turn = answer(&fake(kind, "guide"), &host, "Wie schreibe ich Text?");
        assert_eq!(turn.error, None);
        assert_eq!(turn.messages.len(), 3);
        assert!(matches!(&turn.messages[1].content[0], Block::ToolResult { is_error: true, content, .. } if content.contains("timeline.add.text")));
        assert!(matches!(&turn.messages[2].content[0], Block::ToolUse { name, .. } if name == SHOW_STEPS_TOOL));
    }
}

#[test]
fn a_crash_keeps_the_finished_steps_and_explains_itself() {
    for kind in BOTH {
        let host = Calls::default();
        let turn = answer(&fake(kind, "crash"), &host, "Los");
        assert_eq!(host.0.load(Ordering::SeqCst), 1);
        assert_eq!(turn.messages.len(), 2);
        assert_eq!(turn.error.unwrap(), format!("{} meldet: panicked at irgendwo", kind.name()));
        let turn = answer(&fake(kind, "crash-in-call"), &host, "Los");
        assert!(turn.error.is_some());
        assert!(matches!(turn.messages.last().unwrap().content[0], Block::ToolResult { .. }));
    }
}

#[test]
fn a_tool_call_waits_for_the_text_that_was_written_before_it() {
    for kind in BOTH {
        let turn = answer(&fake(kind, "late-text"), &Calls::default(), "Los");
        assert_eq!(turn.error, None);
        assert_eq!(texts(&turn), ["Ich lege los.", "Komposition angelegt."]);
        assert!(matches!(&turn.messages[0].content[0], Block::Text { text } if text == "Ich lege los."));
        assert!(matches!(&turn.messages[1].content[0], Block::ToolUse { .. }));
    }
}

#[test]
fn a_tool_call_the_cli_never_announces_still_runs() {
    for kind in BOTH {
        let host = Calls::default();
        let turn = answer(&fake(kind, "unannounced"), &host, "Los");
        assert_eq!((turn.error, host.0.load(Ordering::SeqCst)), (None, 1));
        assert!(matches!(&turn.messages[1].content[0], Block::ToolResult { is_error: false, .. }));
    }
}

#[test]
fn an_endless_answer_stops_at_the_call_limit() {
    let host = Calls::default();
    let turn = answer(&fake(CliKind::Codex, "endless"), &host, "Los");
    assert_eq!(turn.error.as_deref(), Some(TOO_MANY_CALLS));
    assert_eq!(host.0.load(Ordering::SeqCst), MAX_CALLS);
}

#[test]
fn broken_output_is_skipped_or_reported() {
    for kind in BOTH {
        let turn = answer(&fake(kind, "garbage"), &Calls::default(), "Los");
        assert_eq!((turn.error.as_ref(), texts(&turn)), (None, vec!["Trotzdem da.".to_string()]));
        let turn = answer(&fake(kind, "garbage-only"), &Calls::default(), "Los");
        assert!(turn.error.is_some() && turn.messages.is_empty());
    }
}

#[test]
fn a_silent_cli_times_out() {
    let cli = Cli { idle: Duration::from_millis(400), ..fake(CliKind::Claude, "silent") };
    let turn = answer(&cli, &Calls::default(), "Los");
    assert_eq!(turn.error.as_deref(), Some("Claude Code antwortet nicht. Versuche es erneut."));
}

#[test]
fn a_missing_sign_in_and_a_used_up_limit_are_explained() {
    for kind in BOTH {
        assert_eq!(answer(&fake(kind, "signed-out"), &Calls::default(), "Los").error, Some(status::signed_out(kind)));
        assert_eq!(answer(&fake(kind, "signed-out-early"), &Calls::default(), "Los").error, Some(status::signed_out(kind)));
        assert!(answer(&fake(kind, "limit"), &Calls::default(), "Los").error.unwrap().contains("Nutzungslimit"));
    }
}

#[test]
fn a_missing_program_is_an_error() {
    let cli = Cli { program: vec!["l8-gibt-es-nicht".into()], ..fake(CliKind::Codex, "echo") };
    assert!(answer(&cli, &Calls::default(), "Los").error.unwrap().starts_with("Codex startet nicht"));
}

#[test]
fn quotes_line_breaks_and_umlauts_reach_the_cli() {
    let request = "Schreib „Größe“\nund \"100 %\" & <b> $HOME %PATH%";
    let turn = answer(&fake(CliKind::Codex, "echo"), &Calls::default(), request);
    assert_eq!(texts(&turn), [request]);
}

struct Stuck(AtomicUsize);

impl ToolHost for Stuck {
    async fn run(&self, _: &str, _: &Value) -> Result<ToolOutput, String> {
        self.0.store(1, Ordering::SeqCst);
        std::future::pending().await
    }
}

#[test]
fn cancelling_inside_a_tool_call_stops_the_cli_and_closes_the_call() {
    for kind in BOTH {
        let host = Stuck(AtomicUsize::new(0));
        let requests = AiRequests::default();
        let mut log = TurnLog::new(&|_| {});
        let cli = fake(kind, "success");
        let history = user("Los");
        let outcome = block_on(async {
            let answer = requests.run("turn", run_turn(&cli, &host, DEFAULT_MODEL, &history, &mut log));
            let cancel = async {
                while host.0.load(Ordering::SeqCst) == 0 {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                }
                assert!(requests.cancel("turn"));
            };
            tokio::join!(answer, cancel).0
        });
        let turn = finished_turn(log, outcome, false);
        assert_eq!(turn.error.as_deref(), Some(CANCELLED));
        assert!(matches!(&turn.messages.last().unwrap().content[0], Block::ToolResult { is_error: true, content, .. } if content == "Vom Nutzer abgebrochen."));
    }
}

#[test]
fn the_sign_in_command_works_where_the_terminal_knows_the_program_and_where_it_does_not() {
    let folder = std::path::PathBuf::from(if cfg!(windows) { r"C:\Programme\Codex" } else { "/opt/codex" });
    let program = folder.join("codex.exe");
    assert_eq!(status::login(CliKind::Codex, &program, std::slice::from_ref(&folder)), "codex login");
    let full = status::login(CliKind::Codex, &program, &[]);
    assert!(full.ends_with("codex.exe\" login") && full.contains('"'), "{full}");
    assert_eq!(full.starts_with("& "), cfg!(windows));
}
