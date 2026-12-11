use crate::agent_tools::Tier;
use serde::{Deserialize, Serialize};
use std::io::Write;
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

pub fn tail(dir: &Path, limit: usize) -> Vec<AuditEntry> {
    let Ok(text) = std::fs::read_to_string(audit_path(dir)) else {
        return Vec::new();
    };
    text.lines().rev().filter_map(|line| serde_json::from_str(line).ok()).take(limit).collect()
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
