use super::bridge::{Bridge, ToolRequest};
use crate::ai::agent::{EngineTools, ToolOutput, call};
use crate::ai::provider::{Block, Message, Role};
use crate::ai::style_tool::{StyleTools, tools_for};
use crate::confirm::{ConfirmRequest, Confirmations};
use crate::l8engine::Engine;
use crate::reference::command::KEY_LABEL;
use std::path::PathBuf;

const EXPORT: &str = "lab_export";
const STOP: &str = "lab_stop";

fn decline(_: &ConfirmRequest) -> Result<(), String> {
    Err("Kein Fenster".into())
}

#[test]
#[ignore = "braucht L8_REFERENCE_HOST als Ordner und läuft, bis lab_stop kommt"]
fn offers_the_chat_tools_to_a_model_outside_the_app() {
    let folder = PathBuf::from(std::env::var("L8_REFERENCE_HOST").unwrap());
    let engine = Engine::start().unwrap();
    let confirmations = Confirmations::default();
    let tools = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: None };
    let host = StyleTools { tools: &tools, engine: &engine, folder: folder.clone() };
    let history = [Message { role: Role::User, content: vec![Block::Text { text: KEY_LABEL.into() }] }];
    tauri::async_runtime::block_on(async {
        let mut bridge = Bridge::open(&folder, tools_for(&history)).unwrap();
        while let Some(ToolRequest { name, input, reply }) = bridge.requests.recv().await {
            let result = match name.as_str() {
                STOP => break,
                EXPORT => engine.call("renderQueue.export".into(), input).map(|value| ToolOutput::from(value.to_string())),
                _ => call(&host, &name, &input).await,
            };
            let _ = reply.send(result);
        }
    });
}
