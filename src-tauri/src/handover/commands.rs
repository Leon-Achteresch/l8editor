use super::accept::Package;
use super::manifest::{FontNote, Manifest, Note};
use super::names::MANIFEST_ENTRY;
use super::pack::{Plan, Source, pack};
use super::progress::Progress;
use super::{Failure, Outcome, PACKAGE_EXTENSION};
use crate::l8engine::Engine;
use serde::Serialize;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, PoisonError};
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::{AppHandle, Emitter, Manager, State};

const OPENED_EVENT: &str = "desktop:opened";
const PROJECT_EXTENSIONS: [&str; 2] = ["ecproj", "ecprojx"];
const EXIT_WAIT: Duration = Duration::from_secs(5);
const MAX_SIDECAR_BYTES: u64 = 1 << 20;

#[derive(Clone, Default)]
pub struct Handover(Arc<Shared>);

#[derive(Default)]
struct Shared {
    running: Mutex<Option<Arc<AtomicBool>>>,
    finished: Condvar,
    opened: Mutex<Vec<String>>,
    received: AtomicBool,
}

struct Job {
    owner: Handover,
    cancelled: Arc<AtomicBool>,
}

impl Drop for Job {
    fn drop(&mut self) {
        *self.owner.0.running.lock().unwrap_or_else(PoisonError::into_inner) = None;
        self.owner.0.finished.notify_all();
    }
}

impl Handover {
    fn begin(&self) -> Result<Job, String> {
        let mut running = self.0.running.lock().unwrap_or_else(PoisonError::into_inner);
        if running.is_some() {
            return Err("Es läuft bereits eine Übergabe.".into());
        }
        let cancelled = Arc::new(AtomicBool::new(false));
        *running = Some(cancelled.clone());
        Ok(Job { owner: self.clone(), cancelled })
    }

    fn cancel(&self) {
        if let Some(cancelled) = &*self.0.running.lock().unwrap_or_else(PoisonError::into_inner) {
            cancelled.store(true, Ordering::Relaxed);
        }
    }

    pub fn stop(&self) {
        self.cancel();
        let running = self.0.running.lock().unwrap_or_else(PoisonError::into_inner);
        let _ = self.0.finished.wait_timeout_while(running, EXIT_WAIT, |running| running.is_some());
    }

    pub fn open_files(&self, app: &AppHandle, paths: impl IntoIterator<Item = PathBuf>) {
        let files = openable(paths);
        if files.is_empty() {
            return;
        }
        self.0.received.store(true, Ordering::Relaxed);
        self.0.opened.lock().unwrap_or_else(PoisonError::into_inner).extend(files);
        if let Err(error) = app.emit_to("main", OPENED_EVENT, ()) {
            eprintln!("Geöffnete Datei konnte nicht gemeldet werden: {error}");
        }
    }
}

fn has_extension(path: &Path, extensions: &[&str]) -> bool {
    path.extension().is_some_and(|extension| extensions.iter().any(|known| extension.eq_ignore_ascii_case(known)))
}

fn is_package(path: &Path) -> bool {
    has_extension(path, &[PACKAGE_EXTENSION])
}

fn openable(paths: impl IntoIterator<Item = PathBuf>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|path| (is_package(path) || has_extension(path, &PROJECT_EXTENSIONS)) && path.is_file())
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

pub fn open_arguments(app: &AppHandle, arguments: impl IntoIterator<Item = OsString>, folder: &Path) {
    app.state::<Handover>().open_files(app, arguments.into_iter().skip(1).map(|argument| folder.join(argument)));
}

#[derive(Clone, Serialize)]
pub struct Step {
    done: u64,
    total: u64,
}

#[derive(Serialize)]
pub struct Overview {
    name: String,
    files: usize,
    bytes: u64,
    unused: usize,
    missing: Vec<String>,
    fonts: Vec<FontNote>,
    personal: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Description {
    name: String,
    created_at: u64,
    note: Note,
    files: usize,
    bytes: u64,
    missing: Vec<String>,
    fonts: Vec<FontNote>,
    newer: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Handed {
    created_at: u64,
    note: Note,
}

async fn in_background<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|error| format!("Die Übergabe wurde unterbrochen: {error}"))?
}

