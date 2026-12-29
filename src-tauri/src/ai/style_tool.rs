use super::agent::{ToolHost, ToolOutput};
use super::chat_tools::chat_tools;
use super::provider::{Block, Message, Tool};
use crate::l8engine::Engine;
use crate::reference::command::KEY_LABEL;
use crate::reference::compare;
use serde_json::{Value, json};
use std::path::PathBuf;

pub const COMPARE_STYLE_TOOL: &str = "compare_style";

pub fn tools_for(history: &[Message]) -> Vec<Tool> {
    let mut tools = chat_tools();
    if has_reference(history) {
        tools.push(compare_style());
    }
    tools
}

fn has_reference(history: &[Message]) -> bool {
    history.iter().flat_map(|message| &message.content).any(|block| matches!(block, Block::Text { text } if text.contains(KEY_LABEL)))
}

fn compare_style() -> Tool {
    Tool {
        name: COMPARE_STYLE_TOOL.to_string(),
        description: "Misst eine Komposition genauso wie die angehängte Stilvorlage: Tempo, Dauer, Ruhe, Schnitt, Beschleunigung, Farbe. Nennt Abweichungen mit Abhilfe und zeigt die Komposition als Kontaktbogen.".to_string(),
        input_schema: json!({
            "type": "object",
            "properties": {
                "reference": {"type": "string", "description": "Kennung aus dem Stilprofil"},
                "comp": {"type": ["string", "integer"], "description": "Name oder id, sonst die offene Komposition"}
            },
            "required": ["reference"]
        }),
    }
}

pub struct StyleTools<'a, T> {
    pub tools: &'a T,
    pub engine: &'a Engine,
    pub folder: PathBuf,
}

impl<T: ToolHost + Sync> ToolHost for StyleTools<'_, T> {
    async fn run(&self, name: &str, input: &Value) -> Result<ToolOutput, String> {
        if name == COMPARE_STYLE_TOOL {
            return compare::run(self.engine, &self.folder, input).await;
        }
        self.tools.run(name, input).await
    }

    async fn context(&self) -> Option<String> {
        self.tools.context().await
    }

    async fn check_card(&self, name: &str, input: &Value) -> Result<(), String> {
        self.tools.check_card(name, input).await
    }
}

#[cfg(test)]
#[path = "style_tool_tests.rs"]
mod tests;
