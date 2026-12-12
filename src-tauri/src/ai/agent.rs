use super::agent_prompt::{AGENT_TOOLS, DRAFT_ISSUE_TOOL, SYSTEM_PROMPT, agent_tools};
use super::answer_undo::{AnswerSteps, AnswerUndo};
use super::chat::{chat, endpoint};
use super::context;
use super::history::compact;
use super::profiles::{Endpoint, ProfileId};
use super::provider::{Block, ChatRequest, ChatResponse, Message, Role, StreamEvent, Tool};
use super::requests::AiRequests;
use crate::agent_tools::{self, Tier};
use crate::confirm::{CONFIRM_EVENT, CONFIRM_TIMEOUT, Confirmations};
use crate::l8engine::Engine;
use l8engine_automation::tools::Reply;
use serde::Serialize;
use serde_json::Value;
use std::future::Future;

pub const MAX_STEPS: usize = 24;
pub const MAX_ANSWER_TOKENS: u32 = 8_192;
pub const STEP_LIMIT: &str = "Nicht ausgeführt: Die Antwort hat die Höchstzahl an Schritten erreicht.";
pub const DECLINED: &str = "Vom Nutzer abgelehnt.";
pub const MAX_PREVIEW_SIDE: u64 = 768;
pub const IMAGES_PER_REQUEST: usize = 2;
const PREVIEW_TOOL: &str = "render_preview";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct ToolOutput {
    pub text: String,
    pub image: Option<String>,
}

impl From<String> for ToolOutput {
    fn from(text: String) -> Self {
        Self { text, image: None }
    }
}

pub trait Model {
    fn respond(&mut self, request: &ChatRequest) -> impl Future<Output = Result<ChatResponse, String>> + Send;
}

pub trait ToolHost {
    fn run(&self, name: &str, input: &Value) -> impl Future<Output = Result<ToolOutput, String>> + Send;

    fn context(&self) -> impl Future<Output = Option<String>> + Send {
        async { None }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentTurn {
    pub messages: Vec<Message>,
    pub pending_results: Vec<Block>,
    pub undoable: bool,
}

pub async fn run_turn(
    model: &mut impl Model,
    host: &impl ToolHost,
    model_name: &str,
    history: Vec<Message>,
) -> Result<AgentTurn, String> {
    let tools = agent_tools();
    let mut messages = history;
    let start = messages.len();
    for step in 1..=MAX_STEPS {
        let system = system_prompt(host.context().await);
        let response = model.respond(&request(model_name, &system, &messages, &tools)).await?;
        let calls: Vec<(String, String, Value)> = response.content.iter().filter_map(tool_use).collect();
        if !response.content.is_empty() {
            messages.push(Message { role: Role::Assistant, content: response.content });
        }
        let drafting = calls.iter().any(|(_, name, _)| name == DRAFT_ISSUE_TOOL);
        if calls.is_empty() || drafting || step == MAX_STEPS {
            let mut pending = Vec::new();
            for (id, name, input) in calls.iter().filter(|(_, name, _)| name != DRAFT_ISSUE_TOOL) {
                let result = if step == MAX_STEPS { Err(STEP_LIMIT.to_string()) } else { call(host, name, input).await };
                pending.push(result_block(id, result));
            }
            return Ok(AgentTurn { messages: messages.split_off(start), pending_results: pending, undoable: false });
        }
        let mut results = Vec::with_capacity(calls.len());
        for (id, name, input) in &calls {
            results.push(result_block(id, call(host, name, input).await));
        }
        messages.push(Message { role: Role::User, content: results });
    }
    unreachable!("the last step always returns")
}

fn system_prompt(context: Option<String>) -> String {
    match context {
        Some(context) => format!("{SYSTEM_PROMPT}\n\n{context}"),
        None => SYSTEM_PROMPT.to_string(),
    }
}

fn request(model: &str, system: &str, messages: &[Message], tools: &[Tool]) -> ChatRequest {
    ChatRequest {
        model: model.to_string(),
        system: Some(system.to_string()),
        messages: recent_images(&compact(messages), IMAGES_PER_REQUEST),
        tools: tools.to_vec(),
        max_tokens: MAX_ANSWER_TOKENS,
        single_tool_call: false,
    }
}

fn tool_use(block: &Block) -> Option<(String, String, Value)> {
    match block {
        Block::ToolUse { id, name, input } => Some((id.clone(), name.clone(), input.clone())),
        _ => None,
    }
}

pub fn recent_images(messages: &[Message], keep: usize) -> Vec<Message> {
    let mut messages = messages.to_vec();
    let mut kept = 0;
    for block in messages.iter_mut().rev().flat_map(|message| message.content.iter_mut().rev()) {
        if let Block::ToolResult { image: image @ Some(_), .. } = block {
            if kept < keep {
                kept += 1;
            } else {
                *image = None;
            }
        }
    }
    messages
}

async fn call(host: &impl ToolHost, name: &str, input: &Value) -> Result<ToolOutput, String> {
    if !AGENT_TOOLS.contains(&name) {
        return Err(format!("Unbekanntes Werkzeug `{name}`"));
    }
    host.run(name, input).await
}

fn result_block(id: &str, result: Result<ToolOutput, String>) -> Block {
    let (content, is_error, image) = match result {
        Ok(output) => (output.text, false, output.image),
        Err(error) => (error, true, None),
    };
    Block::ToolResult { tool_use_id: id.to_string(), content, is_error, image }
}

pub struct ProviderModel {
    endpoint: Endpoint,
    on_event: tauri::ipc::Channel<StreamEvent>,
}

impl Model for ProviderModel {
    async fn respond(&mut self, request: &ChatRequest) -> Result<ChatResponse, String> {
        chat(&self.endpoint, request, |event| {
            let _ = self.on_event.send(event);
        })
        .await
    }
}

pub struct EngineTools<'a> {
    pub engine: &'a Engine,
    pub confirmations: &'a Confirmations,
    pub announce: &'a (dyn Fn(&crate::confirm::ConfirmRequest) -> Result<(), String> + Sync),
    pub changed: &'a (dyn Fn() + Sync),
}

impl ToolHost for EngineTools<'_> {
    async fn run(&self, name: &str, input: &Value) -> Result<ToolOutput, String> {
        let tier = agent_tools::tier(name, input)?;
        if tier == Tier::Confirm && !self.confirmations.ask(name, input, CONFIRM_TIMEOUT, self.announce).await {
            return Err(DECLINED.into());
        }
        let (tool, args) = (name.to_string(), agent_input(name, input));
        let reply = receive(self.engine.with(move |backend| agent_tools::run_confined(backend, &tool, &args))?).await?;
        if tier != Tier::Read {
            (self.changed)();
        }
        reply.map(reply_output)
    }

