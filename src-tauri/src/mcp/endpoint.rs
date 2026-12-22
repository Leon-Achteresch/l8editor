use super::audit;
use super::config::{self, EndpointFile, McpMode, McpSettings};
use super::session::{Host, Ui};
use crate::agent_tools;
use crate::confirm::{CONFIRM_EVENT, CONFIRM_TIMEOUT, Confirmations};
use crate::l8engine::Engine;
use serde_json::Value;
use std::net::{Ipv4Addr, TcpListener as StdListener};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::watch;

const TOKEN_BYTES: usize = 32;
const MAX_TOKEN_LINE: u64 = 256;
const AUTH_TIMEOUT: Duration = Duration::from_secs(10);
const ACCEPT_RETRY: Duration = Duration::from_millis(250);
const CONFIRM_ORIGIN: &str = "mcp";

#[derive(Default)]
pub struct McpEndpoint {
    running: Mutex<Option<Running>>,
}

pub struct Running {
    dir: PathBuf,
    token: String,
    read_only: Arc<AtomicBool>,
    open: Arc<AtomicBool>,
    _stop: watch::Sender<()>,
}

impl Drop for Running {
    fn drop(&mut self) {
        self.open.store(false, Ordering::Relaxed);
        if config::read_endpoint(&self.dir).is_some_and(|file| file.token == self.token) {
            config::remove_endpoint(&self.dir);
        }
    }
}

impl McpEndpoint {
    pub fn apply<U: Ui>(&self, dir: &Path, settings: &McpSettings, engine: &Engine, ui: impl FnOnce() -> U) -> Result<(), String> {
        let mut running = self.running.lock().map_err(|_| "MCP-Endpunkt ist blockiert".to_string())?;
        if !settings.enabled {
            *running = None;
            return Ok(());
        }
        if let Some(current) = running.as_ref() {
            current.read_only.store(settings.mode == McpMode::Read, Ordering::Relaxed);
            return Ok(());
        }
        let started = start(dir, engine.clone(), ui(), settings.mode).map_err(|error| format!("MCP-Endpunkt nicht gestartet: {error}"))?;
        *running = Some(started);
        Ok(())
    }

    pub fn stop(&self) {
        if let Ok(mut running) = self.running.lock() {
            *running = None;
        }
    }
}

pub fn start<U: Ui>(dir: &Path, engine: Engine, ui: U, mode: McpMode) -> std::io::Result<Running> {
    let listener = StdListener::bind((Ipv4Addr::LOCALHOST, 0))?;
    listener.set_nonblocking(true)?;
    let token = new_token()?;
    config::write_endpoint(dir, &EndpointFile { port: listener.local_addr()?.port(), token: token.clone() })?;
    let read_only = Arc::new(AtomicBool::new(mode == McpMode::Read));
    let open = Arc::new(AtomicBool::new(true));
    let host = Arc::new(Host { engine, dir: dir.to_path_buf(), read_only: read_only.clone(), open: open.clone(), ui });
    let (stop, stopped) = watch::channel(());
    tauri::async_runtime::spawn(accept(listener, host, token.clone(), stopped));
    Ok(Running { dir: dir.to_path_buf(), token, read_only, open, _stop: stop })
}

