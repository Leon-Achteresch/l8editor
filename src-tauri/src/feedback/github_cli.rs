use super::REPOSITORY;
use super::issues::LIMITED;
use crate::ai::cli::program;
use serde_json::{Value, json};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::AsyncWriteExt;

const NAME: &str = "gh";
const HOST: &str = "github.com";
const STATUS_TIMEOUT: Duration = Duration::from_secs(10);
pub const SEND_TIMEOUT: Duration = Duration::from_secs(30);
pub const SIGNED_OUT: &str = "Die GitHub-CLI ist abgemeldet. Öffne die Meldung stattdessen auf GitHub.";
pub const REFUSED: &str = "GitHub hat die Meldung nicht angenommen. Öffne sie stattdessen auf GitHub.";

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Bug,
    Idea,
}

impl Kind {
    fn label(self) -> &'static str {
        match self {
            Self::Bug => "bug",
            Self::Idea => "enhancement",
        }
    }
}

#[derive(Debug, PartialEq)]
pub enum Failure {
    Refused(String),
    Unknown,
}

fn command(program: &[String], args: &[&str]) -> tokio::process::Command {
    let mut command = program::command(program);
    command.args(args).env("GH_PROMPT_DISABLED", "1").env("GH_NO_UPDATE_NOTIFIER", "1").env("NO_COLOR", "1");
    command
}

pub async fn installed() -> Option<Vec<String>> {
    let program = program::locate_named(NAME).await?;
    Some(vec![program.to_string_lossy().into_owned()])
}

pub async fn signed_in(program: &[String]) -> bool {
    let mut check = command(program, &["auth", "status", "--hostname", HOST]);
    let status = check.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
    matches!(tokio::time::timeout(STATUS_TIMEOUT, status).await, Ok(Ok(status)) if status.success())
}

pub async fn create(program: &[String], kind: Kind, title: &str, body: &str, limit: Duration) -> Result<u64, Failure> {
    let path = format!("repos/{REPOSITORY}/issues");
    let mut command = command(program, &["api", &path, "--hostname", HOST, "--method", "POST", "--input", "-"]);
    let spawned = command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn();
    let mut child = spawned.map_err(|_| Failure::Refused(REFUSED.into()))?;
    let payload = json!({"title": title, "body": body, "labels": [kind.label()]}).to_string();
    let answered = async {
        if let Some(mut input) = child.stdin.take() {
            let _ = input.write_all(payload.as_bytes()).await;
            let _ = input.shutdown().await;
        }
        child.wait_with_output().await
    };
    let Ok(Ok(output)) = tokio::time::timeout(limit, answered).await else {
        return Err(Failure::Unknown);
    };
    let number = output.status.success().then(|| created_number(&output.stdout)).flatten();
    number.ok_or_else(|| failure(&String::from_utf8_lossy(&output.stderr)))
}

fn created_number(output: &[u8]) -> Option<u64> {
    let text = String::from_utf8_lossy(output);
    let start = text.find('{')?;
    let answer = serde_json::Deserializer::from_str(&text[start..]).into_iter::<Value>().next()?.ok()?;
    answer["number"].as_u64()
}

fn failure(errors: &str) -> Failure {
    let errors = errors.to_ascii_lowercase();
    let status = errors.split("(http ").nth(1).and_then(|rest| rest.get(..3)).and_then(|code| code.parse::<u16>().ok());
    match status {
        Some(429) => Failure::Refused(LIMITED.into()),
        Some(_) if errors.contains("rate limit") => Failure::Refused(LIMITED.into()),
        Some(401) => Failure::Refused(SIGNED_OUT.into()),
        Some(400..=499) => Failure::Refused(REFUSED.into()),
        None if errors.contains("gh auth login") => Failure::Refused(SIGNED_OUT.into()),
        _ => Failure::Unknown,
    }
}

#[cfg(test)]
mod tests {
    use super::super::fake_gh;
    use super::*;

    const LIMIT: Duration = Duration::from_secs(20);

    fn send(scenario: &str, limit: Duration) -> Result<u64, Failure> {
        let body = "### Beschreibung\nÄrger mit \"Anführungszeichen\" & 🎬\n";
        tauri::async_runtime::block_on(create(&fake_gh::program(scenario), Kind::Bug, "Zoom springt 🎬", body, limit))
    }

    #[test]
    fn a_signed_in_cli_is_ready_and_a_signed_out_one_is_not() {
        let ready = |scenario: &str| tauri::async_runtime::block_on(signed_in(&fake_gh::program(scenario)));
        assert!(ready("success"));
        assert!(!ready("signed-out"));
        assert!(!tauri::async_runtime::block_on(signed_in(&["gibt-es-nicht-l8".to_string()])));
    }

    #[test]
    fn an_issue_reaches_the_cli_unchanged_and_returns_its_number() {
        assert_eq!(send("success", LIMIT), Ok(41));
    }

    #[test]
    fn refusals_limits_and_silence_are_told_apart() {
        assert_eq!(send("refused", LIMIT), Err(Failure::Refused(REFUSED.into())));
        assert_eq!(send("signed-out", LIMIT), Err(Failure::Refused(SIGNED_OUT.into())));
        assert_eq!(send("limit", LIMIT), Err(Failure::Refused(LIMITED.into())));
        assert_eq!(send("offline", LIMIT), Err(Failure::Unknown));
        assert_eq!(send("silent", Duration::from_secs(2)), Err(Failure::Unknown));
    }
}
