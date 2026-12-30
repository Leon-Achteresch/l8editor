use super::prompt;
use super::stage::changes_project;
use super::tools::{ASK_USER, CODE_SCENE, LOOK, OWN_TOOLS, READING_TOOLS, SKILL, SPACE, TASKS, TRANSCRIPT, offered};
use super::types::given;
use crate::agent_tools::{Tier, tier};
use crate::ai::chat_tools::ENGINE_TOOLS;
use crate::ai::provider::{Effort, Message, Tool};
use crate::ai::rules::{HistoryBudget, Rules};
use serde::Deserialize;
use serde_json::{Value, json};
use std::time::Duration;

pub const MAX_CALLS: usize = 250;
pub const IDLE: Duration = Duration::from_secs(15 * 60);
pub const APPROVAL_TIME: Duration = Duration::from_secs(9 * 60);
pub const TOOL_TIME: Duration = Duration::from_secs(60 * 60);
const WARN_AT: usize = 12;
const RECENT_IMAGES: usize = 12;
const ANSWER_TOKENS: u32 = 16_000;
const CARDS: &[&str] = &[ASK_USER];
const CHILD_CALLS: usize = 80;
const CHILD_TOOLS: &[&str] = &[CODE_SCENE, LOOK, SPACE, TRANSCRIPT, SKILL, TASKS, "get_project", "get_comp", "get_layer", "get_property", "list_fonts"];
const CHILD_ACTIONS: [&str; 3] = ["guide", "preview", "read"];
const ONLY_RENDER: [&str; 3] = ["start", "quality", "only"];
const CHILD_SCENE: &str = "Entwirft eine Einstellung als Programm: echtes 3D mit three.js, HTML, CSS und SVG je Bild, Federn, Ton. Zuerst guide lesen, dann mit preview ansehen und mit edits verbessern. Den letzten Stand setzt der Haupt-Chat unter dem Namen der Szene ein.";
const BUDGET: HistoryBudget = HistoryBudget { text: 8_000, tool: 400, latest_tool: 6_000, total: 120_000 };

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Approval {
    #[default]
    Ask,
    Auto,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Place {
    #[default]
    App,
    Background,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioTurn {
    pub thread: String,
    pub approval: Approval,
    #[serde(default)]
    pub effort: Option<Effort>,
    #[serde(default)]
    pub plan: bool,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default, deserialize_with = "given")]
    pub recipient: Option<Option<String>>,
    #[serde(default)]
    pub place: Place,
    #[serde(default)]
    pub files: Vec<String>,
}

pub fn reads_only(name: &str) -> bool {
    READING_TOOLS.contains(&name) || name == TASKS || name == ASK_USER || (ENGINE_TOOLS.contains(&name) && tier(name, &json!({})) == Ok(Tier::Read))
}

pub fn may_child(name: &str, input: &Value) -> bool {
    CHILD_TOOLS.contains(&name) && !(name == CODE_SCENE && changes_project(input))
}

pub fn child_rules(history: &[Message], turn: &StudioTurn) -> Rules {
    let tools = offered(history).into_iter().filter(|tool| CHILD_TOOLS.contains(&tool.name.as_str())).map(for_child).collect();
    Rules { tools, system: prompt::for_child(), cards: Some(&[]), steps: CHILD_CALLS, calls: CHILD_CALLS, cli_calls: CHILD_CALLS, ..rules(history, turn) }
}

fn for_child(mut tool: Tool) -> Tool {
    if tool.name == CODE_SCENE {
        tool.description = CHILD_SCENE.into();
        if let Some(actions) = tool.input_schema.pointer_mut("/properties/action") {
            *actions = json!({"type": "string", "enum": CHILD_ACTIONS, "description": "guide Anleitung, preview ansehen und verbessern, read Code lesen"});
        }
        if let Some(fields) = tool.input_schema["properties"].as_object_mut() {
            ONLY_RENDER.iter().for_each(|field| {
                fields.shift_remove(*field);
            });
        }
    }
    tool
}

pub fn rules(history: &[Message], turn: &StudioTurn) -> Rules {
    let tools = offered(history).into_iter().filter(|tool| !turn.plan || reads_only(&tool.name)).collect();
    Rules {
        tools,
        system: prompt::text(turn),
        cards: Some(CARDS),
        own_tools: OWN_TOOLS,
        steps: MAX_CALLS,
        calls: MAX_CALLS,
        cli_calls: MAX_CALLS,
        warn_at: WARN_AT,
        images: RECENT_IMAGES,
        answer_tokens: ANSWER_TOKENS,
        effort: turn.effort,
        context_each_step: false,
        long_answer: true,
        budget: BUDGET,
        idle: Some(IDLE),
        tool_timeout: Some(TOOL_TIME),
    }
}

#[cfg(test)]
#[path = "turn_tests.rs"]
mod tests;
