use super::config::{app_support_dir, home_dir, private_options};
use serde::Serialize;
use serde_json::{Map, Value, json};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

const SERVER_KEY: &str = "l8editor";
const SERVERS_KEY: &str = "mcpServers";

struct ClientSpec {
    id: &'static str,
    name: &'static str,
    marker: &'static str,
    config: &'static str,
    app_support: bool,
}

const CLIENTS: &[ClientSpec] = &[
    ClientSpec {
        id: "claude-desktop",
        name: "Claude Desktop",
        marker: "Claude",
        config: "Claude/claude_desktop_config.json",
        app_support: true,
    },
    ClientSpec { id: "claude-code", name: "Claude Code", marker: ".claude", config: ".claude.json", app_support: false },
    ClientSpec { id: "cursor", name: "Cursor", marker: ".cursor", config: ".cursor/mcp.json", app_support: false },
];

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpClient {
    pub id: String,
    pub name: String,
    pub config_path: String,
    pub installed: bool,
    pub registered: bool,
}

pub struct Paths {
    pub home: PathBuf,
    pub app_support: PathBuf,
}

impl Paths {
    pub fn system() -> Self {
        Self { home: home_dir(), app_support: app_support_dir() }
    }

    fn base(&self, spec: &ClientSpec) -> &Path {
        if spec.app_support { &self.app_support } else { &self.home }
    }
}

fn spec(id: &str) -> Result<&'static ClientSpec, String> {
    CLIENTS.iter().find(|spec| spec.id == id).ok_or_else(|| format!("Unbekannter Client: {id}"))
}

fn read_config(path: &Path) -> Result<Map<String, Value>, String> {
    let bytes = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Map::new()),
        Err(error) => return Err(format!("{}: {error}", path.display())),
    };
    if bytes.iter().all(u8::is_ascii_whitespace) {
        return Ok(Map::new());
    }
    match serde_json::from_slice(&bytes) {
        Ok(Value::Object(root)) => Ok(root),
        Ok(_) => Err(format!("{} ist kein JSON-Objekt", path.display())),
        Err(error) => Err(format!("{}: {error}", path.display())),
    }
}

fn is_registered(path: &Path) -> bool {
    read_config(path).is_ok_and(|root| root.get(SERVERS_KEY).and_then(|servers| servers.get(SERVER_KEY)).is_some())
}

pub fn list(paths: &Paths) -> Vec<McpClient> {
    CLIENTS
        .iter()
        .map(|spec| {
            let base = paths.base(spec);
            let config = base.join(spec.config);
            McpClient {
                id: spec.id.into(),
                name: spec.name.into(),
                config_path: config.display().to_string(),
                installed: base.join(spec.marker).exists() || config.exists(),
                registered: is_registered(&config),
            }
        })
        .collect()
}

pub fn register(paths: &Paths, id: &str, on: bool, exe: &Path) -> Result<(), String> {
    let spec = spec(id)?;
    let configured = paths.base(spec).join(spec.config);
    let path = std::fs::canonicalize(&configured).unwrap_or(configured);
    let mut root = read_config(&path)?;
    if !on && root.get(SERVERS_KEY).and_then(|servers| servers.get(SERVER_KEY)).is_none() {
        return Ok(());
    }
    let Value::Object(servers) = root.entry(SERVERS_KEY).or_insert_with(|| json!({})) else {
        return Err(format!("{}: {SERVERS_KEY} ist kein JSON-Objekt", path.display()));
    };
    if on {
        servers.insert(SERVER_KEY.into(), json!({ "command": exe.display().to_string(), "args": ["--mcp"] }));
    } else {
        servers.remove(SERVER_KEY);
    }
    let text = serde_json::to_string_pretty(&root).map_err(|error| error.to_string())?;
    write_config(&path, format!("{text}\n").as_bytes()).map_err(|error| format!("{}: {error}", path.display()))
}

fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let name = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
    path.with_file_name(format!("{name}{suffix}"))
}

fn write_config(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let permissions = std::fs::metadata(path).ok().map(|metadata| metadata.permissions());
    if permissions.is_some() {
        std::fs::copy(path, sibling(path, ".bak"))?;
    }
    let staged = sibling(path, ".l8editor.tmp");
    let _ = std::fs::remove_file(&staged);
    let mut file = private_options().write(true).create_new(true).open(&staged)?;
    file.write_all(bytes)?;
    drop(file);
    if let Some(permissions) = permissions {
        std::fs::set_permissions(&staged, permissions)?;
    }
    std::fs::rename(&staged, path)
}

pub fn server_exe() -> Result<PathBuf, String> {
    if let Some(image) = std::env::var_os("APPIMAGE") {
        return Ok(PathBuf::from(image));
    }
    std::env::current_exe().map_err(|error| format!("Programmpfad unbekannt: {error}"))
}

pub fn server_command(exe: &Path) -> String {
    let program = exe.display().to_string();
    if program.chars().any(char::is_whitespace) { format!("\"{program}\" --mcp") } else { format!("{program} --mcp") }
}

#[tauri::command]
pub fn mcp_clients() -> Vec<McpClient> {
    list(&Paths::system())
}

#[tauri::command]
pub fn mcp_register_client(id: String, on: bool) -> Result<Vec<McpClient>, String> {
    let paths = Paths::system();
    register(&paths, &id, on, &server_exe()?)?;
    Ok(list(&paths))
}

#[tauri::command]
pub fn mcp_server_command() -> Result<String, String> {
    server_exe().map(|exe| server_command(&exe))
}

#[cfg(test)]
#[path = "clients_tests.rs"]
mod tests;
