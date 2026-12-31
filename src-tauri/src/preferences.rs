use l8engine_automation::Backend;
use l8engine_engine::config::{ConfigStore, DirConfig, FileOps, atomic_write};
use l8engine_engine::prefs::{PREFS_FILE, Prefs};
use l8engine_engine::shortcuts::{Keymaps, SHORTCUTS_FILE, UiCommand};
use l8engine_engine::{Session, autosave};
use serde_json::{Value, json};
use std::cmp::Reverse;
use std::io::{Error, Result as IoResult};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const AUTOSAVE_EVENT: &str = "engine:autosave";
pub const FOLDER: &str = "engine";
const TICK: Duration = Duration::from_secs(10);
const WRITING_TICK: Duration = Duration::from_secs(1);
const RECOVERY_FILE: &str = "recovery.json";
const SETTINGS_QUERIES: &[&str] = &["prefs.get", "prefs.pages", "shortcuts.list", "shortcuts.conflicts"];
const DAMAGED_SUFFIX: &str = "damaged";
const AUDIO_CACHE_EXTENSIONS: &[&str] = &["ecaf", "ecpk"];
const AUDIO_CACHE_SHARE: u64 = 4;
const CLIP_KEYS: &[(&str, &str)] = &[
    ("clip.rippleDelete", "Alt+Delete"),
    ("clip.trimStart", "Q"),
    ("clip.trimEnd", "W"),
    ("clip.splitAll", "Cmd+Shift+B"),
    ("clip.group", "Alt+G"),
    ("clip.ungroup", "Alt+Shift+G"),
    ("clip.pasteAttributes", "Alt+V"),
    ("comp.addMarker", "M"),
];
const EDITOR_TOOLS: &[(&str, &str, &str)] = &[
    ("editor.workAreaIn", "Arbeitsbereich: Anfang setzen", "B"),
    ("editor.workAreaOut", "Arbeitsbereich: Ende setzen", "N"),
    ("editor.toggleSnapping", "Einrasten umschalten", ""),
    ("editor.moveInToTime", "Anfang an den Abspielkopf schieben", "["),
    ("editor.moveOutToTime", "Ende an den Abspielkopf schieben", "]"),
    ("editor.trimIn", "Anfang bis zum Abspielkopf kürzen", "Alt+["),
    ("editor.trimOut", "Ende bis zum Abspielkopf kürzen", "Alt+]"),
    ("editor.selectTool", "Auswahlwerkzeug", "V"),
    ("editor.cutTool", "Schnittwerkzeug", "C"),
    ("editor.handTool", "Handwerkzeug", "H"),
    ("editor.shapeTool", "Formwerkzeug", "Shift+Q"),
    ("editor.textTool", "Textwerkzeug", "Cmd+T"),
    ("editor.fit", "Vorschau einpassen", "Shift+F"),
    ("editor.reveal.anchor", "Ankerpunkt zeigen", "A"),
    ("editor.reveal.position", "Position zeigen", "P"),
    ("editor.reveal.scale", "Skalierung zeigen", "S"),
    ("editor.reveal.rotation", "Drehung zeigen", "R"),
    ("editor.reveal.opacity", "Deckkraft zeigen", "T"),
    ("editor.reveal.effects", "Effekte zeigen", "E"),
];

struct SettingsStore {
    files: DirConfig,
    failure: Mutex<Option<String>>,
}

impl SettingsStore {
    fn failure(&self) -> Option<String> {
        self.failure.lock().unwrap_or_else(PoisonError::into_inner).clone()
    }
}

impl ConfigStore for SettingsStore {
    fn read(&self, name: &str) -> Option<String> {
        self.files.read(name)
    }
    fn read_bounded(&self, name: &str, max_bytes: usize) -> IoResult<Option<String>> {
        self.files.read_bounded(name, max_bytes)
    }
    fn write(&self, name: &str, data: &str) -> IoResult<()> {
        let written = self.files.write(name, data);
        if name == PREFS_FILE || name == SHORTCUTS_FILE {
            *self.failure.lock().unwrap_or_else(PoisonError::into_inner) = written.as_ref().err().map(Error::to_string);
        }
        written
    }
    fn list(&self, dir: &str) -> Vec<String> {
        self.files.list(dir)
    }
    fn list_dirs(&self, dir: &str) -> Vec<String> {
        self.files.list_dirs(dir)
    }
    fn remove(&self, name: &str) -> IoResult<()> {
        self.files.remove(name)
    }
    fn dir(&self) -> Option<PathBuf> {
        self.files.dir()
    }
    fn files(&self) -> &dyn FileOps {
        self.files.files()
    }
}

