use super::audit::{self, AuditEntry, Outcome};
use crate::agent_tools::{self, Tier};
use crate::agent_wait::{self, Call, STOPPED};
use crate::ai::answer_undo::reply;
use crate::confirm::Answer;
use crate::l8engine::Engine;
use crate::undo_run::{PROGRAM_LABEL, UndoRun};
use l8engine_automation::server::{call_result, modern_result_fields};
use l8engine_automation::tools;
use serde_json::{Value, json};
use std::future::Future;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

pub const READ_ONLY: &str = "l8editor MCP ist im Nur-Lesen-Modus. In l8editor unter Einstellungen auf Bearbeiten umstellen.";
pub const DECLINED: &str = "Der Nutzer hat den Aufruf in l8editor abgelehnt.";
pub const UNANSWERED: &str = "Die Rückfrage in l8editor blieb eine Minute unbeantwortet.";
pub const CLOSED: &str = "l8editor MCP wurde während der Rückfrage ausgeschaltet.";
const MAX_LOGGED_NAME: usize = 64;
const PARSE_ERROR: i64 = -32700;
const INVALID_REQUEST: i64 = -32600;
const INVALID_PARAMS: i64 = -32602;
const INTERNAL_ERROR: i64 = -32603;

pub trait Ui: Send + Sync + 'static {
    fn confirm(&self, tool: &str, args: &Value) -> impl Future<Output = Answer> + Send;
    fn may_edit(&self) -> impl Future<Output = Result<(), String>> + Send;
    fn changed(&self);
}

pub struct Host<U> {
    pub engine: Engine,
    pub dir: PathBuf,
    pub read_only: Arc<AtomicBool>,
    pub open: Arc<AtomicBool>,
    pub ui: U,
}

pub struct Client {
    undo: UndoRun,
    pub cancelled: Arc<AtomicBool>,
}

impl Default for Client {
    fn default() -> Self {
        Self { undo: UndoRun::labelled(PROGRAM_LABEL), cancelled: Arc::default() }
    }
}

struct Called {
    tier: Option<Tier>,
    outcome: Outcome,
    result: Value,
}

impl<U: Ui> Host<U> {
    pub async fn respond_line(&self, line: &str, client: &Client) -> Option<String> {
        let line = line.trim();
        if line.is_empty() {
            return None;
        }
        let reply = match serde_json::from_str::<Value>(line) {
            Ok(message) => self.respond(message, client).await?,
            Err(error) => rpc_error(Value::Null, PARSE_ERROR, &format!("parse error: {error}")),
        };
        Some(reply.to_string())
    }

    async fn respond(&self, message: Value, client: &Client) -> Option<Value> {
        let Value::Array(batch) = message else {
            return self.respond_one(message, client).await;
        };
        if batch.is_empty() {
            return Some(rpc_error(Value::Null, INVALID_REQUEST, "empty batch"));
        }
        let mut replies = Vec::new();
        for item in batch {
            replies.extend(self.respond_one(item, client).await);
        }
        (!replies.is_empty()).then_some(Value::Array(replies))
    }

    async fn respond_one(&self, message: Value, client: &Client) -> Option<Value> {
        if message.is_array() {
            return Some(rpc_error(Value::Null, INVALID_REQUEST, "nested batch"));
        }
        let method = message.get("method").and_then(Value::as_str).unwrap_or_default().to_string();
        let id = message.get("id").cloned();
        if method == "tools/call" {
            return Some(self.tool_call(id?, message.get("params").unwrap_or(&json!({})), client).await);
        }
        let handled = match self.engine.serve(move |server| server.handle(&message)) {
            Ok(receiver) => reply(receiver).await,
            Err(error) => Err(error),
        };
        let mut answer = match handled {
            Ok(answer) => answer?,
            Err(error) => return id.map(|id| rpc_error(id, INTERNAL_ERROR, &error)),
        };
        if method == "tools/list" {
            self.offer_tools(&mut answer);
        }
        Some(answer)
    }

