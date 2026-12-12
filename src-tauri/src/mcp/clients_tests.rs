use super::*;

const EXE: &str = "/Applications/l8editor.app/Contents/MacOS/l8editor";

fn temp_paths() -> (tempfile::TempDir, Paths) {
    let root = tempfile::tempdir().unwrap();
    let paths = Paths { home: root.path().join("home"), app_support: root.path().join("support") };
    std::fs::create_dir_all(&paths.home).unwrap();
    std::fs::create_dir_all(&paths.app_support).unwrap();
    (root, paths)
}

fn client(paths: &Paths, id: &str) -> McpClient {
    list(paths).into_iter().find(|client| client.id == id).unwrap()
}

fn read(path: &Path) -> Value {
    serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap()
}

const FOREIGN: &str = r#"{
  "numStartups": 3,
  "projects": {
    "/work": {
      "allowedTools": []
    }
  },
  "mcpServers": {
    "zeta": {
      "command": "zeta-server"
    },
    "alpha": {
      "command": "npx",
      "args": [
        "alpha"
      ],
      "env": {
        "TOKEN": "secret"
      }
    }
  },
  "autoUpdates": false
}
"#;

#[test]
fn register_and_remove_touch_only_the_own_entry() {
    let (_root, paths) = temp_paths();
    let config = paths.home.join(".claude.json");
    std::fs::write(&config, FOREIGN).unwrap();
    assert!(client(&paths, "claude-code").installed);
    assert!(!client(&paths, "claude-code").registered);

    register(&paths, "claude-code", true, Path::new(EXE)).unwrap();
    let root = read(&config);
    assert_eq!(root["mcpServers"]["l8editor"], json!({ "command": EXE, "args": ["--mcp"] }));
    let mut expected: Value = serde_json::from_str(FOREIGN).unwrap();
    expected["mcpServers"]["l8editor"] = root["mcpServers"]["l8editor"].clone();
    assert_eq!(root, expected);
    assert!(client(&paths, "claude-code").registered);
    assert_eq!(std::fs::read_to_string(sibling(&config, BACKUP_SUFFIX)).unwrap(), FOREIGN);

    register(&paths, "claude-code", false, Path::new(EXE)).unwrap();
    assert_eq!(std::fs::read_to_string(&config).unwrap(), FOREIGN);
    assert!(!client(&paths, "claude-code").registered);
}

#[test]
fn removing_keeps_the_order_of_the_remaining_servers() {
    let (_root, paths) = temp_paths();
    let config = paths.home.join(".cursor/mcp.json");
    std::fs::create_dir_all(config.parent().unwrap()).unwrap();
    let text = "{\n  \"mcpServers\": {\n    \"zeta\": {},\n    \"l8editor\": {},\n    \"alpha\": {},\n    \"beta\": {}\n  }\n}\n";
    std::fs::write(&config, text).unwrap();
    std::fs::write(paths.home.join(".cursor/mcp.json.bak"), "own backup").unwrap();
    register(&paths, "cursor", false, Path::new(EXE)).unwrap();
    let servers: Vec<String> = read(&config)["mcpServers"].as_object().unwrap().keys().cloned().collect();
    assert_eq!(servers, ["zeta", "alpha", "beta"]);
    assert_eq!(std::fs::read_to_string(paths.home.join(".cursor/mcp.json.bak")).unwrap(), "own backup");
}

#[test]
fn a_concurrent_change_is_never_overwritten() {
    let (_root, paths) = temp_paths();
    let config = paths.home.join(".claude.json");
    std::fs::write(&config, FOREIGN).unwrap();
    let next = updated_config(&config, Some(FOREIGN.as_bytes()), true, Path::new(EXE)).unwrap().unwrap();
    std::fs::write(&config, "{\"changed\": true}").unwrap();
    assert!(!write_config(&config, &next, Some(FOREIGN.as_bytes())).unwrap());
    assert_eq!(std::fs::read_to_string(&config).unwrap(), "{\"changed\": true}");
    assert!(!sibling(&config, ".l8editor.tmp").exists());
}

#[test]
fn clients_use_their_own_config_locations() {
    let (_root, paths) = temp_paths();
    assert!(!client(&paths, "cursor").installed);
    register(&paths, "cursor", true, Path::new(EXE)).unwrap();
    assert_eq!(read(&paths.home.join(".cursor/mcp.json"))["mcpServers"]["l8editor"]["command"], EXE);
    register(&paths, "claude-desktop", true, Path::new(EXE)).unwrap();
    let desktop = paths.app_support.join("Claude/claude_desktop_config.json");
    assert_eq!(read(&desktop)["mcpServers"]["l8editor"]["args"], json!(["--mcp"]));
    assert!(client(&paths, "claude-desktop").installed && client(&paths, "claude-desktop").registered);
}

#[test]
fn removing_an_absent_entry_creates_no_file() {
    let (_root, paths) = temp_paths();
    register(&paths, "claude-desktop", false, Path::new(EXE)).unwrap();
    assert!(!paths.app_support.join("Claude").exists());
}

#[test]
fn broken_configs_stay_untouched() {
    let (_root, paths) = temp_paths();
    let config = paths.home.join(".claude.json");
    for broken in ["{broken", "[1, 2]", r#"{"mcpServers": []}"#] {
        std::fs::write(&config, broken).unwrap();
        assert!(register(&paths, "claude-code", true, Path::new(EXE)).is_err());
        assert_eq!(std::fs::read_to_string(&config).unwrap(), broken);
    }
    assert!(register(&paths, "unknown", true, Path::new(EXE)).is_err());
}

#[cfg(unix)]
#[test]
fn keeps_permissions_and_follows_symlinks() {
    use std::os::unix::fs::PermissionsExt;
    let (root, paths) = temp_paths();
    let target = root.path().join("dotfiles.json");
    std::fs::write(&target, FOREIGN).unwrap();
    std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o640)).unwrap();
    std::os::unix::fs::symlink(&target, paths.home.join(".claude.json")).unwrap();

    register(&paths, "claude-code", true, Path::new(EXE)).unwrap();
    assert!(std::fs::symlink_metadata(paths.home.join(".claude.json")).unwrap().file_type().is_symlink());
    assert_eq!(read(&target)["mcpServers"]["l8editor"]["command"], EXE);
    assert_eq!(std::fs::metadata(&target).unwrap().permissions().mode() & 0o777, 0o640);
}

#[test]
fn server_command_quotes_paths_with_spaces() {
    assert_eq!(server_command(Path::new("/opt/l8editor")), "/opt/l8editor --mcp");
    assert_eq!(
        server_command(Path::new("C:/Program Files/l8editor/l8editor.exe")),
        "\"C:/Program Files/l8editor/l8editor.exe\" --mcp"
    );
}
