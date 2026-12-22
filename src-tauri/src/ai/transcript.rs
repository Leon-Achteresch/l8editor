use super::provider::{Block, Message, Role};
use crate::mcp::config::{config_dir, write_private};
use serde::{Deserialize, Serialize};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

const FOLDER: &str = "chats";
pub const MAX_MESSAGES: usize = 200;
const IMAGE_NOTE: &str = "[Bild aus einer früheren Sitzung]";

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transcript {
    pub messages: Vec<Message>,
    #[serde(default)]
    pub pending_results: Vec<Block>,
}

fn file_of(dir: &Path, project: &str) -> PathBuf {
    use sha2::{Digest, Sha256};
    let name: String = Sha256::digest(project.as_bytes()).iter().map(|byte| format!("{byte:02x}")).collect();
    dir.join(FOLDER).join(format!("{name}.json"))
}

fn without_image(block: Block) -> Block {
    match block {
        Block::Image { .. } => Block::Text { text: IMAGE_NOTE.into() },
        Block::ToolResult { tool_use_id, content, is_error, .. } => Block::ToolResult { tool_use_id, content, is_error, image: None },
        other => other,
    }
}

fn starts_conversation(message: &Message) -> bool {
    message.role == Role::User && !message.content.iter().any(|block| matches!(block, Block::ToolResult { .. }))
}

fn newest(mut messages: Vec<Message>) -> Vec<Message> {
    let excess = messages.len().saturating_sub(MAX_MESSAGES);
    if excess == 0 {
        return messages;
    }
    let start = messages.iter().skip(excess).position(starts_conversation).map_or(messages.len(), |offset| excess + offset);
    messages.split_off(start)
}

pub fn save(dir: &Path, project: &str, transcript: Transcript) -> Result<(), String> {
    let messages = newest(transcript.messages)
        .into_iter()
        .map(|message| Message { role: message.role, content: message.content.into_iter().map(without_image).collect() })
        .collect();
    let kept = Transcript { messages, pending_results: transcript.pending_results.into_iter().map(without_image).collect() };
    let json = serde_json::to_vec(&kept).map_err(|error| error.to_string())?;
    write_private(&file_of(dir, project), &json).map_err(|error| format!("Chatverlauf nicht gespeichert: {error}"))
}

pub fn load(dir: &Path, project: &str) -> Result<Option<Transcript>, String> {
    let bytes = match std::fs::read(file_of(dir, project)) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("Chatverlauf nicht lesbar: {error}")),
    };
    match serde_json::from_slice::<Transcript>(&bytes) {
        Ok(transcript) => Ok(Some(transcript).filter(|transcript| !transcript.messages.is_empty())),
        Err(error) => {
            eprintln!("Chatverlauf beschädigt, der Chat beginnt leer: {error}");
            Ok(None)
        }
    }
}

pub fn delete(dir: &Path, project: &str) -> Result<(), String> {
    match std::fs::remove_file(file_of(dir, project)) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(format!("Chatverlauf nicht gelöscht: {error}")),
        _ => Ok(()),
    }
}

fn app_dir(app: &tauri::AppHandle) -> PathBuf {
    config_dir(&app.config().identifier)
}

#[derive(Default)]
pub struct TranscriptFiles(tokio::sync::Mutex<()>);

#[tauri::command]
pub async fn ai_transcript_load(app: tauri::AppHandle, files: tauri::State<'_, TranscriptFiles>, project: String) -> Result<Option<Transcript>, String> {
    let _turn = files.0.lock().await;
    load(&app_dir(&app), &project)
}

#[tauri::command]
pub async fn ai_transcript_save(app: tauri::AppHandle, files: tauri::State<'_, TranscriptFiles>, project: String, transcript: Transcript) -> Result<(), String> {
    let _turn = files.0.lock().await;
    save(&app_dir(&app), &project, transcript)
}

#[tauri::command]
pub async fn ai_transcript_delete(app: tauri::AppHandle, files: tauri::State<'_, TranscriptFiles>, project: String) -> Result<(), String> {
    let _turn = files.0.lock().await;
    delete(&app_dir(&app), &project)
}

#[cfg(test)]
#[path = "transcript_tests.rs"]
mod tests;
