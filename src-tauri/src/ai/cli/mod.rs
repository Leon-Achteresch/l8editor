mod bridge;
pub mod conversation;
mod events;
#[cfg(test)]
pub(crate) mod fake_cli;
mod launch;
#[cfg(windows)]
mod leash;
pub mod process;
pub(crate) mod program;
pub mod status;

use super::agent::{ToolHost, call_by, result_block};
use super::provider::{Block, Message, new_call_id};
use super::rules::Rules;
use super::turn_log::TurnLog;
use bridge::{Bridge, ToolRequest};
use events::{CliEvent, failure_message};
use process::Process;
use std::path::PathBuf;
use std::time::Duration;

pub const MAX_CALLS: usize = 60;
pub const TOO_MANY_CALLS: &str = "Die Antwort hat die Höchstzahl an Schritten erreicht.";
pub const DEFAULT_MODEL: &str = "default";
const IDLE_TIMEOUT: Duration = Duration::from_secs(300);
const ANNOUNCEMENT_TIMEOUT: Duration = Duration::from_secs(1);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CliKind {
    Codex,
    Claude,
}

impl CliKind {
    pub fn name(self) -> &'static str {
        match self {
            Self::Codex => "Codex",
            Self::Claude => "Claude Code",
        }
    }
}

#[derive(Clone)]
pub struct Cli {
    pub kind: CliKind,
    pub program: Vec<String>,
    pub relay: Vec<String>,
    pub idle: Duration,
}

impl Cli {
    pub async fn installed(kind: CliKind) -> Result<Self, String> {
        let program = program::locate(kind).await.ok_or_else(|| status::missing(kind))?;
        let app = std::env::current_exe().map_err(|error| format!("l8editor findet sein eigenes Programm nicht: {error}"))?;
        Ok(Self {
            kind,
            program: vec![path_text(program)],
            relay: vec![path_text(app), crate::mcp::relay::FLAG.to_string()],
            idle: IDLE_TIMEOUT,
        })
    }
}

fn path_text(path: PathBuf) -> String {
    path.to_string_lossy().into_owned()
}

fn take_announced(announced: &mut Vec<String>, name: &str) -> bool {
    let found = announced.iter().position(|known| known == name);
    if let Some(index) = found {
        announced.remove(index);
    }
    found.is_some()
}

pub async fn run_turn(cli: &Cli, host: &impl ToolHost, model: &str, history: &[Message], log: &mut TurnLog<'_>) -> Result<(), String> {
    run_turn_by(&Rules::chat(history), cli, host, model, history, log).await
}

pub async fn run_turn_by(rules: &Rules, cli: &Cli, host: &impl ToolHost, model: &str, history: &[Message], log: &mut TurnLog<'_>) -> Result<(), String> {
    let folder = tempfile::Builder::new().prefix("l8editor-chat-").tempdir().map_err(|error| format!("Temporärer Ordner fehlt: {error}"))?;
    let mut bridge = Bridge::open(folder.path(), rules.tools.clone()).map_err(|error| format!("Werkzeugzugang nicht gestartet: {error}"))?;
    let system = rules.with_context(host.context().await);
    let launch = launch::prepare_by(rules, cli, folder.path(), model, &system, history).map_err(|error| format!("{} nicht vorbereitet: {error}", cli.kind.name()))?;
    let mut process = Process::spawn(launch, folder).map_err(|error| format!("{} startet nicht: {error}", cli.kind.name()))?;
    let mut calls = 0;
    let mut announced = Vec::new();
    let mut waiting: Option<ToolRequest> = None;
    let mut overdue = false;
    loop {
        if let Some(request) = waiting.take_if(|request| take_announced(&mut announced, &request.name) || overdue) {
            overdue = false;
            calls += 1;
            if calls > rules.cli_calls {
                return Err(TOO_MANY_CALLS.into());
            }
            let ToolRequest { name, input, reply } = request;
            let id = new_call_id();
            log.tool_use(Block::ToolUse { id: id.clone(), name: name.clone(), input: input.clone() });
            host.calling(&id);
            let mut result = if rules.is_card(&name) {
                match host.check_card(&name, &input).await {
                    Ok(()) => return Ok(()),
                    Err(error) => Err(error),
                }
            } else {
                call_by(rules, host, &name, &input).await
            };
            if let (Some(warning), Ok(output)) = (rules.warning(rules.cli_calls - calls), &mut result) {
                output.text.push_str(&warning);
            }
            log.result(result_block(&id, result.clone()));
            let _ = reply.send(result);
        }
        let patience = if waiting.is_some() { ANNOUNCEMENT_TIMEOUT } else { rules.idle.unwrap_or(cli.idle) };
        tokio::select! {
            biased;
            line = process.lines.recv() => {
                let Some(line) = line else {
                    return Err(failure_message(cli.kind, &process.last_error().await));
                };
                for event in events::parse(cli.kind, &line) {
                    match event {
                        CliEvent::Delta(text) => log.delta(&text),
                        CliEvent::Text(text) => log.text(&text),
                        CliEvent::Call(name) => announced.push(name),
                        CliEvent::Done => {
                            log.flush();
                            return Ok(());
                        }
                        CliEvent::Failed(message) => return Err(failure_message(cli.kind, &message)),
                    }
                }
            }
            Some(request) = bridge.requests.recv(), if waiting.is_none() => waiting = Some(request),
            _ = tokio::time::sleep(patience) => {
                if waiting.is_none() {
                    return Err(format!("{} antwortet nicht. Versuche es erneut.", cli.kind.name()));
                }
                overdue = true;
            }
        }
    }
}

pub async fn models(kind: CliKind) -> Result<Vec<String>, String> {
    let known: Vec<String> = match kind {
        CliKind::Claude => ["sonnet", "opus", "haiku"].map(String::from).to_vec(),
        CliKind::Codex => status::codex_models().await,
    };
    Ok(std::iter::once(DEFAULT_MODEL.to_string()).chain(known).collect())
}

#[cfg(test)]
#[path = "cli_tests.rs"]
mod tests;
#[cfg(test)]
#[path = "lab_tests.rs"]
mod lab;
