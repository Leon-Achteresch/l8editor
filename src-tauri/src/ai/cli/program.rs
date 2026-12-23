use super::CliKind;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use tokio::process::Command;

#[cfg(windows)]
pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;
#[cfg(windows)]
const EXTENSIONS: [&str; 2] = [".exe", ".cmd"];
#[cfg(not(windows))]
const EXTENSIONS: [&str; 1] = [""];
const SHELL_TIMEOUT: Duration = Duration::from_secs(4);
const PATH_MARKER: &str = "L8EDITOR_PATH=";
const QUIET: [(&str, &str); 4] = [
    ("CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "1"),
    ("CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL", "1"),
    ("DO_NOT_TRACK", "1"),
    ("GH_TELEMETRY", "0"),
];

pub fn command(program: &[String]) -> Command {
    let (name, args) = program.split_first().map_or(("", &[][..]), |(name, args)| (name.as_str(), args));
    let mut command = Command::new(name);
    command.args(args).env_remove("CLAUDECODE").envs(QUIET).kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    #[cfg(unix)]
    command.process_group(0);
    command
}

pub async fn locate(kind: CliKind) -> Option<PathBuf> {
    locate_named(match kind {
        CliKind::Codex => "codex",
        CliKind::Claude => "claude",
    })
    .await
}

pub async fn locate_named(name: &str) -> Option<PathBuf> {
    if let Some(found) = find(name, &known_folders()) {
        return Some(found);
    }
    find(name, &login_shell_folders().await)
}

fn find(name: &str, folders: &[PathBuf]) -> Option<PathBuf> {
    folders
        .iter()
        .flat_map(|folder| EXTENSIONS.iter().map(move |extension| folder.join(format!("{name}{extension}"))))
        .find(|path| path.is_absolute() && path.is_file())
}

fn known_folders() -> Vec<PathBuf> {
    let home = crate::mcp::config::home_dir();
    let path = std::env::var_os("PATH").map(|path| std::env::split_paths(&path).collect::<Vec<_>>()).unwrap_or_default();
    let in_home = [".local/bin", ".bun/bin", ".claude/local", ".npm-global/bin", ".volta/bin"].map(|folder| home.join(folder));
    let shared = ["/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from);
    let variable = |name: &str, folder: &str| std::env::var_os(name).map(|base| Path::new(&base).join(folder));
    let windows = [variable("LOCALAPPDATA", "Programs/OpenAI/Codex/bin"), variable("APPDATA", "npm"), variable("LOCALAPPDATA", "pnpm"), variable("ProgramFiles", "GitHub CLI")];
    path.into_iter().chain(in_home).chain(shared).chain(windows.into_iter().flatten()).collect()
}

async fn login_shell_folders() -> Vec<PathBuf> {
    if cfg!(windows) {
        return Vec::new();
    }
    let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".into());
    let script = format!("printf '\\n{PATH_MARKER}%s\\n' \"$PATH\"");
    let output = command(&[shell, "-lic".into(), script]).stdin(Stdio::null()).stderr(Stdio::null()).output();
    let Ok(Ok(output)) = tokio::time::timeout(SHELL_TIMEOUT, output).await else { return Vec::new() };
    let text = String::from_utf8_lossy(&output.stdout).into_owned();
    text.lines().find_map(|line| line.strip_prefix(PATH_MARKER)).map(|path| std::env::split_paths(path).collect()).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn programs_are_found_in_folder_order_and_relative_folders_are_ignored() {
        let (first, second) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let file = format!("codex{}", EXTENSIONS[0]);
        let folders = [PathBuf::from("."), first.path().to_path_buf(), second.path().to_path_buf()];
        assert_eq!(find("codex", &folders), None);
        std::fs::write(second.path().join(&file), "").unwrap();
        assert_eq!(find("codex", &folders), Some(second.path().join(&file)));
        std::fs::write(first.path().join(&file), "").unwrap();
        assert_eq!(find("codex", &folders), Some(first.path().join(&file)));
        assert_eq!(find("claude", &folders), None);
    }
}
