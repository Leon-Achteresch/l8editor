use super::agent_prompt::SYSTEM_PROMPT;
use super::answer_undo::{AnswerSteps, project_epoch};
use super::chat::{chat, endpoint};
use super::chat_tools::{ENGINE_TOOLS, is_card};
use super::cli;
use super::context;
use super::glossary::{EXPLAIN_TERM_TOOL, explain_term};
use super::guide::{self, GUIDE_PROMPT, Guidance, SHOW_STEPS_TOOL};
use super::history::compact;
use super::profiles::{Endpoint, ProfileId};
use super::provider::{Block, ChatRequest, ChatResponse, Message, StreamEvent, Tool, new_call_id};
use super::recipes::{BASICS, EDITING, RECIPES, SCENE_3D};
use super::requests::{AiRequests, CANCELLED};
use super::style_tool::{COMPARE_STYLE_TOOL, StyleTools, tools_for};
use super::turn_log::{TurnEvent, TurnLog};
use crate::agent_tools::{self, Tier};
use crate::agent_wait::{self, Call};
use crate::confirm::{Answer, CONFIRM_EVENT, CONFIRM_TIMEOUT, Confirmations};
use crate::l8engine::Engine;
use crate::undo_run::{ANSWER_LABEL, UndoRun};
use l8engine_automation::tools::Reply;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::future::Future;
use std::sync::Arc;

pub const MAX_STEPS: usize = 24;
pub const MAX_ANSWER_TOKENS: u32 = 8_192;
pub const STEP_LIMIT: &str = "Nicht ausgeführt: Die Antwort hat die Höchstzahl an Schritten erreicht.";
pub const DECLINED: &str = "Vom Nutzer abgelehnt.";
pub const UNANSWERED: &str = "Nicht ausgeführt: Die Rückfrage blieb eine Minute unbeantwortet.";
const ONE_CARD: &str = "Nicht angezeigt: Je Antwort geht nur eine Karte. Ruf das Werkzeug danach erneut auf.";
const MAX_ID_CHARS: usize = 64;
const STOPPED: &str = "Vom Nutzer abgebrochen.";
const INTERRUPTED: &str = "Unterbrochen, bevor ein Ergebnis kam.";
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
    fn respond(
        &mut self,
        request: &ChatRequest,
        on_event: impl FnMut(StreamEvent) + Send,
    ) -> impl Future<Output = Result<ChatResponse, String>> + Send;
}

pub trait ToolHost {
    fn run(&self, name: &str, input: &Value) -> impl Future<Output = Result<ToolOutput, String>> + Send;

    fn context(&self) -> impl Future<Output = Option<String>> + Send {
        async { None }
    }