type Report = Box<dyn Fn(Value) + Send>;

pub struct Keeper {
    store: Arc<SettingsStore>,
    due: Instant,
    start: Value,
    landed: Option<(u64, String)>,
    report: Report,
}

impl Keeper {
    pub fn attach(session: &mut Session, dir: &Path, report: Report) -> Keeper {
        let damaged = set_damaged_files_aside(dir);
        let store = Arc::new(SettingsStore { files: DirConfig::new(dir), failure: Mutex::default() });
        session.config = Some(store.clone());
        session.set_ui_commands(
            EDITOR_TOOLS
                .iter()
                .map(|(id, label, keys)| UiCommand { id: (*id).into(), label: (*label).into(), shortcut: (!keys.is_empty()).then(|| (*keys).into()) })
                .chain(CLIP_KEYS.iter().map(|(id, keys)| UiCommand { id: (*id).into(), label: String::new(), shortcut: Some((*keys).into()) }))
                .collect(),
        );
        session.load_settings();
        session.autosave.background = true;
        let recovery = session.begin_recovery().and_then(|found| recovery_offer(session, found)).or_else(|| unanswered_offer(session, &store));
        store_offer(&store, recovery.as_ref());
        let (folders, limit) = (audio_cache_folders(session), audio_cache_limit(session));
        std::thread::spawn(move || trim_audio_cache(&folders, limit));
        Keeper {
            store,
            due: Instant::now(),
            start: json!({"damaged": damaged, "recovery": recovery, "crashed": session.autosave.crashed}),
            landed: None,
            report,
        }
    }

    pub fn wait(&self) -> Duration {
        self.due.saturating_duration_since(Instant::now())
    }

    pub fn tick(&mut self, session: &mut Session) {
        if Instant::now() < self.due {
            return;
        }
        session.memory_tick();
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs_f64();
        let result = session.autosave_tick(now);
        self.due = Instant::now() + if session.autosave.pending.is_some() { WRITING_TICK } else { TICK };
        if let Some(Err(error)) = result {
            (self.report)(json!({"error": error.to_string()}));
        }
        let landed = session.autosave.saved_revision.zip(session.autosave.last_path.clone());
        if landed != self.landed {
            if let Some((_, path)) = &landed {
                (self.report)(json!({"path": path}));
            }
            self.landed = landed;
        }
    }

    pub fn start_report(&mut self, params: &Value) -> Value {
        if params["done"] == json!(true) {
            self.start["recovery"] = Value::Null;
            self.start["damaged"] = json!(false);
            store_offer(&self.store, None);
        }
        self.start.clone()
    }

    pub fn finish(&self, command: &str, result: Result<Value, String>) -> Result<Value, String> {
        if !changes_settings(command) || command == "shortcuts.export" {
            return result;
        }
        let value = result?;
        match self.store.failure() {
            Some(error) => Err(format!("Gilt nur bis zum Neustart, weil sich die Einstellungen nicht speichern lassen: {error}")),
            None => Ok(value),
        }
    }
}

fn changes_settings(command: &str) -> bool {
    (command.starts_with("prefs.") || command.starts_with("shortcuts.")) && !SETTINGS_QUERIES.contains(&command)
}

fn unanswered_offer(session: &Session, store: &SettingsStore) -> Option<Value> {
    let offer: Value = serde_json::from_str(&store.read(RECOVERY_FILE)?).ok()?;
    let backup = offer["path"].as_str().filter(|path| session.prefs.startup.offer_crash_recovery && Path::new(path).is_file())?;
    recovery_offer(session, autosave::Recovery { project: offer["project"].as_str().map(str::to_owned), autosave: Some(backup.to_owned()), dirty: true })
}

fn store_offer(store: &SettingsStore, offer: Option<&Value>) {
    let _ = match offer {
        Some(offer) => store.write(RECOVERY_FILE, &offer.to_string()),
        None => store.remove(RECOVERY_FILE),
    };
}

fn set_damaged_files_aside(dir: &Path) -> bool {
    [PREFS_FILE, SHORTCUTS_FILE].iter().filter(|name| set_damaged_aside(dir, name)).count() > 0
}

