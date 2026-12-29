use super::launch::Launch;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Mutex;
use std::time::Duration;
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::process::Child;
use tokio::sync::mpsc;

const MAX_LINE_BYTES: u64 = 32 * 1024 * 1024;
const MAX_ERROR_BYTES: u64 = 16 * 1024;
const LINE_BUFFER: usize = 256;
const ERROR_TIMEOUT: Duration = Duration::from_secs(5);
const CLEANUP_ATTEMPTS: usize = 30;
const CLEANUP_PAUSE: Duration = Duration::from_millis(100);

static RUNNING: Mutex<Vec<(u32, PathBuf)>> = Mutex::new(Vec::new());

pub struct Process {
    pub lines: mpsc::Receiver<String>,
    errors: Option<tauri::async_runtime::JoinHandle<String>>,
    running: Option<(Child, TempDir)>,
}

impl Process {
    pub fn spawn(mut launch: Launch, folder: TempDir) -> std::io::Result<Self> {
        let mut child = launch.command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn()?;
        #[cfg(windows)]
        if let Some(handle) = child.raw_handle() {
            super::leash::end_with_app(handle);
        }
        let missing = || std::io::Error::other("Keine Verbindung zum Programm");
        let mut stdin = child.stdin.take().ok_or_else(missing)?;
        let stdout = child.stdout.take().ok_or_else(missing)?;
        let stderr = child.stderr.take().ok_or_else(missing)?;
        let input = launch.input;
        tauri::async_runtime::spawn(async move {
            let _ = stdin.write_all(input.as_bytes()).await;
            let _ = stdin.shutdown().await;
        });
        let (sender, lines) = mpsc::channel(LINE_BUFFER);
        tauri::async_runtime::spawn(read_lines(stdout, sender));
        let errors = tauri::async_runtime::spawn(read_errors(stderr));
        if let (Some(pid), Ok(mut running)) = (child.id(), RUNNING.lock()) {
            running.push((pid, folder.path().to_path_buf()));
        }
        Ok(Self { lines, errors: Some(errors), running: Some((child, folder)) })
    }

    pub async fn last_error(&mut self) -> String {
        let Some(errors) = self.errors.take() else { return String::new() };
        let Ok(Ok(text)) = tokio::time::timeout(ERROR_TIMEOUT, errors).await else { return String::new() };
        let lines = || text.lines().map(str::trim).filter(|line| !line.is_empty());
        let named = lines().find(|line| line.to_ascii_lowercase().starts_with("error"));
        named.or_else(|| lines().last()).unwrap_or_default().to_string()
    }
}

async fn read_lines(output: impl AsyncRead + Unpin, sender: mpsc::Sender<String>) {
    let mut reader = BufReader::new(output);
    loop {
        let mut line = Vec::new();
        match (&mut reader).take(MAX_LINE_BYTES).read_until(b'\n', &mut line).await {
            Ok(count) if count > 0 => {}
            _ => return,
        }
        if sender.send(String::from_utf8_lossy(&line).into_owned()).await.is_err() {
            return;
        }
    }
}

async fn read_errors(errors: impl AsyncRead + Unpin) -> String {
    let mut reader = BufReader::new(errors);
    let mut text = Vec::new();
    let _ = (&mut reader).take(MAX_ERROR_BYTES).read_to_end(&mut text).await;
    let _ = tokio::io::copy(&mut reader, &mut tokio::io::sink()).await;
    String::from_utf8_lossy(&text).into_owned()
}

impl Drop for Process {
    fn drop(&mut self) {
        let Some((mut child, folder)) = self.running.take() else { return };
        remove_files(folder.path());
        std::thread::spawn(move || {
            if let Some(pid) = child.id() {
                stop_tree(pid);
            }
            let _ = child.start_kill();
            if let Ok(mut running) = RUNNING.lock() {
                running.retain(|(_, path)| path != folder.path());
            }
            drop(child);
            remove(folder.path());
        });
    }
}

pub struct StopAtExit;

impl tauri::Resource for StopAtExit {}

impl Drop for StopAtExit {
    fn drop(&mut self) {
        stop_all();
    }
}

fn stop_all() {
    let running = RUNNING.lock().map(|mut running| std::mem::take(&mut *running)).unwrap_or_default();
    for (pid, folder) in running {
        remove_files(&folder);
        stop_tree(pid);
        remove(&folder);
    }
}

fn remove_files(folder: &Path) {
    for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
        let _ = std::fs::remove_file(entry.path());
    }
}

fn remove(folder: &Path) {
    for _ in 0..CLEANUP_ATTEMPTS {
        if std::fs::remove_dir_all(folder).is_ok() || !folder.exists() {
            return;
        }
        std::thread::sleep(CLEANUP_PAUSE);
    }
}

#[cfg(windows)]
fn stop_tree(pid: u32) {
    use std::os::windows::process::CommandExt;
    let mut command = std::process::Command::new("taskkill");
    command.args(["/T", "/F", "/PID", &pid.to_string()]).creation_flags(super::program::CREATE_NO_WINDOW);
    let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
}

#[cfg(unix)]
fn stop_tree(pid: u32) {
    let group = format!("-{pid}");
    let _ = std::process::Command::new("kill").args(["-KILL", "--", &group]).stdout(Stdio::null()).stderr(Stdio::null()).status();
}
