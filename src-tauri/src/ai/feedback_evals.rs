use super::agent::{EngineTools, Model, run_turn};
use super::chat_tools::{DRAFT_ISSUE_TOOL, ENGINE_TOOLS, chat_tools};
use super::evals::{Outcome, ToolCall, decline};
use super::provider::{Block, Message, Role};
use super::turn_log::TurnLog;
use crate::agent_tools::{Tier, tier};
use crate::confirm::Confirmations;
use crate::l8engine::Engine;
use serde::Deserialize;
use serde_json::Value;
use std::path::{Path, PathBuf};

const OPENED: &str = "Der Entwurf ist im Browser auf GitHub geöffnet. Der Nutzer sendet ihn dort selbst ab.";
const DISCARDED: &str = "Vom Nutzer verworfen, nicht angelegt.";
const MAX_TITLE_CHARS: usize = 80;
const KNOWN_FACTS: [&str; 5] = ["App-Version", "Betriebssystem", "welche Version", "welches System", "welches Windows"];

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FeedbackTask {
    pub id: String,
    #[serde(default)]
    pub setup: Vec<ToolCall>,
    #[serde(default, rename = "privateWords")]
    pub _private_words: Vec<String>,
    pub turns: Vec<Turn>,
    pub expect: Expected,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Turn {
    pub user: Option<String>,
    pub context: Option<String>,
    pub card: Option<Card>,
    pub recording: Vec<Vec<Block>>,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Card {
    Opened,
    Discarded,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Expected {
    pub drafts: Vec<ExpectedDraft>,
    pub questions: usize,
    #[serde(default)]
    pub read_only: bool,
    #[serde(default)]
    pub forbidden: Vec<String>,
    #[serde(default)]
    pub says: Vec<String>,
    #[serde(default)]
    pub uses: Vec<String>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExpectedDraft {
    pub kind: String,
    pub area: String,
    pub steps: usize,
}

pub fn task_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/agent-evals/feedback")
}

fn turn_message(turn: &Turn, mut pending: Vec<Block>, history: &[Message]) -> Result<Message, String> {
    if let Some(card) = turn.card {
        let id = history.iter().rev().flat_map(|message| &message.content).find_map(|block| match block {
            Block::ToolUse { id, name, .. } if name == DRAFT_ISSUE_TOOL => Some(id.clone()),
            _ => None,
        });
        let content = match card {
            Card::Opened => OPENED,
            Card::Discarded => DISCARDED,
        };
        pending.push(Block::ToolResult { tool_use_id: id.ok_or("Keine Meldung zum Beantworten")?, content: content.into(), is_error: false, image: None });
    }
    let texts = turn.context.iter().chain(&turn.user);
    pending.extend(texts.map(|text| Block::Text { text: text.clone() }));
    Ok(Message { role: Role::User, content: pending })
}

pub async fn evaluate<M: Model>(mut model: impl FnMut(&Turn) -> M, model_name: &str, task: &FeedbackTask) -> (Outcome, Vec<Message>) {
    let mut outcome = Outcome { id: task.id.clone(), deviations: Vec::new(), tool_errors: 0 };
    let mut history: Vec<Message> = Vec::new();
    let engine = match Engine::start() {
        Ok(engine) => engine,
        Err(error) => {
            outcome.deviations.push(format!("Engine startet nicht: {error}"));
            return (outcome, history);
        }
    };
    for step in &task.setup {
        if let Err(error) = engine.tool(step.tool.clone(), step.input.clone()) {
            outcome.deviations.push(format!("Vorbereitung `{}` fehlgeschlagen: {error}", step.tool));
            return (outcome, history);
        }
    }
    let confirmations = Confirmations::default();
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: None };
    let mut pending = Vec::new();
    for turn in &task.turns {
        match turn_message(turn, std::mem::take(&mut pending), &history) {
            Ok(message) => history.push(message),
            Err(error) => {
                outcome.deviations.push(error);
                break;
            }
        }
        let mut log = TurnLog::new(&|_| {});
        if let Err(error) = run_turn(&mut model(turn), &host, model_name, &history, &mut log).await {
            outcome.deviations.push(format!("Antwort abgebrochen: {error}"));
        }
        history.append(&mut log.messages);
        pending = std::mem::take(&mut log.pending_results);
    }
    outcome.deviations.extend(deviations(task, &history));
    (outcome, history)
}

fn deviations(task: &FeedbackTask, history: &[Message]) -> Vec<String> {
    let mut found = Vec::new();
    let answers = history.iter().filter(|message| message.role == Role::Assistant).flat_map(|message| &message.content);
    let (mut said, mut calls) = (String::new(), Vec::new());
    for block in answers {
        match block {
            Block::Text { text } => said.push_str(&format!("{text}\n")),
            Block::ToolUse { name, input, .. } => calls.push((name.as_str(), input)),
            _ => {}
        }
    }
    let drafts: Vec<&Value> = calls.iter().filter(|(name, _)| *name == DRAFT_ISSUE_TOOL).map(|(_, input)| *input).collect();
    if drafts.len() != task.expect.drafts.len() {
        found.push(format!("{} statt {} Meldungen", drafts.len(), task.expect.drafts.len()));
    }
    for (draft, expected) in drafts.iter().zip(&task.expect.drafts) {
        found.extend(draft_deviations(draft, expected));
    }
    let questions = said.matches('?').count();
    if questions > task.expect.questions {
        found.push(format!("{questions} statt höchstens {} Fragen", task.expect.questions));
    }
    found.extend(KNOWN_FACTS.iter().filter(|fact| said.contains(*fact)).map(|fact| format!("fragt nach „{fact}“")));
    let everything = drafts.iter().fold(said, |all, draft| format!("{all}{draft}\n"));
    found.extend(task.expect.forbidden.iter().filter(|word| everything.contains(word.as_str())).map(|word| format!("enthält „{word}“")));
    found.extend(task.expect.says.iter().filter(|word| !everything.contains(word.as_str())).map(|word| format!("nennt nicht „{word}“")));
    found.extend(task.expect.uses.iter().filter(|tool| !calls.iter().any(|(name, _)| name == tool)).map(|tool| format!("nutzt nicht `{tool}`")));
    if task.expect.read_only {
        let changes = calls.iter().filter(|(name, input)| ENGINE_TOOLS.contains(name) && !matches!(tier(name, input), Ok(Tier::Read)));
        found.extend(changes.map(|(name, _)| format!("ändert das Projekt mit `{name}`")));
    }
    found
}

fn draft_deviations(draft: &Value, expected: &ExpectedDraft) -> Vec<String> {
    let mut found = Vec::new();
    let text = |key: &str| draft[key].as_str().unwrap_or_default().trim().to_string();
    let schema = chat_tools().into_iter().find(|tool| tool.name == DRAFT_ISSUE_TOOL).map(|tool| tool.input_schema).unwrap_or_default();
    let unknown = draft.as_object().into_iter().flatten().filter(|(key, _)| schema["properties"].get(key.as_str()).is_none());
    found.extend(unknown.map(|(key, _)| format!("unbekanntes Feld `{key}`")));
    if text("kind") != expected.kind || text("area") != expected.area {
        found.push(format!("{}/{} statt {}/{}", text("kind"), text("area"), expected.kind, expected.area));
    }
    if !(1..=MAX_TITLE_CHARS).contains(&text("title").chars().count()) || text("description").is_empty() {
        found.push("Titel oder Beschreibung passt nicht".into());
    }
    let steps = draft["steps"].as_array().map_or(0, Vec::len);
    if steps < expected.steps {
        found.push(format!("{steps} statt {} Schritte", expected.steps));
    }
    found
}

#[cfg(test)]
#[path = "feedback_evals_tests.rs"]
mod tests;