    fn offer_tools(&self, answer: &mut Value) {
        let read_only = self.read_only.load(Ordering::Relaxed);
        if let Some(list) = answer.pointer_mut("/result/tools").and_then(Value::as_array_mut) {
            list.retain(|tool| {
                let name = tool.get("name").and_then(Value::as_str).unwrap_or_default();
                agent_tools::tier(name, &json!({})).is_ok_and(|tier| !read_only || tier == Tier::Read)
            });
        }
    }

    async fn tool_call(&self, id: Value, params: &Value, client: &Client) -> Value {
        let Some(name) = params.get("name").and_then(Value::as_str) else {
            return rpc_error(id, INVALID_PARAMS, "missing tool `name`");
        };
        let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
        let Called { tier, outcome, mut result } = self.call(name, args, client).await;
        let logged: String = name.chars().take(MAX_LOGGED_NAME).collect();
        if let Err(error) = audit::record(&self.dir, &AuditEntry::now(&logged, tier, outcome)) {
            eprintln!("MCP-Protokoll nicht geschrieben: {error}");
        }
        modern_result_fields("tools/call", params, &mut result);
        json!({"jsonrpc": "2.0", "id": id, "result": result})
    }

    async fn call(&self, name: &str, args: Value, client: &Client) -> Called {
        let tier = match agent_tools::tier(name, &args) {
            Ok(tier) => tier,
            Err(error) => return refused(None, Outcome::Unavailable, &error),
        };
        if let Some(problem) = tools::find(name).and_then(|tool| tool.unknown_arg(&args)) {
            return refused(Some(tier), Outcome::Failed, &problem);
        }
        if tier != Tier::Read && self.read_only.load(Ordering::Relaxed) {
            return refused(Some(tier), Outcome::ReadOnly, READ_ONLY);
        }
        if let Err(error) = agent_tools::may_change(&self.engine, tier) {
            return refused(Some(tier), Outcome::Locked, &error);
        }
        if tier != Tier::Read
            && let Err(locked) = self.ui.may_edit().await
        {
            return refused(Some(tier), Outcome::Locked, &locked);
        }
        let mut epoch = None;
        if tier == Tier::Confirm {
            match agent_tools::may_ask(&self.engine, name, &args).await {
                Ok(asked_in) => epoch = Some(asked_in),
                Err(error) => return refused(Some(tier), Outcome::Failed, &error),
            }
            match self.ui.confirm(name, &args).await {
                Answer::Approved => {}
                Answer::Declined => return refused(Some(tier), Outcome::Declined, DECLINED),
                Answer::Expired => return refused(Some(tier), Outcome::Declined, UNANSWERED),
            }
            if !self.open.load(Ordering::Relaxed) {
                return refused(Some(tier), Outcome::Declined, CLOSED);
            }
            if self.read_only.load(Ordering::Relaxed) {
                return refused(Some(tier), Outcome::ReadOnly, READ_ONLY);
            }
            if client.cancelled.load(Ordering::Relaxed) {
                return refused(Some(tier), Outcome::Declined, STOPPED);
            }
        }
        let (cancelled, open) = (client.cancelled.clone(), self.open.clone());
        let stopped = Arc::new(move || cancelled.load(Ordering::Relaxed) || !open.load(Ordering::Relaxed));
        let ran = agent_wait::run(&self.engine, Call { name: name.to_string(), args, undo: Some(client.undo.clone()), epoch, stopped }).await;
        if tier != Tier::Read {
            self.ui.changed();
        }
        match ran {
            Ok(done) => {
                let result = call_result(Ok(done));
                let outcome = if result["isError"] == true { Outcome::Failed } else { Outcome::Ok };
                Called { tier: Some(tier), outcome, result }
            }
            Err(error) => refused(Some(tier), Outcome::Failed, &error),
        }
    }
}

fn refused(tier: Option<Tier>, outcome: Outcome, message: &str) -> Called {
    Called { tier, outcome, result: json!({"content": [{"type": "text", "text": message}], "isError": true}) }
}

fn rpc_error(id: Value, code: i64, message: &str) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": message}})
}
