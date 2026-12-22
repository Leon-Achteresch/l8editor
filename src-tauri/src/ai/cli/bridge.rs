use crate::ai::agent::ToolOutput;
use crate::ai::provider::Tool;
use crate::mcp::config::{self, EndpointFile};
use crate::mcp::endpoint::{authenticated, new_token};
use l8engine_automation::server::{PROTOCOL_VERSIONS, modern_result_fields};
use serde_json::{Value, json};
use std::net::{Ipv4Addr, TcpListener as StdListener};
use std::path::Path;
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{mpsc, oneshot};
use tokio::task::JoinSet;

const METHOD_NOT_FOUND: i64 = -32601;
const CLOSED: &str = "Die Antwort in l8editor ist beendet.";

pub struct ToolRequest {
    pub name: String,
    pub input: Value,
    pub reply: oneshot::Sender<Result<ToolOutput, String>>,
}

pub struct Bridge {
    pub requests: mpsc::Receiver<ToolRequest>,
    accepting: tauri::async_runtime::JoinHandle<()>,
}

impl Drop for Bridge {
    fn drop(&mut self) {
        self.accepting.abort();
    }
}

struct Session {
    token: String,
    tools: Vec<Tool>,
    requests: mpsc::Sender<ToolRequest>,
}

impl Bridge {
    pub fn open(folder: &Path, tools: Vec<Tool>) -> std::io::Result<Self> {
        let listener = StdListener::bind((Ipv4Addr::LOCALHOST, 0))?;
        listener.set_nonblocking(true)?;
        let token = new_token()?;
        config::write_endpoint(folder, &EndpointFile { port: listener.local_addr()?.port(), token: token.clone() })?;
        let (sender, requests) = mpsc::channel(1);
        let session = Arc::new(Session { token, tools, requests: sender });
        Ok(Self { requests, accepting: tauri::async_runtime::spawn(accept(listener, session)) })
    }
}

async fn accept(listener: StdListener, session: Arc<Session>) {
    let Ok(listener) = TcpListener::from_std(listener) else { return };
    let mut connections = JoinSet::new();
    while let Ok((stream, _)) = listener.accept().await {
        connections.spawn(serve(stream, session.clone()));
    }
}

async fn serve(stream: TcpStream, session: Arc<Session>) {
    let (read, mut write) = stream.into_split();
    let mut reader = BufReader::new(read);
    if !authenticated(&mut reader, &session.token).await {
        return;
    }
    let mut lines = reader.lines();
    while let Ok(Some(line)) = lines.next_line().await {
        let Ok(message) = serde_json::from_str::<Value>(&line) else { continue };
        let Some(reply) = session.respond(&message).await else { continue };
        if write.write_all(format!("{reply}\n").as_bytes()).await.is_err() {
            return;
        }
    }
}

impl Session {
    async fn respond(&self, message: &Value) -> Option<Value> {
        let id = message.get("id")?.clone();
        let method = message.get("method")?.as_str()?;
        let empty = json!({});
        let params = message.get("params").unwrap_or(&empty);
        let mut result = match method {
            "initialize" => initialized(params),
            "ping" => json!({}),
            "tools/list" => json!({"tools": self.tools.iter().map(descriptor).collect::<Vec<_>>()}),
            "tools/call" => self.call(params).await,
            _ => {
                let error = json!({"code": METHOD_NOT_FOUND, "message": format!("method not found: {method}")});
                return Some(json!({"jsonrpc": "2.0", "id": id, "error": error}));
            }
        };
        modern_result_fields(method, params, &mut result);
        Some(json!({"jsonrpc": "2.0", "id": id, "result": result}))
    }

    async fn call(&self, params: &Value) -> Value {
        let name = params.get("name").and_then(Value::as_str).unwrap_or_default().to_string();
        let input = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
        let (reply, answered) = oneshot::channel();
        if self.requests.send(ToolRequest { name, input, reply }).await.is_err() {
            return call_result(Err(CLOSED.into()));
        }
        call_result(answered.await.unwrap_or_else(|_| Err(CLOSED.into())))
    }
}

fn initialized(params: &Value) -> Value {
    let asked = params.get("protocolVersion").and_then(Value::as_str).unwrap_or_default();
    let version = PROTOCOL_VERSIONS.iter().find(|version| **version == asked).unwrap_or(&PROTOCOL_VERSIONS[0]);
    json!({
        "protocolVersion": version,
        "capabilities": {"tools": {"listChanged": false}},
        "serverInfo": {"name": "l8editor", "version": env!("CARGO_PKG_VERSION")},
    })
}

fn descriptor(tool: &Tool) -> Value {
    json!({"name": tool.name, "description": tool.description, "inputSchema": tool.input_schema})
}

fn call_result(result: Result<ToolOutput, String>) -> Value {
    match result {
        Ok(output) => {
            let image = output.image.map(|data| json!({"type": "image", "data": data, "mimeType": "image/png"}));
            let content: Vec<Value> = image.into_iter().chain([json!({"type": "text", "text": output.text})]).collect();
            json!({"content": content, "isError": false})
        }
        Err(error) => json!({"content": [{"type": "text", "text": error}], "isError": true}),
    }
}
