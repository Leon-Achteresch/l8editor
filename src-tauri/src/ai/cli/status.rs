use super::launch::NO_ANALYTICS;
use super::{CliKind, program};
use crate::ai::profiles::ProfileId;
use serde::Serialize;
use serde_json::Value;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::Duration;

const CHECK_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliStatus {
    pub ready: bool,
    pub hint: Option<String>,
}

pub fn missing(kind: CliKind) -> String {
    match kind {
        CliKind::Codex => "Installiere Codex von OpenAI und melde dich darin mit deinem ChatGPT-Konto an.",
        CliKind::Claude => "Installiere Claude Code von Anthropic und melde dich darin mit deinem Claude-Konto an.",
    }
    .into()
}

pub fn signed_out(kind: CliKind) -> String {
    match kind {
        CliKind::Codex => "Melde dich bei Codex an: Öffne ein Terminal und führe „codex login“ aus.",
        CliKind::Claude => "Melde dich bei Claude Code an: Öffne ein Terminal und führe „claude auth login“ aus.",
    }
    .into()
}

async fn output(program: PathBuf, args: &[&str]) -> Option<String> {
    let mut command = program::command(&[program.to_string_lossy().into_owned()]);
    command.args(args).stdin(Stdio::null());
    let output = tokio::time::timeout(CHECK_TIMEOUT, command.output()).await.ok()?.ok()?;
    let text = |bytes: &[u8]| String::from_utf8_lossy(bytes).into_owned();
    Some(text(&output.stdout) + &text(&output.stderr))
}

pub(super) fn reports_signed_out(kind: CliKind, output: &str) -> bool {
    match kind {
        CliKind::Codex => output.to_ascii_lowercase().contains("not logged in"),
        CliKind::Claude => serde_json::from_str::<Value>(output.trim()).is_ok_and(|status| status["loggedIn"] == false),
    }
}

async fn check(kind: CliKind) -> CliStatus {
    let Some(program) = program::locate(kind).await else {
        return CliStatus { ready: false, hint: Some(missing(kind)) };
    };
    let args: &[&str] = match kind {
        CliKind::Codex => &["-c", NO_ANALYTICS, "login", "status"],
        CliKind::Claude => &["auth", "status"],
    };
    let signed_out_now = output(program, args).await.is_some_and(|text| reports_signed_out(kind, &text));
    CliStatus { ready: !signed_out_now, hint: signed_out_now.then(|| signed_out(kind)) }
}

pub async fn codex_models() -> Vec<String> {
    let Some(program) = program::locate(CliKind::Codex).await else { return Vec::new() };
    output(program, &["-c", NO_ANALYTICS, "debug", "models"]).await.map(|text| listed_models(&text)).unwrap_or_default()
}

pub(super) fn listed_models(output: &str) -> Vec<String> {
    let catalog = output.lines().find_map(|line| serde_json::from_str::<Value>(line).ok()).or_else(|| serde_json::from_str(output).ok());
    let models = catalog.as_ref().and_then(|catalog| catalog["models"].as_array()).cloned().unwrap_or_default();
    models.iter().filter(|model| model["visibility"] == "list").filter_map(|model| model["slug"].as_str().map(str::to_string)).collect()
}

#[tauri::command]
pub async fn ai_cli_status(profile: ProfileId) -> Result<CliStatus, String> {
    match profile.cli()? {
        Some(kind) => Ok(check(kind).await),
        None => Err("Ungültige Anfrage".into()),
    }
}
