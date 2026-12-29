use super::*;
use crate::ai::provider::{Block, Role};
use std::time::Duration;

const PNG: &str = "iVBORw0KGgo=";

fn cli(kind: CliKind) -> Cli {
    Cli { kind, program: vec!["cli".into()], relay: vec!["C:\\Apps\\l8editor.exe".into(), "--mcp".into()], idle: Duration::from_secs(1) }
}

fn history() -> Vec<Message> {
    let image = Block::Image { media_type: "image/png".into(), data: PNG.into() };
    vec![Message { role: Role::User, content: vec![image, Block::Text { text: "Mach es \"rot\"".into() }] }]
}

fn args(launch: &Launch) -> Vec<String> {
    launch.command.as_std().get_args().map(|arg| arg.to_string_lossy().into_owned()).collect()
}

fn follows(args: &[String], flag: &str, value: &str) -> bool {
    args.windows(2).any(|pair| pair[0] == flag && pair[1] == value)
}

#[test]
fn claude_gets_only_the_app_tools_and_no_settings_of_the_user() {
    let folder = tempfile::tempdir().unwrap();
    let launch = prepare(&cli(CliKind::Claude), folder.path(), "sonnet", "System", &history()).unwrap();
    let args = args(&launch);
    assert!(follows(&args, "--tools", "") && follows(&args, "--setting-sources", ""));
    assert!(follows(&args, "--permission-mode", "dontAsk") && follows(&args, "--model", "sonnet"));
    assert!(args.contains(&"--strict-mcp-config".into()) && args.contains(&"--allowedTools=mcp__l8editor".into()));
    assert!(args.iter().all(|arg| !arg.contains("rot") && !arg.contains("dangerously")));
    let servers: Value = serde_json::from_slice(&std::fs::read(folder.path().join(SERVERS_FILE)).unwrap()).unwrap();
    let server = &servers["mcpServers"]["l8editor"];
    assert_eq!(server["command"], "C:\\Apps\\l8editor.exe");
    assert_eq!(server["args"], json!(["--mcp", folder.path().to_string_lossy()]));
    assert_eq!(std::fs::read_to_string(folder.path().join(SYSTEM_FILE)).unwrap(), "System");
    let sent: Value = serde_json::from_str(launch.input.trim()).unwrap();
    assert_eq!(sent["message"]["content"][0]["source"]["data"], PNG);
    assert_eq!(sent["message"]["content"][1]["text"], "[Bild]\nMach es \"rot\"");
    assert_eq!(launch.input.matches('\n').count(), 1);
    for (wanted, setting) in [("CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "1"), ("GH_TELEMETRY", "0")] {
        let quiet = launch.command.as_std().get_envs().any(|(name, value)| name == wanted && value.is_some_and(|value| value == setting));
        assert!(quiet, "{wanted}: started programs would send usage statistics");
    }
}

#[test]
fn codex_runs_read_only_without_shell_and_reads_the_prompt_from_stdin() {
    let folder = tempfile::tempdir().unwrap();
    let launch = prepare(&cli(CliKind::Codex), folder.path(), DEFAULT_MODEL, "System", &history()).unwrap();
    let args = args(&launch);
    assert_eq!(args.first().map(String::as_str), Some("exec"));
    assert_eq!(args.last().map(String::as_str), Some("-"));
    assert!(follows(&args, "--sandbox", "read-only") && follows(&args, "-c", "approval_policy='never'"));
    for feature in ["shell_tool", "unified_exec", "multi_agent", "apps", "plugins", "hooks"] {
        assert!(follows(&args, "--disable", feature), "{feature}");
    }
    for flag in ["--ephemeral", "--ignore-user-config", "--ignore-rules", "--no-subagents"] {
        assert!(args.contains(&flag.into()), "{flag}");
    }
    for setting in ["analytics.enabled=false", "feedback.enabled=false"] {
        assert!(follows(&args, "-c", setting), "{setting}");
    }
    assert!(!args.contains(&"--model".into()));
    assert!(follows(&args, "-c", "mcp_servers.l8editor.command='C:\\Apps\\l8editor.exe'"));
    let image = args.iter().find_map(|arg| arg.strip_prefix("--image=")).unwrap();
    assert_eq!(std::fs::read(image).unwrap(), b"\x89PNG\r\n\x1a\n");
    assert_eq!(launch.input, "[Bild]\nMach es \"rot\"");
}

#[test]
fn only_the_studio_sets_effort_and_longer_waits() {
    let folder = tempfile::tempdir().unwrap();
    let turn = serde_json::from_value(json!({"thread": "a", "approval": "auto", "effort": "high", "plan": false})).unwrap();
    let studio = crate::studio::turn::rules(&[], &turn);
    let env = |launch: &Launch, name: &str| launch.command.as_std().get_envs().find(|(key, _)| *key == name).and_then(|(_, value)| value.map(|value| value.to_string_lossy().into_owned()));
    let claude = prepare_by(&studio, &cli(CliKind::Claude), folder.path(), "sonnet", "System", &history()).unwrap();
    assert!(follows(&args(&claude), "--effort", "high"));
    assert_eq!(env(&claude, "MCP_TOOL_TIMEOUT").as_deref(), Some("3600000"));
    let codex = prepare_by(&studio, &cli(CliKind::Codex), folder.path(), DEFAULT_MODEL, "System", &history()).unwrap();
    assert!(follows(&args(&codex), "-c", "model_reasoning_effort='high'") && follows(&args(&codex), "-c", "mcp_servers.l8editor.tool_timeout_sec=3600"));
    for kind in [CliKind::Claude, CliKind::Codex] {
        let chat = prepare(&cli(kind), folder.path(), "sonnet", "System", &history()).unwrap();
        assert!(args(&chat).iter().all(|arg| !arg.contains("effort")) && env(&chat, "MCP_TOOL_TIMEOUT").is_none() && env(&chat, "ENABLE_TOOL_SEARCH").is_none());
        assert_eq!(follows(&args(&chat), "-c", "mcp_servers.l8editor.tool_timeout_sec=600"), kind == CliKind::Codex);
    }
}

#[test]
fn paths_survive_as_toml_text() {
    assert_eq!(toml_text("C:\\Users\\a"), "'C:\\Users\\a'");
    assert_eq!(toml_text("C:\\O'Brien\\a"), "\"C:\\\\O'Brien\\\\a\"");
}
