use super::prompt;
use super::tools::{ASK_USER, OWN_TOOLS, READING_TOOLS, TASKS, offered};
use crate::agent_tools::{Tier, tier};
use crate::ai::chat_tools::ENGINE_TOOLS;
use crate::ai::provider::{Effort, Message};
use crate::ai::rules::{HistoryBudget, Rules};
use serde::Deserialize;
use serde_json::json;
use std::time::Duration;

pub const MAX_CALLS: usize = 250;
pub const IDLE: Duration = Duration::from_secs(15 * 60);
pub const APPROVAL_TIME: Duration = Duration::from_secs(9 * 60);
pub const TOOL_TIME: Duration = Duration::from_secs(60 * 60);
const WARN_AT: usize = 12;
const RECENT_IMAGES: usize = 12;
const ANSWER_TOKENS: u32 = 16_000;
const CARDS: &[&str] = &[ASK_USER];
const BUDGET: HistoryBudget = HistoryBudget { text: 8_000, tool: 400, latest_tool: 6_000, total: 120_000 };

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Approval {
    Ask,
    Auto,
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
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
}

pub fn reads_only(name: &str) -> bool {
    READING_TOOLS.contains(&name) || name == TASKS || name == ASK_USER || (ENGINE_TOOLS.contains(&name) && tier(name, &json!({})) == Ok(Tier::Read))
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
