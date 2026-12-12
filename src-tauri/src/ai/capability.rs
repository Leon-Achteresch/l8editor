use super::chat::endpoint;
use super::openai_compatible::{Reply, error_message, exchange};
use super::profiles::{Endpoint, ProfileId, Protocol};
use super::provider::{Block, ChatRequest, Message, Role, Tool};
use serde::Serialize;
use serde_json::json;
use std::collections::HashMap;
use std::sync::Mutex;

const PROBE_TOOL: &str = "get_project";
const PROBE_PROMPT: &str = "Rufe das Werkzeug get_project auf.";
const PROBE_MAX_TOKENS: u32 = 1024;
const REJECTED_STATUSES: [u16; 2] = [400, 422];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ToolSupport {
    Tools,
    Text,
    Rejected,
}

#[derive(Default)]
pub struct ModelChecks(Mutex<HashMap<(String, String), ToolSupport>>);

fn probe_request(model: &str) -> ChatRequest {
    ChatRequest {
        model: model.to_string(),
        system: None,
        messages: vec![Message { role: Role::User, content: vec![Block::Text { text: PROBE_PROMPT.into() }] }],
        tools: vec![Tool {
            name: PROBE_TOOL.into(),
            description: "Liest das geöffnete Projekt.".into(),
            input_schema: json!({"type": "object", "properties": {}}),
        }],
        max_tokens: PROBE_MAX_TOKENS,
        single_tool_call: true,
    }
}

pub async fn probe(endpoint: &Endpoint, model: &str) -> Result<ToolSupport, String> {
    match exchange(endpoint, &probe_request(model), |_| {}).await? {
        Reply::Done(response) => {
            let called = response.content.iter().any(|block| matches!(block, Block::ToolUse { .. }));
            Ok(if called { ToolSupport::Tools } else { ToolSupport::Text })
        }
        Reply::Refused(status, _) if REJECTED_STATUSES.contains(&status) => Ok(ToolSupport::Rejected),
        Reply::Refused(status, data) => Err(error_message(endpoint, status, &data)),
    }
}

impl ModelChecks {
    pub async fn check(&self, endpoint: &Endpoint, model: &str) -> Result<ToolSupport, String> {
        if endpoint.protocol == Protocol::Anthropic {
            return Ok(ToolSupport::Tools);
        }
        let key = (endpoint.base_url.clone(), model.to_string());
        if let Some(known) = self.known(&key) {
            return Ok(known);
        }
        let support = probe(endpoint, model).await?;
        if let Ok(mut known) = self.0.lock() {
            known.insert(key, support);
        }
        Ok(support)
    }

    fn known(&self, key: &(String, String)) -> Option<ToolSupport> {
        self.0.lock().ok()?.get(key).copied()
    }
}

#[tauri::command]
pub async fn ai_model_tools(checks: tauri::State<'_, ModelChecks>, profile: ProfileId, model: String) -> Result<ToolSupport, String> {
    if model.trim().is_empty() {
        return Err("Ungültige Anfrage".into());
    }
    checks.check(&endpoint(profile).await?, &model).await
}

#[cfg(test)]
#[path = "capability_tests.rs"]
mod tests;