    async fn context(&self) -> Option<String> {
        Some(match read_context(self.engine).await {
            Ok(snapshot) => context::section(&snapshot),
            Err(error) => format!("{}:\n- Nicht lesbar: {error}", context::HEADING),
        })
    }
}

async fn read_context(engine: &Engine) -> Result<context::Snapshot, String> {
    receive(engine.with(context::read)?).await?
}

async fn receive<T: Send + 'static>(receiver: std::sync::mpsc::Receiver<T>) -> Result<T, String> {
    tokio::task::spawn_blocking(move || receiver.recv())
        .await
        .map_err(|_| "Engine-Verbindung unterbrochen".to_string())?
        .map_err(|_| "Engine-Verbindung unterbrochen".to_string())
}

pub fn agent_input(name: &str, input: &Value) -> Value {
    if name != PREVIEW_TOOL {
        return input.clone();
    }
    let mut fields = input.as_object().cloned().unwrap_or_default();
    let side = fields.get("max_side").and_then(Value::as_u64).filter(|side| *side > 0).unwrap_or(MAX_PREVIEW_SIDE);
    fields.insert("max_side".into(), side.min(MAX_PREVIEW_SIDE).into());
    Value::Object(fields)
}

fn reply_output(reply: Reply) -> ToolOutput {
    match reply {
        Reply::Json(value) => value.to_string().into(),
        Reply::Image { png, info } => ToolOutput { text: info.to_string(), image: Some(l8engine_automation::base64::encode(&png)) },
    }
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn ai_agent(
    app: tauri::AppHandle,
    requests: tauri::State<'_, AiRequests>,
    engine: tauri::State<'_, Engine>,
    confirmations: tauri::State<'_, Confirmations>,
    steps: tauri::State<'_, AnswerSteps>,
    licenses: tauri::State<'_, crate::license::Licenses>,
    id: String,
    profile: ProfileId,
    model: String,
    messages: Vec<Message>,
    on_event: tauri::ipc::Channel<StreamEvent>,
) -> Result<AgentTurn, String> {
    use tauri::Emitter;
    licenses.require_pro(crate::license::AGENT_LOCKED).await?;
    requests
        .run(&id, async {
            let mut provider = ProviderModel { endpoint: endpoint(profile).await?, on_event };
            let folded = app.clone();
            let undo = AnswerUndo::begin(&engine, move || {
                let _ = agent_tools::notify_changed(&folded);
            })
            .await?;
            let announce = |request: &crate::confirm::ConfirmRequest| app.emit(CONFIRM_EVENT, request).map_err(|error| error.to_string());
            let changed = || {
                let _ = agent_tools::notify_changed(&app);
            };
            let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &announce, changed: &changed };
            let turn = run_turn(&mut provider, &host, &model, messages).await;
            let step = undo.finish().await?;
            let mut turn = turn?;
            if let Some(step) = step {
                steps.remember(&id, step);
                turn.undoable = true;
            }
            Ok(turn)
        })
        .await
}

#[cfg(test)]
#[path = "agent_tests.rs"]
mod tests;
