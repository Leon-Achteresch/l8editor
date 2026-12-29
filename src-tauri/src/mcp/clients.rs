use super::config::{app_support_dir, home_dir, private_options};
use serde::Serialize;
use serde_json::{Map, Value, json};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

const SERVER_KEY: &str = "l8editor";
const SERVERS_KEY: &str = "mcpServers";
const BACKUP_SUFFIX: &str = ".l8editor.bak";
const WRITE_ATTEMPTS: usize = 3;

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

fn read_bytes(path: &Path) -> Result<Option<Vec<u8>>, String> {
    match std::fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!("{}: {error}", path.display())),
    }
}

fn parse_config(path: &Path, bytes: Option<&[u8]>) -> Result<Map<String, Value>, String> {
    let Some(bytes) = bytes.filter(|bytes| !bytes.iter().all(u8::is_ascii_whitespace)) else {
        return Ok(Map::new());
    };
    match serde_json::from_slice(bytes) {
        Ok(Value::Object(root)) => Ok(root),
        Ok(_) => Err(format!("{} ist kein JSON-Objekt", path.display())),
        Err(error) => Err(format!("{}: {error}", path.display())),
    }
}

fn read_config(path: &Path) -> Result<Map<String, Value>, String> {
    parse_config(path, read_bytes(path)?.as_deref())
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
    for _ in 0..WRITE_ATTEMPTS {
        let original = read_bytes(&path)?;
        let Some(next) = updated_config(&path, original.as_deref(), on, exe)? else {
            return Ok(());
        };
        if write_config(&path, &next, original.as_deref()).map_err(|error| format!("{}: {error}", path.display()))? {
            return Ok(());
        }
    }
    Err(format!("{} wurde gleichzeitig geändert. Bitte erneut versuchen.", path.display()))
}

fn updated_config(path: &Path, original: Option<&[u8]>, on: bool, exe: &Path) -> Result<Option<Vec<u8>>, String> {
    let mut root = parse_config(path, original)?;
    if !on && root.get(SERVERS_KEY).and_then(|servers| servers.get(SERVER_KEY)).is_none() {
        return Ok(None);
    }
    let Value::Object(servers) = root.entry(SERVERS_KEY).or_insert_with(|| json!({})) else {
        return Err(format!("{}: {SERVERS_KEY} ist kein JSON-Objekt", path.display()));
    };
    if on {
        servers.insert(SERVER_KEY.into(), json!({ "command": exe.display().to_string(), "args": [super::relay::FLAG] }));
    } else {
        servers.shift_remove(SERVER_KEY);
    }
    let text = serde_json::to_string_pretty(&root).map_err(|error| error.to_string())?;
    Ok(Some(format!("{text}\n").into_bytes()))
}

fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let name = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
    path.with_file_name(format!("{name}{suffix}"))
}

fn write_config(path: &Path, bytes: &[u8], original: Option<&[u8]>) -> std::io::Result<bool> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let permissions = std::fs::metadata(path).ok().map(|metadata| metadata.permissions());
    if let Some(original) = original {
        std::fs::write(sibling(path, BACKUP_SUFFIX), original)?;
    }
    let staged = sibling(path, ".l8editor.tmp");
    let _ = std::fs::remove_file(&staged);
    let mut file = private_options().write(true).create_new(true).open(&staged)?;
    file.write_all(bytes)?;
    drop(file);
    if let Some(permissions) = permissions {
        std::fs::set_permissions(&staged, permissions)?;
    }
    let current = match std::fs::read(path) {
        Ok(current) => Some(current),
        Err(error) if error.kind() == ErrorKind::NotFound => None,
        Err(error) => return Err(error),
    };
    if current.as_deref() != original {
        std::fs::remove_file(&staged)?;
        return Ok(false);
    }
    std::fs::rename(&staged, path)?;
    Ok(true)
}

pub fn server_exe() -> Result<PathBuf, String> {
    if let Some(image) = std::env::var_os("APPIMAGE") {
        return Ok(PathBuf::from(image));
    }
    let exe = std::env::current_exe().map_err(|error| format!("Programmpfad unbekannt: {error}"))?;
    if exe.to_string_lossy().contains("/AppTranslocation/") {
        return Err("l8editor läuft aus einem temporären Ordner. App in „Programme“ verschieben und neu starten.".into());
    }
    Ok(exe)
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