fn set_damaged_aside(dir: &Path, name: &str) -> bool {
    let path = dir.join(name);
    let Ok(bytes) = std::fs::read(&path) else { return false };
    let object = serde_json::from_slice::<Value>(&bytes).is_ok_and(|value| value.is_object());
    if object && (name != SHORTCUTS_FILE || serde_json::from_slice::<Keymaps>(&bytes).is_ok()) {
        return false;
    }
    let _ = std::fs::rename(&path, path.with_extension(DAMAGED_SUFFIX));
    true
}

fn modified(path: impl AsRef<Path>) -> Option<SystemTime> {
    std::fs::metadata(path).and_then(|data| data.modified()).ok()
}

fn millis(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH).map(|age| age.as_millis() as u64).unwrap_or_default()
}

fn recovery_offer(session: &Session, found: autosave::Recovery) -> Option<Value> {
    let root = session.default_autosave_root();
    let newest = autosave::latest(&session.autosave_prefs(), found.project.as_deref(), root.as_deref()).map(|path| path.to_string_lossy().into_owned());
    let candidates = [found.autosave, newest].into_iter().flatten().filter(|_| found.dirty);
    let (saved, backup) = candidates.filter_map(|path| Some((modified(&path)?, path))).max()?;
    let newer = found.project.as_deref().and_then(modified).is_none_or(|project| saved > project);
    newer.then(|| json!({"project": found.project, "path": backup, "savedAt": millis(saved)}))
}

fn audio_cache_folders(session: &Session) -> Vec<PathBuf> {
    let peaks = session.media_cache_folder().map(|folder| folder.join("Peaks"));
    [session.conformed_audio_folder(), peaks].into_iter().flatten().collect()
}

fn audio_cache_limit(session: &Session) -> u64 {
    u64::from(session.prefs.disk.disk_cache_max_gb.max(1)) * (1 << 30) / AUDIO_CACHE_SHARE
}

fn audio_cache_files(folders: &[PathBuf]) -> Vec<(PathBuf, SystemTime, u64)> {
    folders
        .iter()
        .filter_map(|folder| std::fs::read_dir(folder).ok())
        .flat_map(|entries| entries.flatten())
        .filter(|entry| entry.path().extension().and_then(|name| name.to_str()).is_some_and(|name| AUDIO_CACHE_EXTENSIONS.contains(&name)))
        .filter_map(|entry| {
            let data = entry.metadata().ok().filter(|data| data.is_file())?;
            Some((entry.path(), data.modified().ok()?, data.len()))
        })
        .collect()
}

fn trim_audio_cache(folders: &[PathBuf], limit: u64) {
    let mut files = audio_cache_files(folders);
    let mut total: u64 = files.iter().map(|file| file.2).sum();
    files.sort_by_key(|file| file.1);
    for (path, _, bytes) in files {
        if total <= limit {
            break;
        }
        if std::fs::remove_file(path).is_ok() {
            total -= bytes;
        }
    }
}

pub fn dispatch(backend: &mut Backend, command: &str, params: &Value) -> Option<Result<Value, String>> {
    Some(match command {
        "l8.backups" => backend.session().ok_or_else(no_session).map(|session| backups(session)),
        "l8.adoptBackup" => backend.session().ok_or_else(no_session).and_then(|session| adopt_backup(session, params)),
        "l8.endSession" => backend.session().ok_or_else(no_session).map(|session| {
            if params["ended"] == json!(true) {
                session.end_recovery();
            } else {
                session.continue_recovery();
            }
            Value::Null
        }),
        "l8.settingsDefaults" => serde_json::to_value(Prefs::default()).map_err(|error| error.to_string()),
        "l8.exportSettings" => export_settings(params),
        "l8.checkFolder" => check_folder(params["path"].as_str().unwrap_or_default()),
        "l8.storage" => storage(backend),
        "l8.clearCaches" => clear_caches(backend),
        _ => return None,
    })
}

fn no_session() -> String {
    "Keine lokale Engine-Sitzung".into()
}

fn backups(session: &Session) -> Value {
    let prefs = session.autosave_prefs();
    let root = session.default_autosave_root();
    let folder = autosave::folder(&prefs, session.path.as_deref(), root.as_deref());
    let stem = autosave::project_stem(session.path.as_deref());
    let marked = |found: Vec<(u32, PathBuf, SystemTime)>, before_session: bool| found.into_iter().map(move |(_, path, saved)| (saved, path, before_session));
    let mut found: Vec<_> = folder
        .iter()
        .flat_map(|dir| marked(autosave::existing(dir, &stem), false).chain(marked(autosave::existing_session(dir, &stem), true)))
        .collect();
    found.sort_by_key(|backup| Reverse(backup.0));
    let items: Vec<Value> = found
        .into_iter()
        .map(|(saved, path, before_session)| {
            let bytes = std::fs::metadata(&path).map(|data| data.len()).unwrap_or_default();
            json!({"path": path, "savedAt": millis(saved), "bytes": bytes, "beforeSession": before_session})
        })
        .collect();
    json!({"folder": folder, "project": session.path, "items": items})
}

