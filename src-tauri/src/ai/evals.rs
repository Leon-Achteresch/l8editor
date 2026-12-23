use super::agent::{EngineTools, Model, run_turn};
use super::chat::chat;
use super::guide::{self, Goal, SHOW_STEPS_TOOL};
use super::profiles::Endpoint;
use super::provider::{Block, ChatRequest, ChatResponse, Message, Role, StopReason, StreamEvent};
use super::style_tool::StyleTools;
use super::turn_log::TurnLog;
use crate::confirm::{ConfirmRequest, Confirmations};
use crate::l8engine::Engine;
use l8engine_automation::tools::Reply;
use serde::Deserialize;
use serde_json::Value;
use std::collections::VecDeque;
use std::path::{Path, PathBuf};

const TOLERANCE: f64 = 1e-3;
const NO_CONFIRMATION: &str = "Evals beantworten keine Rückfragen";

fn eval_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/agent-evals")
}

pub fn task_dir() -> PathBuf {
    eval_dir().join("tasks")
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EvalTask {
    pub id: String,
    pub prompt: String,
    #[serde(default)]
    pub setup: Vec<ToolCall>,
    pub recording: Vec<Vec<Block>>,
    pub checks: Vec<Check>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ToolCall {
    pub tool: String,
    #[serde(default)]
    pub input: Value,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Check {
    pub tool: String,
    #[serde(default)]
    pub input: Value,
    #[serde(default)]
    pub pointer: String,
    #[serde(flatten)]
    pub expect: Expect,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Expect {
    Equals(Value),
    Length(usize),
}

#[derive(Clone, Debug, PartialEq)]
pub struct Outcome {
    pub id: String,
    pub deviations: Vec<String>,
    pub tool_errors: usize,
}

pub fn load_tasks(dir: &Path) -> Result<Vec<EvalTask>, String> {
    load(dir)
}

pub fn load<T: serde::de::DeserializeOwned>(dir: &Path) -> Result<Vec<T>, String> {
    let mut paths: Vec<PathBuf> = std::fs::read_dir(dir)
        .map_err(|error| format!("{}: {error}", dir.display()))?
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| path.extension().is_some_and(|extension| extension == "json"))
        .collect();
    paths.sort();
    paths
        .iter()
        .map(|path| {
            let bytes = std::fs::read(path).map_err(|error| format!("{}: {error}", path.display()))?;
            serde_json::from_slice(&bytes).map_err(|error| format!("{}: {error}", path.display()))
        })
        .collect()
}

pub struct Replay(VecDeque<Vec<Block>>);

impl Replay {
    pub fn new(recording: &[Vec<Block>]) -> Self {
        Self(recording.iter().cloned().collect())
    }
}

impl Model for Replay {
    async fn respond(&mut self, _: &ChatRequest, _: impl FnMut(StreamEvent) + Send) -> Result<ChatResponse, String> {
        let content = self.0.pop_front().ok_or("Aufnahme zu Ende")?;
        let uses_tools = content.iter().any(|block| matches!(block, Block::ToolUse { .. }));
        Ok(ChatResponse { content, stop_reason: if uses_tools { StopReason::ToolUse } else { StopReason::EndTurn } })
    }
}

pub struct LiveModel {
    pub endpoint: Endpoint,
    pub transcript: Vec<Vec<Block>>,
}

impl Model for LiveModel {
    async fn respond(&mut self, request: &ChatRequest, on_event: impl FnMut(StreamEvent) + Send) -> Result<ChatResponse, String> {
        let response = chat(&self.endpoint, request, on_event).await?;
        self.transcript.push(response.content.clone());
        Ok(response)
    }
}

pub(super) fn decline(_: &ConfirmRequest) -> Result<(), String> {
    Err(NO_CONFIRMATION.into())
}

fn reply_value(reply: Reply) -> Value {
    match reply {
        Reply::Json(value) => value,
        Reply::Image { info, .. } => info,
    }
}

pub async fn evaluate(model: &mut impl Model, model_name: &str, task: &EvalTask) -> Outcome {
    let mut outcome = Outcome { id: task.id.clone(), deviations: Vec::new(), tool_errors: 0 };
    let engine = match Engine::start() {
        Ok(engine) => engine,
        Err(error) => {
            outcome.deviations.push(format!("Engine startet nicht: {error}"));
            return outcome;
        }
    };
    for step in &task.setup {
        if let Err(error) = engine.tool(step.tool.clone(), step.input.clone()) {
            outcome.deviations.push(format!("Vorbereitung `{}` fehlgeschlagen: {error}", step.tool));
            return outcome;
        }
    }
    let confirmations = Confirmations::default();
    let tools = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: None };
    let host = StyleTools { tools: &tools, engine: &engine, folder: eval_dir() };
    let prompt = vec![Message { role: Role::User, content: vec![Block::Text { text: task.prompt.clone() }] }];
    let mut log = TurnLog::new(&|_| {});
    if let Err(error) = run_turn(model, &host, model_name, &prompt, &mut log).await {
        outcome.deviations.push(format!("Antwort abgebrochen: {error}"));
    }
    if let Some(input) = shown_guide(&log.messages)
        && let Err(error) = follow(&engine, input)
    {
        outcome.deviations.push(format!("Führung nicht durchführbar: {error}"));
    }
    outcome.tool_errors = tool_errors(&log.messages);
    outcome.deviations.extend(task.checks.iter().filter_map(|check| verify(&engine, check).err()));
    outcome
}

fn shown_guide(messages: &[Message]) -> Option<&Value> {
    messages.last()?.content.iter().rev().find_map(|block| match block {
        Block::ToolUse { name, input, .. } if name == SHOW_STEPS_TOOL => Some(input),
        _ => None,
    })
}

pub fn follow(engine: &Engine, input: &Value) -> Result<(), String> {
    let input = input.clone();
    engine
        .with(move |backend| {
            let (guide, mut layer) = guide::check(backend, &input)?;
            for (index, step) in guide.steps.iter().enumerate() {
                guide::perform(backend, &step.done, layer).map_err(|error| format!("Schritt {}: {error}", index + 1))?;
                if matches!(step.done, Goal::AddLayer { .. }) {
                    layer = backend.session().and_then(|session| session.state.selected_layers.first().map(|id| id.0));
                }
            }
            Ok(())
        })?
        .recv()
        .map_err(|_| "Engine-Verbindung unterbrochen".to_string())?
}

fn tool_errors(messages: &[Message]) -> usize {
    messages
        .iter()
        .flat_map(|message| &message.content)
        .filter(|block| matches!(block, Block::ToolResult { is_error: true, .. }))
        .count()
}

pub fn verify(engine: &Engine, check: &Check) -> Result<(), String> {
    let label = format!("{} {}{}", check.tool, check.input, check.pointer);
    let value = engine.tool(check.tool.clone(), check.input.clone()).map(reply_value).map_err(|error| format!("{label}: {error}"))?;
    let found = value.pointer(&check.pointer).ok_or_else(|| format!("{label}: fehlt"))?;
    let matches = match &check.expect {
        Expect::Equals(expected) => close(found, expected),
        Expect::Length(length) => found.as_array().map(Vec::len) == Some(*length),
    };
    if matches {
        return Ok(());
    }
    let expected = match &check.expect {
        Expect::Equals(expected) => expected.to_string(),
        Expect::Length(length) => format!("Länge {length}"),
    };
    Err(format!("{label}: erwartet {expected}, gefunden {found}"))
}

fn close(found: &Value, expected: &Value) -> bool {
    match (found, expected) {
        (Value::Number(found), Value::Number(expected)) => {
            found.as_f64().zip(expected.as_f64()).is_some_and(|(found, expected)| (found - expected).abs() < TOLERANCE)
        }
        (Value::Array(found), Value::Array(expected)) => {
            found.len() == expected.len() && found.iter().zip(expected).all(|(found, expected)| close(found, expected))
        }
        (Value::Object(found), Value::Object(expected)) => {
            found.len() == expected.len() && expected.iter().all(|(key, expected)| found.get(key).is_some_and(|found| close(found, expected)))
        }
        _ => found == expected,
    }
}

pub fn report(title: &str, outcomes: &[Outcome]) -> String {
    let passed = outcomes.iter().filter(|outcome| outcome.deviations.is_empty()).count();
    let mut text = format!("## {title}\n\n{passed} von {} Aufgaben bestanden.\n\n| Aufgabe | Ergebnis | Werkzeugfehler |\n|---|---|---|\n", outcomes.len());
    for outcome in outcomes {
        let result = if outcome.deviations.is_empty() {
            "bestanden".to_string()
        } else {
            format!("Abweichung: {}", outcome.deviations.join("; ").replace('|', "\\|"))
        };
        text.push_str(&format!("| {} | {result} | {} |\n", outcome.id, outcome.tool_errors));
    }
    text
}

pub fn output_dir() -> PathBuf {
    std::env::temp_dir().join("l8editor-agent-evals")
}

pub fn publish(name: &str, report: &str) {
    println!("{report}");
    let folder = output_dir();
    if std::fs::create_dir_all(&folder).is_ok() {
        let _ = std::fs::write(folder.join(format!("{name}.md")), report);
    }
    if let Some(summary) = std::env::var_os("GITHUB_STEP_SUMMARY") {
        use std::io::Write;
        if let Ok(mut file) = std::fs::OpenOptions::new().append(true).create(true).open(summary) {
            let _ = writeln!(file, "{report}");
        }
    }
}

#[cfg(test)]
#[path = "evals_tests.rs"]
mod tests;