pub(crate) fn new_token() -> std::io::Result<String> {
    let mut bytes = [0u8; TOKEN_BYTES];
    getrandom::fill(&mut bytes).map_err(|_| std::io::Error::other("Zufallswerte nicht verfügbar"))?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

async fn accept<U: Ui>(listener: StdListener, host: Arc<Host<U>>, token: String, mut stopped: watch::Receiver<()>) {
    let listener = match TcpListener::from_std(listener) {
        Ok(listener) => listener,
        Err(error) => return eprintln!("MCP-Endpunkt lauscht nicht: {error}"),
    };
    loop {
        tokio::select! {
            _ = stopped.changed() => return,
            accepted = listener.accept() => match accepted {
                Ok((stream, _)) => {
                    tauri::async_runtime::spawn(connection(stream, host.clone(), token.clone(), stopped.clone()));
                }
                Err(error) => {
                    eprintln!("MCP-Verbindung fehlgeschlagen: {error}");
                    tokio::time::sleep(ACCEPT_RETRY).await;
                }
            },
        }
    }
}

async fn connection<U: Ui>(stream: TcpStream, host: Arc<Host<U>>, token: String, mut stopped: watch::Receiver<()>) {
    let (read, mut write) = stream.into_split();
    let mut reader = BufReader::new(read);
    if !authenticated(&mut reader, &token).await {
        return;
    }
    let mut lines = reader.lines();
    loop {
        let line = tokio::select! {
            _ = stopped.changed() => return,
            line = lines.next_line() => line,
        };
        let Ok(Some(line)) = line else { return };
        let Some(reply) = host.respond_line(&line).await else { continue };
        if write.write_all(format!("{reply}\n").as_bytes()).await.is_err() {
            return;
        }
    }
}

pub(crate) async fn authenticated(reader: &mut BufReader<tokio::net::tcp::OwnedReadHalf>, token: &str) -> bool {
    let mut line = Vec::new();
    let read = tokio::time::timeout(AUTH_TIMEOUT, reader.take(MAX_TOKEN_LINE).read_until(b'\n', &mut line)).await;
    if !matches!(read, Ok(Ok(count)) if count > 0) {
        return false;
    }
    use sha2::{Digest, Sha256};
    Sha256::digest(line.trim_ascii()) == Sha256::digest(token.as_bytes())
}

struct AppUi(tauri::AppHandle);

impl Ui for AppUi {
    async fn confirm(&self, tool: &str, args: &Value) -> bool {
        use tauri::{Emitter, Manager};
        let app = &self.0;
        crate::desktop::show_main_window(app);
        app.state::<Confirmations>()
            .ask(tool, args, CONFIRM_TIMEOUT, |request| {
                let mut payload = serde_json::to_value(request).map_err(|error| error.to_string())?;
                payload["origin"] = CONFIRM_ORIGIN.into();
                app.emit(CONFIRM_EVENT, payload).map_err(|error| error.to_string())
            })
            .await
    }

    async fn may_edit(&self) -> Result<(), String> {
        use tauri::Manager;
        self.0.state::<crate::license::Licenses>().require_pro(crate::license::MCP_LOCKED).await
    }

    fn changed(&self) {
        let _ = agent_tools::notify_changed(&self.0);
    }
}

fn apply_to_app(app: &tauri::AppHandle, settings: &McpSettings) -> Result<(), String> {
    use tauri::Manager;
    let ui = || AppUi(app.clone());
    app.state::<McpEndpoint>().apply(&app_dir(app), settings, &app.state::<Engine>(), ui)
}

fn app_dir(app: &tauri::AppHandle) -> PathBuf {
    config::config_dir(&app.config().identifier)
}

pub fn restore(app: &tauri::AppHandle) {
    if let Err(error) = apply_to_app(app, &config::load_settings(&app_dir(app))) {
        eprintln!("{error}");
    }
}

#[tauri::command]
pub fn mcp_settings(app: tauri::AppHandle) -> McpSettings {
    config::load_settings(&app_dir(&app))
}

#[tauri::command]
pub fn mcp_set_settings(app: tauri::AppHandle, settings: McpSettings) -> Result<(), String> {
    config::save_settings(&app_dir(&app), &settings)?;
    apply_to_app(&app, &settings)
}

const AUDIT_LIMIT: usize = 200;

#[tauri::command]
pub fn mcp_audit(app: tauri::AppHandle) -> Result<Vec<audit::AuditEntry>, String> {
    audit::tail(&app_dir(&app), AUDIT_LIMIT)
}

#[tauri::command]
pub fn mcp_clear_audit(app: tauri::AppHandle) -> Result<(), String> {
    audit::clear(&app_dir(&app))
}

#[cfg(test)]
#[path = "endpoint_tests.rs"]
mod tests;
