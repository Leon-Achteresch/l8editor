use crate::ai::answer_undo::reply;
use crate::l8engine::Engine;
use crate::studio::context::{Medium, medium};
use crate::studio::files::write;
use crate::studio::fonts::{self, file::Added};
use crate::studio::host::read;
use crate::studio::media_check::{self, Problem};
use l8engine_automation::Backend;
use l8engine_engine::project::ItemId;
use l8engine_engine::prefs::PREFS_FILE;
use serde_json::{Value, json};
use std::path::Path;
use tempfile::TempDir;

const MOST_CACHE_MB: u32 = 256;
const NOT_STARTED: &str = "Die Engine für den Hintergrund konnte nicht starten.";
const INTERRUPTED: &str = "Der Auftrag wurde unterbrochen.";
const UNREADABLE: &str = "konnte nicht gelesen werden";

pub struct BackEngine {
    pub engine: Engine,
    settings: Option<TempDir>,
}

fn reason(path: &str) -> &'static str {
    match media_check::check(vec![path.to_string()]).pop().and_then(|checked| checked.problem) {
        Some(Problem::Missing) => "ist nicht mehr da",
        Some(Problem::Empty) => "ist leer",
        Some(Problem::Damaged) => "ist beschädigt",
        Some(Problem::Unsupported) => "hat ein Format, das l8editor nicht kennt",
        Some(Problem::Locked) => "ist gerade in einem anderen Programm geöffnet",
        None => UNREADABLE,
    }
}

fn name_of(path: &str) -> String {
    Path::new(path).file_name().map_or_else(|| path.to_string(), |name| name.to_string_lossy().into_owned())
}

fn is_new(project: &Path) -> bool {
    !project.exists() && project.parent().is_some_and(|folder| std::fs::read_dir(folder).is_ok_and(|mut entries| entries.next().is_none()))
}

fn open(backend: &mut Backend, project: &str, is_fresh: bool) -> Result<(), String> {
    let mut run = |command: &str, params: Value| backend.exec(command, params).map_err(|error| format!("Das Projekt konnte nicht geöffnet werden. {error}"));
    if Path::new(project).is_file() {
        return run("file.open", json!({"path": project})).map(drop);
    }
    if !(is_fresh && is_new(Path::new(project))) {
        return Err(format!("Die Projektdatei „{}“ ist nicht mehr da. Vielleicht wurde sie umbenannt oder verschoben.", name_of(project)));
    }
    run("file.newProject", json!({}))?;
    run("file.saveAs", json!({"path": project})).map(drop)
}

fn import(backend: &mut Backend, files: &[String]) -> Result<Vec<Medium>, String> {
    let mut media = Vec::new();
    let mut broken = Vec::new();
    for file in files {
        let made = backend.exec("file.import", json!({"paths": [file], "addToComp": false})).unwrap_or_default();
        let ids = |key: &str| made[key].as_array().into_iter().flatten().filter_map(Value::as_u64).map(ItemId).collect::<Vec<_>>();
        let made = Some(ids("comps")).filter(|comps| !comps.is_empty()).unwrap_or_else(|| ids("items"));
        let project = &backend.session().ok_or(NOT_STARTED)?.project;
        let before = media.len();
        media.extend(made.iter().filter_map(|id| project.item(*id)).filter(|item| !item.is_folder()).map(medium));
        if media.len() == before {
            broken.push(format!("„{}“ {}.", name_of(file), reason(file)));
        }
    }
    if broken.is_empty() { Ok(media) } else { Err(broken.join("\n")) }
}

impl BackEngine {
    pub async fn start(main: &Engine) -> Result<Self, String> {
        let (mut prefs, models) = read(main, |session| Ok((session.prefs.clone(), session.models_dir()))).await?;
        prefs.disk.disk_cache_enabled = false;
        prefs.startup.offer_crash_recovery = false;
        prefs.memory.layer_cache_mb = prefs.memory.layer_cache_mb.min(MOST_CACHE_MB);
        prefs.memory.media_cache_mb = prefs.memory.media_cache_mb.min(MOST_CACHE_MB);
        let started = tokio::task::spawn_blocking(move || {
            let settings = tempfile::Builder::new().prefix("l8editor-studio-").tempdir().map_err(|_| NOT_STARTED.to_string())?;
            write(&settings.path().join(PREFS_FILE), prefs.to_json().as_bytes())?;
            let engine = Engine::start_in(settings.path().to_path_buf(), |report| {
                if let Some(error) = report["error"].as_str() {
                    eprintln!("Auto-save of a background answer failed: {error}");
                }
            })?;
            Ok::<_, String>(Self { engine, settings: Some(settings) })
        });
        let started = started.await.map_err(|_| NOT_STARTED.to_string())??;
        read(&started.engine, move |session| {
            session.models_dir = models;
            Ok(())
        })
        .await?;
        Ok(started)
    }

    async fn run<T: Send + 'static>(&self, work: impl FnOnce(&mut Backend) -> Result<T, String> + Send + 'static) -> Result<T, String> {
        reply(self.engine.with(work)?).await.map_err(|_| INTERRUPTED.to_string())?
    }

    pub async fn open(&self, project: &str, is_fresh: bool) -> Result<(), String> {
        let project = project.to_string();
        self.run(move |backend| open(backend, &project, is_fresh)).await
    }

    pub async fn import(&self, project: &str, files: &[String]) -> Result<(Vec<Medium>, Vec<Added>), String> {
        let project = project.to_string();
        let (typefaces, files): (Vec<String>, Vec<String>) = files.iter().cloned().partition(|file| fonts::file::is_font(file));
        self.run(move |backend| {
            let media = import(backend, &files)?;
            let added = fonts::import(Path::new(&project), &typefaces)?;
            backend.session().into_iter().filter(|_| !added.is_empty()).for_each(fonts::show);
            Ok((media, added))
        })
        .await
    }
}

impl BackEngine {
    fn finish(&mut self) -> Option<impl FnOnce() + Send + 'static> {
        let (engine, settings) = (self.engine.clone(), self.settings.take()?);
        Some(move || {
            super::desk::end(&engine);
            drop(settings);
        })
    }

    pub async fn end(mut self) {
        if let Some(finish) = self.finish() {
            let _ = tokio::task::spawn_blocking(finish).await;
        }
    }
}

impl Drop for BackEngine {
    fn drop(&mut self) {
        if let Some(finish) = self.finish() {
            std::thread::spawn(finish);
        }
    }
}
