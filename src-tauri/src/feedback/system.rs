use std::process::Command;

const FIRST_WINDOWS_11_BUILD: u32 = 22_000;

pub fn describe() -> String {
    format!("{} ({})", name(), std::env::consts::ARCH)
}

fn name() -> String {
    let found = match std::env::consts::OS {
        "windows" => output("cmd", &["/C", "ver"]).as_deref().and_then(windows_name),
        "macos" => output("sw_vers", &["-productVersion"]).map(|version| format!("macOS {}", version.trim())),
        _ => std::fs::read_to_string("/etc/os-release").ok().as_deref().and_then(linux_name),
    };
    found.unwrap_or_else(|| std::env::consts::OS.to_string())
}

fn output(program: &str, args: &[&str]) -> Option<String> {
    let mut command = Command::new(program);
    command.args(args);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(crate::ai::cli::program::CREATE_NO_WINDOW);
    }
    let output = command.output().ok().filter(|output| output.status.success())?;
    Some(String::from_utf8_lossy(&output.stdout).into_owned())
}

fn windows_name(ver: &str) -> Option<String> {
    let version = ver.split(|character: char| !(character.is_ascii_digit() || character == '.')).find(|part| part.matches('.').count() >= 2)?;
    let build: u32 = version.split('.').nth(2)?.parse().ok()?;
    let release = if build >= FIRST_WINDOWS_11_BUILD { "Windows 11" } else { "Windows 10" };
    Some(format!("{release}, Build {build}"))
}

fn linux_name(os_release: &str) -> Option<String> {
    let line = os_release.lines().find_map(|line| line.strip_prefix("PRETTY_NAME="))?;
    Some(line.trim_matches('"').to_string()).filter(|name| !name.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_reports_release_and_build() {
        assert_eq!(windows_name("\r\nMicrosoft Windows [Version 10.0.26300.1]\r\n").unwrap(), "Windows 11, Build 26300");
        assert_eq!(windows_name("Microsoft Windows [Version 10.0.19045.5000]").unwrap(), "Windows 10, Build 19045");
        assert_eq!(windows_name("unbekannt"), None);
    }

    #[test]
    fn linux_reports_the_distribution() {
        assert_eq!(linux_name("ID=ubuntu\nPRETTY_NAME=\"Ubuntu 24.04.1 LTS\"\n").unwrap(), "Ubuntu 24.04.1 LTS");
        assert_eq!(linux_name("ID=x\n"), None);
    }

    #[test]
    fn the_running_system_has_a_name() {
        assert!(describe().len() > std::env::consts::ARCH.len() + 3);
    }
}
