use super::types::{Project, ProjectFile, Style, Thread, ThreadMeta, ThreadPatch, Version};
use super::background::desk::Capacity;
use super::media_check::{self, Checked};
use super::search::{self, Hit};
use super::{Studio, files, projects, styles, threads, versions};
use crate::ai::requests::AiRequests;
use crate::l8engine::Engine;
use crate::mcp::config::{config_dir, home_dir};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, State};

const BROKEN: &str = "Der Auftrag wurde unterbrochen.";
const STILL_WORKING: &str = "Dieser Chat arbeitet gerade. Stopp zuerst die Antwort.";
const PROJECTS: &str = "projects";

pub(crate) fn root(app: &AppHandle) -> PathBuf {
    files::root(&config_dir(&app.config().identifier))
}

pub(crate) async fn work<T: Send + 'static>(app: &AppHandle, studio: &Studio, key: &str, run: impl FnOnce(&Path) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let (root, studio, key) = (root(app), studio.clone(), key.to_string());
    tauri::async_runtime::spawn_blocking(move || studio.alone(&key, || run(&root))).await.map_err(|_| BROKEN.to_string())?
}

fn places(app: &AppHandle) -> Vec<PathBuf> {
    let paths = app.path();
    paths.video_dir().into_iter().chain(paths.document_dir()).chain([home_dir()]).collect()
}

#[tauri::command]
pub fn studio_capacity(studio: State<'_, Studio>) -> Capacity {
    studio.desk.capacity()
}

#[tauri::command]
pub async fn studio_projects(app: AppHandle, studio: State<'_, Studio>) -> Result<Vec<Project>, String> {
    work(&app, &studio, PROJECTS, |root| Ok(projects::list(root))).await
}

#[tauri::command]
pub async fn studio_project_create(app: AppHandle, studio: State<'_, Studio>, name: String) -> Result<ProjectFile, String> {
    let places = places(&app);
    work(&app, &studio, PROJECTS, move |_| projects::create(&places, &name).map(|path| ProjectFile { path: path.to_string_lossy().into_owned() })).await
}

#[tauri::command]
pub async fn studio_thread_load(app: AppHandle, studio: State<'_, Studio>, id: String) -> Result<Thread, String> {
    work(&app, &studio, &id.clone(), move |root| threads::load(root, &id)).await
}

#[tauri::command]
pub async fn studio_thread_save(app: AppHandle, studio: State<'_, Studio>, thread: Thread) -> Result<(), String> {
    work(&app, &studio, &thread.meta.id.clone(), move |root| threads::save(root, thread)).await
}

#[tauri::command]
pub async fn studio_thread_update(app: AppHandle, studio: State<'_, Studio>, id: String, patch: ThreadPatch) -> Result<ThreadMeta, String> {
    work(&app, &studio, &id.clone(), move |root| threads::update(root, &id, patch)).await
}

#[tauri::command]
pub async fn studio_thread_delete(app: AppHandle, studio: State<'_, Studio>, requests: State<'_, AiRequests>, id: String) -> Result<(), String> {
    let desk = studio.desk.clone();
    let children = work(&app, &studio, &id.clone(), {
        let id = id.clone();
        move |root| Ok(threads::children(root, &id))
    })
    .await?;
    if children.iter().chain([&id]).any(|id| desk.works_behind(id) || requests.is_running(id)) {
        return Err(STILL_WORKING.into());
    }
    work(&app, &studio, &id.clone(), move |root| threads::delete(root, &id)).await
}

#[tauri::command]
pub async fn studio_thread_search(app: AppHandle, text: String) -> Result<Vec<Hit>, String> {
    let root = root(&app);
    tauri::async_runtime::spawn_blocking(move || search::find(&root, &text)).await.map_err(|_| BROKEN.to_string())
}

#[tauri::command]
pub async fn studio_thread_fork(app: AppHandle, studio: State<'_, Studio>, thread: String, version: String, title: String) -> Result<Thread, String> {
    work(&app, &studio, &thread.clone(), move |root| versions::fork(root, &thread, &version, &title)).await
}

#[tauri::command]
pub async fn studio_version_create(app: AppHandle, studio: State<'_, Studio>, engine: State<'_, Engine>, thread: String, end: u64) -> Result<Option<Version>, String> {
    let engine = engine.inner().clone();
    work(&app, &studio, &thread.clone(), move |root| versions::create(&engine, root, &thread, end)).await
}

#[tauri::command]
pub async fn studio_version_current(app: AppHandle, studio: State<'_, Studio>, engine: State<'_, Engine>, thread: String) -> Result<Option<String>, String> {
    let (engine, seen) = (engine.inner().clone(), studio.seen.clone());
    work(&app, &studio, &thread.clone(), move |root| versions::current(&engine, root, &thread, &seen)).await
}

#[tauri::command]
pub async fn studio_version_restore(app: AppHandle, studio: State<'_, Studio>, engine: State<'_, Engine>, thread: String, version: String) -> Result<Version, String> {
    let engine = engine.inner().clone();
    let safety = work(&app, &studio, &thread.clone(), move |root| versions::restore(&engine, root, &thread, &version)).await?;
    let _ = crate::agent_tools::notify_changed(&app);
    Ok(safety)
}

#[tauri::command]
pub async fn studio_media_check(paths: Vec<String>) -> Result<Vec<Checked>, String> {
    tauri::async_runtime::spawn_blocking(move || media_check::check(paths)).await.map_err(|_| BROKEN.to_string())
}

#[tauri::command]
pub async fn studio_styles(app: AppHandle, studio: State<'_, Studio>) -> Result<Vec<Style>, String> {
    work(&app, &studio, styles::KEY, |root| Ok(styles::list(root))).await
}

#[tauri::command]
pub async fn studio_style_save(app: AppHandle, studio: State<'_, Studio>, style: Style) -> Result<Style, String> {
    work(&app, &studio, styles::KEY, move |root| styles::save(root, style)).await
}

#[tauri::command]
pub async fn studio_style_delete(app: AppHandle, studio: State<'_, Studio>, id: String) -> Result<(), String> {
    work(&app, &studio, styles::KEY, move |root| styles::delete(root, &id)).await
}
