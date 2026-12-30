use super::agent::{IMAGES_PER_REQUEST, MAX_ANSWER_TOKENS, MAX_STEPS, chat_system, recent_images};
use super::chat_tools::is_card;
use super::cli::MAX_CALLS;
use super::cli::conversation::{MAX_HISTORY_CHARS, MAX_TEXT_CHARS, MAX_TOOL_CHARS};
use super::history::{compact, shorten_past};
use super::provider::{Effort, Message, Tool};
use super::style_tool::tools_for;
use std::time::Duration;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct HistoryBudget {
    pub text: usize,
    pub tool: usize,
    pub latest_tool: usize,
    pub total: usize,
}

pub const CHAT_BUDGET: HistoryBudget = HistoryBudget { text: MAX_TEXT_CHARS, tool: MAX_TOOL_CHARS, latest_tool: MAX_TOOL_CHARS, total: MAX_HISTORY_CHARS };

#[derive(Clone)]
pub struct Rules {
    pub tools: Vec<Tool>,
    pub system: String,
    pub cards: Option<&'static [&'static str]>,
    pub own_tools: &'static [&'static str],
    pub steps: usize,
    pub calls: usize,
    pub cli_calls: usize,
    pub warn_at: usize,
    pub images: usize,
    pub answer_tokens: u32,
    pub effort: Option<Effort>,
    pub context_each_step: bool,
    pub long_answer: bool,
    pub budget: HistoryBudget,
    pub idle: Option<Duration>,
    pub tool_timeout: Option<Duration>,
}

impl Rules {
    pub fn chat(history: &[Message]) -> Self {
        Self {
            tools: tools_for(history),
            system: chat_system(),
            cards: None,
            own_tools: &[],
            steps: MAX_STEPS,
            calls: usize::MAX,
            cli_calls: MAX_CALLS,
            warn_at: 0,
            images: IMAGES_PER_REQUEST,
            answer_tokens: MAX_ANSWER_TOKENS,
            effort: None,
            context_each_step: true,
            long_answer: false,
            budget: CHAT_BUDGET,
            idle: None,
            tool_timeout: None,
        }
    }

    pub fn with_context(&self, context: Option<String>) -> String {
        [self.system.clone()].into_iter().chain(context).collect::<Vec<_>>().join("\n\n")
    }

    pub fn is_card(&self, name: &str) -> bool {
        self.cards.map_or_else(|| is_card(name), |cards| cards.contains(&name))
    }

    pub fn sent(&self, messages: &[Message]) -> Vec<Message> {
        let messages = compact(messages);
        if !self.long_answer {
            return recent_images(&messages, self.images);
        }
        shorten_past(&messages, self.images)
    }

    pub fn warning(&self, left: usize) -> Option<String> {
        (left > 0 && left <= self.warn_at).then(|| format!("\n[Noch {left} Werkzeugaufrufe in dieser Antwort. Bring das Video jetzt in einen fertigen Stand.]"))
    }
}

#[cfg(test)]
#[path = "rules_tests.rs"]
mod tests;