    fn check_card(&self, _name: &str, _input: &Value) -> impl Future<Output = Result<(), String>> + Send {
        async { Ok(()) }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentTurn {
    pub messages: Vec<Message>,
    pub pending_results: Vec<Block>,
    pub undoable: bool,
    pub project_epoch: Option<u64>,
    pub error: Option<String>,
}

pub async fn run_turn(
    model: &mut impl Model,
    host: &impl ToolHost,
    model_name: &str,
    history: &[Message],
    log: &mut TurnLog<'_>,
) -> Result<(), String> {
    let tools = tools_for(history);
    for step in 1..=MAX_STEPS {
        let system = system_prompt(host.context().await);
        let messages: Vec<Message> = history.iter().chain(&log.messages).cloned().collect();
        let response = model
            .respond(&request(model_name, &system, &messages, &tools), |event| {
                if let StreamEvent::Text { text } = event {
                    log.delta(&text);
                }
            })
            .await?;
        let content = with_unique_ids(response.content, &messages);
        let calls: Vec<(String, String, Value)> = content.iter().filter_map(tool_use).collect();
        log.assistant(content);
        let has_card = calls.iter().any(|(_, name, _)| is_card(name));
        if calls.is_empty() || has_card || step == MAX_STEPS {
            let mut shown = false;
            for (id, name, input) in &calls {
                let result = if is_card(name) {
                    if shown {
                        Err(ONE_CARD.to_string())
                    } else if let Err(error) = host.check_card(name, input).await {
                        Err(error)
                    } else {
                        shown = true;
                        continue;
                    }
                } else if step == MAX_STEPS {
                    Err(STEP_LIMIT.to_string())
                } else {
                    call(host, name, input).await
                };
                log.pending_results.push(result_block(id, result));
            }
            if shown || !has_card || step == MAX_STEPS {
                return Ok(());
            }
            for result in std::mem::take(&mut log.pending_results) {
                log.result(result);
            }
            continue;
        }
        for (id, name, input) in &calls {
            log.result(result_block(id, call(host, name, input).await));
        }
    }
    unreachable!("the last step always returns")
}

pub(super) fn system_prompt(context: Option<String>) -> String {
    [SYSTEM_PROMPT, BASICS, RECIPES, EDITING, SCENE_3D, GUIDE_PROMPT].into_iter().map(str::to_string).chain(context).collect::<Vec<_>>().join("\n\n")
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

fn with_unique_ids(mut content: Vec<Block>, earlier: &[Message]) -> Vec<Block> {
    let used = earlier.iter().flat_map(|message| &message.content).filter_map(tool_use);
    let mut known: HashSet<String> = used.map(|(id, _, _)| id).collect();
    for block in &mut content {
        if let Block::ToolUse { id, .. } = block
            && !(is_portable_id(id) && known.insert(id.clone()))
        {
            *id = new_call_id();
        }
    }
    content
}

fn is_portable_id(id: &str) -> bool {
    (1..=MAX_ID_CHARS).contains(&id.len()) && id.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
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

pub(super) async fn call(host: &impl ToolHost, name: &str, input: &Value) -> Result<ToolOutput, String> {
    if name == EXPLAIN_TERM_TOOL {
        return explain_term(input).map(|entries| entries.to_string().into());
    }
    if !ENGINE_TOOLS.contains(&name) && name != COMPARE_STYLE_TOOL {
        return Err(format!("Unbekanntes Werkzeug `{name}`"));
    }
    host.run(name, input).await
}

pub(super) fn result_block(id: &str, result: Result<ToolOutput, String>) -> Block {
    let (content, is_error, image) = match result {
        Ok(output) => (output.text, false, output.image),
        Err(error) => (error, true, None),
    };
    Block::ToolResult { tool_use_id: id.to_string(), content, is_error, image }
}

pub struct ProviderModel(pub Endpoint);

impl Model for ProviderModel {
    async fn respond(&mut self, request: &ChatRequest, on_event: impl FnMut(StreamEvent) + Send) -> Result<ChatResponse, String> {
        chat(&self.0, request, on_event).await
    }
}

pub struct EngineTools<'a> {
    pub engine: &'a Engine,
    pub confirmations: &'a Confirmations,
    pub announce: &'a (dyn Fn(&crate::confirm::ConfirmRequest) -> Result<(), String> + Sync),
    pub changed: &'a (dyn Fn() + Sync),
    pub undo: Option<UndoRun>,
}

impl ToolHost for EngineTools<'_> {
    async fn run(&self, name: &str, input: &Value) -> Result<ToolOutput, String> {
        let tier = agent_tools::tier(name, input)?;
        agent_tools::may_change(self.engine, tier)?;
        if tier == Tier::Confirm {
            agent_tools::may_ask(self.engine, name, input).await?;
            match self.confirmations.ask(name, input, CONFIRM_TIMEOUT, self.announce).await {
                Answer::Approved => {}
                Answer::Declined => return Err(DECLINED.into()),
                Answer::Expired => return Err(UNANSWERED.into()),
            }
        }
        let call = Call { name: name.to_string(), args: agent_input(name, input), undo: self.undo.clone(), stopped: Arc::new(|| false) };
        let reply = agent_wait::run(self.engine, call).await;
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

    async fn check_card(&self, name: &str, input: &Value) -> Result<(), String> {
        if name != SHOW_STEPS_TOOL {
            return Ok(());
        }
        let input = input.clone();
        receive(self.engine.with(move |backend| guide::check(backend, &input).map(|_| ()))?).await?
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

async fn answer(profile: ProfileId, host: &impl ToolHost, model: &str, history: &[Message], log: &mut TurnLog<'_>) -> Result<(), String> {
    match profile.cli()? {
        Some(kind) => cli::run_turn(&cli::Cli::installed(kind).await?, host, model, history, log).await,
        None => run_turn(&mut ProviderModel(endpoint(profile).await?), host, model, history, log).await,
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
    guidance: Guidance,
    on_event: tauri::ipc::Channel<TurnEvent>,
) -> Result<AgentTurn, String> {
    use tauri::Emitter;
    let changed = || {
        let _ = agent_tools::notify_changed(&app);
    };
    let undo = UndoRun::labelled(ANSWER_LABEL);
    let announce = |request: &crate::confirm::ConfirmRequest| app.emit(CONFIRM_EVENT, request).map_err(|error| error.to_string());
    let tools = EngineTools { engine: &engine, confirmations: &confirmations, announce: &announce, changed: &changed, undo: Some(undo.clone()) };
    let folder = crate::mcp::config::config_dir(&app.config().identifier);
    let tools = StyleTools { tools: &tools, engine: &engine, folder };
    let host = guide::Guided { tools: &tools, guidance: &guidance };
    let emit = |event| {
        let _ = on_event.send(event);
    };
    let mut log = TurnLog::new(&emit);
    let answered = async {
        licenses.require_pro(crate::license::AGENT_LOCKED).await?;
        answer(profile, &host, &model, &messages, &mut log).await
    };
    let outcome = requests.run(&id, answered).await;
    steps.mark_replaced(&undo.begun());
    let step = receive(engine.with(move |backend| backend.session().and_then(|session| undo.only_step(session)))?).await?;
    let undoable = step.is_some();
    if let Some(step) = step {
        steps.remember(&id, step);
    }
    let project_epoch = project_epoch(&engine).await.unwrap_or_default();
    Ok(AgentTurn { project_epoch, ..finished_turn(log, outcome, undoable) })
}

pub(super) fn finished_turn(mut log: TurnLog<'_>, outcome: Result<(), String>, undoable: bool) -> AgentTurn {
    let error = outcome.err();
    if let Some(error) = &error {
        for result in std::mem::take(&mut log.pending_results) {
            log.result(result);
        }
        log.interrupt(if error == CANCELLED { STOPPED } else { INTERRUPTED });
    }
    AgentTurn { messages: log.messages, pending_results: log.pending_results, undoable, project_epoch: None, error }
}

#[cfg(test)]
#[path = "agent_tests.rs"]
mod tests;