async fn as_job<T: Send + 'static>(
    handover: &Handover,
    on_progress: Channel<Step>,
    work: impl FnOnce(&mut Progress) -> Outcome<T> + Send + 'static,
) -> Result<Option<T>, String> {
    let job = handover.begin()?;
    in_background(move || {
        let report = |done, total| {
            let _ = on_progress.send(Step { done, total });
        };
        match work(&mut Progress::new(&job.cancelled, &report)) {
            Ok(value) => Ok(Some(value)),
            Err(Failure::Cancelled) => Ok(None),
            Err(Failure::Message(message)) => Err(message),
        }
    })
    .await
}

fn capture(engine: &Engine) -> Result<Source, String> {
    let source = engine.with(|backend| backend.session().map(|session| Source::capture(session)))?;
    source.recv().ok().flatten().ok_or_else(|| "Engine-Verbindung unterbrochen".into())
}

#[tauri::command]
pub async fn handover_overview(engine: State<'_, Engine>, used_only: bool) -> Result<Overview, String> {
    let engine = engine.inner().clone();
    in_background(move || {
        let plan = Plan::new(&capture(&engine)?, used_only)?;
        let (bytes, personal) = (plan.bytes(), plan.names_home());
        Ok(Overview { name: plan.name, files: plan.files.len(), bytes, unused: plan.unused, missing: plan.missing, fonts: plan.fonts, personal })
    })
    .await
}

#[tauri::command]
pub async fn handover_pack(
    engine: State<'_, Engine>,
    handover: State<'_, Handover>,
    path: PathBuf,
    used_only: bool,
    note: Note,
    on_progress: Channel<Step>,
) -> Result<Option<u64>, String> {
    if !is_package(&path) {
        return Err(format!("Das Paket braucht die Endung .{PACKAGE_EXTENSION}."));
    }
    let engine = engine.inner().clone();
    as_job(&handover, on_progress, move |progress| pack(&Plan::new(&capture(&engine)?, used_only)?, note, &path, progress)).await
}

#[tauri::command]
pub async fn handover_describe(path: PathBuf) -> Result<Description, String> {
    in_background(move || {
        let manifest = Package::open(&path)?.manifest;
        let (files, bytes, newer) = (manifest.files.len() - 1, manifest.bytes(), manifest.has_newer_engine());
        let Manifest { name, created_at, note, missing, fonts, .. } = manifest;
        Ok(Description { name, created_at, note, files, bytes, missing, fonts, newer })
    })
    .await
}

#[tauri::command]
pub async fn handover_accept(handover: State<'_, Handover>, path: PathBuf, folder: PathBuf, on_progress: Channel<Step>) -> Result<Option<PathBuf>, String> {
    as_job(&handover, on_progress, move |progress| Package::open(&path)?.accept(&folder, progress)).await
}

#[tauri::command]
pub fn handover_cancel(handover: State<'_, Handover>) {
    handover.cancel();
}

#[tauri::command]
pub fn handover_opened(handover: State<'_, Handover>) -> Vec<String> {
    std::mem::take(&mut *handover.0.opened.lock().unwrap_or_else(PoisonError::into_inner))
}

#[tauri::command]
pub fn handover_received(handover: State<'_, Handover>) -> bool {
    handover.0.received.load(Ordering::Relaxed)
}

#[tauri::command]
pub async fn handover_note(project: PathBuf) -> Result<Option<Handed>, String> {
    in_background(move || Ok(read_note(&project))).await
}

pub fn read_note(project: &Path) -> Option<Handed> {
    let sidecar = project.with_file_name(MANIFEST_ENTRY);
    let readable = std::fs::metadata(&sidecar).is_ok_and(|metadata| metadata.is_file() && metadata.len() <= MAX_SIDECAR_BYTES);
    let manifest = readable.then(|| std::fs::read(&sidecar).ok()).flatten().and_then(|data| Manifest::parse(&data).ok())?;
    Some(Handed { created_at: manifest.created_at, note: manifest.note })
}

#[cfg(test)]
mod tests {
    use super::openable;

    #[test]
    fn only_existing_projects_and_packages_are_opened_from_outside() {
        let folder = tempfile::tempdir().unwrap();
        let file = |name: &str| {
            let path = folder.path().join(name);
            std::fs::write(&path, b"x").unwrap();
            path
        };
        let wanted = [file("Größe & 🎬.ecproj"), file("Kopie.ECPROJX"), file("Übergabe.l8pack")];
        let others = [file("notiz.txt"), file("ecproj"), folder.path().join("fehlt.ecproj")];
        let opened = openable(wanted.iter().chain(&others).cloned());
        assert_eq!(opened, wanted.map(|path| path.to_string_lossy().into_owned()));
    }
}
