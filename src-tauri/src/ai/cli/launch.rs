use super::{Cli, CliKind, DEFAULT_MODEL, conversation, program};
use crate::ai::provider::Message;
use crate::ai::rules::Rules;
use crate::mcp::config::write_private;
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use tokio::process::Command;

pub(super) const SERVER: &str = "l8editor";
const SYSTEM_FILE: &str = "system.md";
const SERVERS_FILE: &str = "servers.json";
const WORK_FOLDER: &str = "work";
const STARTUP_TIMEOUT_SECONDS: u32 = 60;
const TOOL_TIMEOUT_SECONDS: u32 = 600;
const CLAUDE_RESULT_TOKENS: &str = "60000";
const CODEX_DISABLED: [&str; 17] = [
    "shell_tool",
    "unified_exec",
    "multi_agent",
    "apps",
    "plugins",
    "remote_plugin",
    "hooks",
    "goals",
    "memories",
    "image_generation",
    "browser_use",
    "browser_use_external",
    "browser_use_full_cdp_access",
    "in_app_browser",
    "computer_use",
    "view_image",
    "tool_suggest",
];
pub(super) const NO_ANALYTICS: &str = "analytics.enabled=false";
const CODEX_SETTINGS: [&str; 9] = [
    NO_ANALYTICS,
    "feedback.enabled=false",
    "web_search='disabled'",
    "approval_policy='never'",
    "skills.include_instructions=false",
    "skills.bundled.enabled=false",
    "project_doc_max_bytes=0",
    "include_environment_context=false",
    "include_permissions_instructions=false",
];

pub struct Launch {
    pub command: Command,
    pub input: String,
}

#[cfg(test)]
fn prepare(cli: &Cli, folder: &Path, model: &str, system: &str, history: &[Message]) -> std::io::Result<Launch> {
    prepare_by(&Rules::chat(history), cli, folder, model, system, history)
}

pub fn prepare_by(rules: &Rules, cli: &Cli, folder: &Path, model: &str, system: &str, history: &[Message]) -> std::io::Result<Launch> {
    let work = folder.join(WORK_FOLDER);
    std::fs::create_dir_all(&work)?;
    let system_file = folder.join(SYSTEM_FILE);
    write_private(&system_file, system.as_bytes())?;
    let mut command = program::command(&cli.program);
    command.current_dir(&work);
    let input = match cli.kind {
        CliKind::Codex => codex(&mut command, rules, cli, folder, &work, &system_file, history)?,
        CliKind::Claude => claude(&mut command, rules, cli, folder, &system_file, history)?,
    };
    if model != DEFAULT_MODEL {
        command.args(["--model", model]);
    }
    if cli.kind == CliKind::Codex {
        command.arg("-");
    }
    Ok(Launch { command, input })
}

fn relay(cli: &Cli, folder: &Path) -> (String, Vec<String>) {
    let (program, args) = cli.relay.split_first().map_or((String::new(), &[][..]), |(program, args)| (program.clone(), args));
    (program, args.iter().cloned().chain([folder.to_string_lossy().into_owned()]).collect())
}

fn claude(command: &mut Command, rules: &Rules, cli: &Cli, folder: &Path, system: &Path, history: &[Message]) -> std::io::Result<String> {
    let (program, args) = relay(cli, folder);
    let servers = folder.join(SERVERS_FILE);
    write_private(&servers, json!({"mcpServers": {SERVER: {"command": program, "args": args}}}).to_string().as_bytes())?;
    command
        .args(["--print", "--verbose", "--input-format", "stream-json", "--output-format", "stream-json", "--include-partial-messages"])
        .args(["--no-session-persistence", "--disable-slash-commands", "--setting-sources", "", "--tools", ""])
        .args(["--strict-mcp-config", "--permission-mode", "dontAsk"])
        .arg(format!("--allowedTools=mcp__{SERVER}"))
        .arg("--mcp-config")
        .arg(&servers)
        .arg("--system-prompt-file")
        .arg(system)
        .env("CLAUDE_CODE_DISABLE_BACKGROUND_TASKS", "1");
    if let Some(effort) = rules.effort {
        command.args(["--effort", effort.name()]);
    }
    if let Some(timeout) = rules.tool_timeout {
        let patience = timeout.as_millis().to_string();
        command.env("MCP_TOOL_TIMEOUT", &patience).env("CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT", &patience);
        command.env("ENABLE_TOOL_SEARCH", "false").env("MAX_MCP_OUTPUT_TOKENS", CLAUDE_RESULT_TOKENS);
    }
    let images = conversation::images(history)
        .into_iter()
        .map(|(media_type, data)| json!({"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}}));
    let content: Vec<Value> = images.chain([json!({"type": "text", "text": conversation::prompt_by(rules, history)})]).collect();
    Ok(format!("{}\n", json!({"type": "user", "message": {"role": "user", "content": content}})))
}

fn codex(command: &mut Command, rules: &Rules, cli: &Cli, folder: &Path, work: &Path, system: &Path, history: &[Message]) -> std::io::Result<String> {
    let tool_timeout = rules.tool_timeout.map_or(TOOL_TIMEOUT_SECONDS, |timeout| timeout.as_secs() as u32);
    let (program, args) = relay(cli, folder);
    command
        .args(["exec", "--json", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "--no-subagents"])
        .args(["--sandbox", "read-only", "--cd"])
        .arg(work);
    for feature in CODEX_DISABLED {
        command.args(["--disable", feature]);
    }
    let args = args.iter().map(|arg| toml_text(arg)).collect::<Vec<_>>().join(",");
    let settings = [
        format!("model_instructions_file={}", toml_text(&system.to_string_lossy())),
        format!("mcp_servers.{SERVER}.command={}", toml_text(&program)),
        format!("mcp_servers.{SERVER}.args=[{args}]"),
        format!("mcp_servers.{SERVER}.required=true"),
        format!("mcp_servers.{SERVER}.startup_timeout_sec={STARTUP_TIMEOUT_SECONDS}"),
        format!("mcp_servers.{SERVER}.tool_timeout_sec={tool_timeout}"),
        format!("mcp_servers.{SERVER}.default_tools_approval_mode='approve'"),
    ];
    for setting in CODEX_SETTINGS.iter().map(ToString::to_string).chain(settings) {
        command.args(["-c", &setting]);
    }
    if let Some(effort) = rules.effort {
        command.args(["-c", &format!("model_reasoning_effort='{}'", effort.name())]);
    }
    for path in image_files(folder, history)? {
        command.arg(format!("--image={}", path.to_string_lossy()));
    }
    Ok(conversation::prompt_by(rules, history))
}

fn image_files(folder: &Path, history: &[Message]) -> std::io::Result<Vec<PathBuf>> {
    let images = conversation::images(history).into_iter().enumerate();
    images
        .map(|(index, (media_type, data))| {
            let extension = media_type.rsplit('/').next().filter(|name| name.chars().all(|letter| letter.is_ascii_alphanumeric())).unwrap_or("png");
            let path = folder.join(format!("image-{index}.{extension}"));
            let bytes = l8engine_automation::base64::decode(data).ok_or_else(|| std::io::Error::other("Bild ist beschädigt"))?;
            write_private(&path, &bytes)?;
            Ok(path)
        })
        .collect()
}

fn toml_text(text: &str) -> String {
    if text.contains('\'') {
        return Value::String(text.to_string()).to_string();
    }
    format!("'{text}'")
}

#[cfg(test)]
#[path = "launch_tests.rs"]
mod tests;
