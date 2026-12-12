use crate::agent_tools::Tier;
use serde::{Deserialize, Serialize};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const AUDIT_FILE: &str = "mcp-audit.jsonl";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Outcome {
    Ok,
    Failed,
    Declined,
    ReadOnly,
    Unavailable,
    Locked,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuditEntry {
    pub time: u64,
    pub tool: String,
    pub tier: Option<Tier>,
    pub outcome: Outcome,
}

impl AuditEntry {
    pub fn now(tool: &str, tier: Option<Tier>, outcome: Outcome) -> Self {
        let time = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |elapsed| elapsed.as_millis() as u64);
        Self { time, tool: tool.to_string(), tier, outcome }
    }
}

pub fn audit_path(dir: &Path) -> PathBuf {
    dir.join(AUDIT_FILE)
}

pub fn record(dir: &Path, entry: &AuditEntry) -> std::io::Result<()> {
    let mut line = serde_json::to_vec(entry)?;
    line.push(b'\n');
    std::fs::create_dir_all(dir)?;
    super::config::private_options().append(true).create(true).open(audit_path(dir))?.write_all(&line)
}

const TAIL_BYTES: u64 = 256 * 1024;

pub fn tail(dir: &Path, limit: usize) -> Result<Vec<AuditEntry>, String> {
    let mut file = match std::fs::File::open(audit_path(dir)) {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(format!("Protokoll nicht lesbar: {error}")),
    };
    let read = |file: &mut std::fs::File| -> std::io::Result<(u64, Vec<u8>)> {
        let start = file.metadata()?.len().saturating_sub(TAIL_BYTES);
        file.seek(SeekFrom::Start(start))?;
        let mut bytes = Vec::new();
        file.read_to_end(&mut bytes)?;
        Ok((start, bytes))
    };
    let (start, bytes) = read(&mut file).map_err(|error| format!("Protokoll nicht lesbar: {error}"))?;
    let skip = if start > 0 { bytes.iter().position(|&byte| byte == b'\n').map_or(bytes.len(), |index| index + 1) } else { 0 };
    let text = String::from_utf8_lossy(&bytes[skip..]);
    Ok(text.lines().rev().filter_map(|line| serde_json::from_str(line).ok()).take(limit).collect())
}

pub fn clear(dir: &Path) -> Result<(), String> {
    match std::fs::remove_file(audit_path(dir)) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(format!("Protokoll nicht geleert: {error}")),
        _ => Ok(()),
    }
}

#[cfg(test)]
#[path = "audit_tests.rs"]
mod tests;