fn adopt_backup(session: &mut Session, params: &Value) -> Result<Value, String> {
    let backup = params["path"].as_str().filter(|path| session.path.as_deref() == Some(*path)).ok_or("Die Sicherung ist nicht geöffnet.")?;
    params["project"].as_str().map_or(Ok(()), |project| session.check_project(project)).map_err(|error| error.to_string())?;
    session.prefs.recent_projects.retain(|path| path != backup);
    session.save_prefs();
    let project = params["project"].as_str();
    let project_newer = project.is_some_and(|project| modified(project) > modified(backup));
    let saved_at = modified(backup).map(millis).unwrap_or_default();
    session.path = project.filter(|_| !project_newer).map(str::to_owned);
    if let Some(project) = project {
        l8engine_engine::load_project_fonts(project);
        session.fonts_beside = Some(project.to_owned());
        session.layer_cache.clear();
        session.events.push(l8engine_engine::Event::PurgeCaches);
    }
    session.mark_unsaved();
    session.update_sentinel();
    Ok(json!({"savedAt": saved_at, "projectNewer": project_newer}))
}

fn export_settings(params: &Value) -> Result<Value, String> {
    let path = params["path"].as_str().map(Path::new).filter(|path| path.is_absolute()).ok_or("Kein gültiger Speicherort.")?;
    let settings = params["settings"].as_object().ok_or("Keine Einstellungen übergeben.")?;
    let text = serde_json::to_string_pretty(settings).map_err(|error| error.to_string())?;
    atomic_write(path, text.as_bytes()).map_err(|error| format!("Datei konnte nicht gespeichert werden: {error}"))?;
    Ok(Value::Null)
}

fn check_folder(path: &str) -> Result<Value, String> {
    let folder = Path::new(path.trim());
    if !folder.is_absolute() {
        return Err("Bitte einen vollständigen Ordnerpfad angeben.".into());
    }
    let writable = std::fs::create_dir_all(folder).and_then(|()| tempfile::NamedTempFile::new_in(folder).map(drop));
    writable.map(|()| Value::Null).map_err(|error| format!("In diesen Ordner lässt sich nicht schreiben: {error}"))
}

fn storage(backend: &mut Backend) -> Result<Value, String> {
    let disk = backend.exec("cache.diskStats", json!({})).map_err(|error| error.to_string())?;
    let session = backend.session().ok_or_else(no_session)?;
    let memory = session.sys_memory.or_else(l8engine_engine::sysinfo::memory);
    let budgets = session.prefs.cache_budgets(memory);
    let audio: u64 = audio_cache_files(&audio_cache_folders(session)).iter().map(|file| file.2).sum();
    let unavailable = session.prefs.disk.disk_cache_enabled && disk["enabled"] != json!(true);
    Ok(json!({
        "frames": serde_json::to_value(crate::preview::cache_place(session)).unwrap_or_default(),
        "disk": {
            "folder": disk["folder"],
            "bytes": disk["bytes"].as_u64().unwrap_or_default() + audio,
            "limitBytes": disk["limitBytes"].as_u64(),
            "unavailable": unavailable || disk["failed"].as_u64().unwrap_or_default() > 0,
        },
        "memory": {
            "totalBytes": memory.map(|memory| memory.total),
            "availableBytes": memory.map(|memory| memory.available),
            "cacheBytes": budgets.layer + budgets.media,
            "capped": budgets.capped,
            "reduced": budgets.reduced,
        },
    }))
}

fn clear_caches(backend: &mut Backend) -> Result<Value, String> {
    backend.exec("edit.purge", json!({"what": "memoryAndDisk"})).map_err(|error| error.to_string())?;
    let session = backend.session().ok_or_else(no_session)?;
    for (path, ..) in audio_cache_files(&audio_cache_folders(session)) {
        let _ = std::fs::remove_file(path);
    }
    storage(backend)
}

#[cfg(test)]
#[path = "preferences_tests.rs"]
mod tests;
