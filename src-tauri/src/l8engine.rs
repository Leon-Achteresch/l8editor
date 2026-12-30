//! A dedicated owner thread preserves L8 Engine's session and undo history across IPC calls.
use l8engine_automation::{Backend, McpServer, base64};
use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, PoisonError, RwLock, atomic::AtomicBool};

#[path = "tracking_requests.rs"]
mod tracking_requests;
use crate::collab::guest::Guest;
use crate::preferences::Keeper;
use tracking_requests::{TrackingRequest, TrackingRequests};

const SHUT_DOWN_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(4);
const STOPPED_EXPORT_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(3);
type SettingsHost = (PathBuf, Box<dyn Fn(Value) + Send>);

pub(crate) enum Request {
    Scrub {
        comp: u64,
        time: f64,
        reply: Sender<Result<Vec<u8>, String>>,
    },
    Call {
        command: String,
        params: Value,
        reply: Sender<Result<Value, String>>,
        frame: Option<tauri::ipc::Channel<tauri::ipc::Response>>,
        tracking_abort: Option<Arc<AtomicBool>>,
    },
    LivePreview {
        params: Value,
        reply: Sender<Result<Vec<u8>, String>>,
    },
    Preview {
        request: crate::preview::PreviewRequest,
        reply: Sender<Result<crate::preview::PreviewSource, String>>,
    },
    With(Box<dyn FnOnce(&mut Backend) + Send>),
    Mcp(Box<dyn FnOnce(&mut McpServer) + Send>),
    Watch(Option<Watcher>),
}

pub(crate) type Watcher = Box<dyn FnMut(&mut l8engine_engine::Session) + Send>;

#[derive(Clone)]
pub struct Engine {
    sender: Sender<Request>,
    tracking_requests: TrackingRequests,
    guest: Arc<RwLock<Option<Arc<Guest>>>>,
}

impl Engine {
    pub fn start() -> Result<Self, String> {
        Self::spawn(None)
    }

    pub fn start_in(folder: PathBuf, report: impl Fn(Value) + Send + 'static) -> Result<Self, String> {
        Self::spawn(Some((folder, Box::new(report))))
    }

    fn spawn(settings: Option<SettingsHost>) -> Result<Self, String> {
        let (sender, receiver) = mpsc::channel::<Request>();
        std::thread::Builder::new().name("l8engine-session".into()).spawn(move || {
            let mut server = McpServer::new(Backend::headless(l8engine_host::session()));
            let mut commands = editor_commands::CommandCache::default();
            let mut frames = editor_pixels::FrameCache::default();
            let mut keeper = settings.and_then(|(folder, report)| {
                let session = server.backend().session()?;
                std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| Keeper::attach(session, &folder, report))).ok()
            });
            let mut watcher: Option<Watcher> = None;
            loop {
                if let Some(watch) = &mut watcher
                    && let Some(session) = server.backend().session()
                {
                    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| watch(session)));
                }
                let received = match &keeper {
                    Some(keeper) => receiver.recv_timeout(keeper.wait()),
                    None => receiver.recv().map_err(|_| RecvTimeoutError::Disconnected),
                };
                if let (Some(keeper), Some(session)) = (keeper.as_mut(), server.backend().session()) {
                    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| keeper.tick(session)));
                }
                let request = match received {
                    Ok(request) => request,
                    Err(RecvTimeoutError::Timeout) => continue,
                    Err(RecvTimeoutError::Disconnected) => break,
                };
                let request = match request {
                    Request::Mcp(work) => {
                        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| work(&mut server)));
                        continue;
                    }
                    Request::Watch(next) => {
                        watcher = next;
                        continue;
                    }
                    request => request,
                };
                let backend = server.backend();
                match request {
                    Request::Scrub { comp, time, reply } => {
                        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                            scrub_frame::render(backend, comp, time)
                        })).unwrap_or_else(|_| Err("L8 Engine hat die Vorschau abgebrochen.".into()));
                        let _ = reply.send(result);
                    }
                    Request::LivePreview { params, reply } => {
                        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                            let (mut preview, time) = crate::viewer::preview(backend, params)?;
                            crate::preview_pool::run(|| {
                                editor_pixels::render_sized(&mut preview, time, crate::viewer::LIVE_PREVIEW_MAX_SIDE).map(|(_, pixels)| pixels)
                            })?
                        })).unwrap_or_else(|_| Err("L8 Engine hat die Vorschau abgebrochen.".into()));
                        let _ = reply.send(result);
                    }
                    Request::Preview { request, reply } => {
                        let source = backend.session().ok_or("Keine lokale Engine-Sitzung".into())
                            .and_then(|session| crate::preview::PreviewSource::capture(session, &request));
                        let _ = reply.send(source);
                    }
                    Request::Mcp(_) | Request::Watch(_) => {}
                    Request::With(work) => {
                        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| work(backend)));
                    }
                    Request::Call { command, mut params, reply, frame, tracking_abort } => {
                        if tracking_abort.is_some() {
                            let arguments = if command == "l8.editorUpdate" { params.get_mut("params") } else { Some(&mut params) };
                            if let Some(arguments) = arguments.and_then(Value::as_object_mut) { arguments.remove("cancellationId"); }
                        }
                        if let Some(session) = backend.session() { session.tracking_abort = tracking_abort; }
                        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                            let known_revision = params.get("commandsRevision").and_then(Value::as_u64);
                            let result = match (command.as_str(), frame) {
                                ("l8.editorUpdate", Some(channel)) => editor_state::update_pixels(backend, params, channel, &mut frames),
                                ("l8.startReport", _) => Ok(keeper.as_mut().map(|keeper| keeper.start_report(&params)).unwrap_or_default()),
                                _ => dispatch(backend, &command, params),
                            };
                            let result = match &keeper {
                                Some(keeper) => keeper.finish(&command, result),
                                None => result,
                            };
                            if command == "l8.workspaceRestore"
                                || backend.session().is_none_or(|session| {
                                    session.active_comp_id().is_none() && session.state.locked_viewer.is_none()
                                })
                            {
                                frames.clear();
                            }
                            result.map(|mut response| {
                                if command == "l8.editorUpdate" { commands.compact(&mut response, known_revision); }
                                response
                            })
                        })).unwrap_or_else(|_| Err("L8 Engine hat den Auftrag abgebrochen. Projekt bitte speichern und erneut öffnen.".into()));
                        if let Some(session) = backend.session() { session.tracking_abort = None; }
                        let _ = reply.send(result);
                    }
                }
            }
        }).map_err(|e| format!("Engine konnte nicht gestartet werden: {e}"))?;
        Ok(Self {
            sender,
            tracking_requests: TrackingRequests::default(),
            guest: Arc::default(),
        })
    }

    pub(crate) fn call(&self, command: String, params: Value) -> Result<Value, String> {
        let tracking = self.tracking_requests.prepare(&command, &params)?;
        self.call_prepared(command, params, None, tracking)
    }

    fn call_prepared(
        &self,
        command: String,
        params: Value,
        frame: Option<tauri::ipc::Channel<tauri::ipc::Response>>,
        tracking: Option<TrackingRequest>,
    ) -> Result<Value, String> {
        match self.guest() {
            Some(guest) => crate::collab::route::call(self, &guest, command, params, |command, params| self.call_directly(command, params, frame, tracking)),
            None => self.call_directly(command, params, frame, tracking),
        }
    }

    pub(crate) fn guest(&self) -> Option<Arc<Guest>> {
        self.guest.read().unwrap_or_else(PoisonError::into_inner).clone()
    }

    pub(crate) fn join(&self, guest: Option<Arc<Guest>>) {
        *self.guest.write().unwrap_or_else(PoisonError::into_inner) = guest;
    }

    pub(crate) fn watch(&self, watcher: Option<Watcher>) -> Result<(), String> {
        self.sender.send(Request::Watch(watcher)).map_err(|_| "Engine ist nicht verfügbar".to_string())
    }

    fn call_directly(
        &self,
        command: String,
        params: Value,
        frame: Option<tauri::ipc::Channel<tauri::ipc::Response>>,
        tracking: Option<TrackingRequest>,
    ) -> Result<Value, String> {
        let (reply, receiver) = mpsc::channel();
        self.sender
            .send(Request::Call {
                command,
                params,
                reply,
                frame,
                tracking_abort: tracking.as_ref().map(|request| request.flag.clone()),
            })
            .map_err(|_| "Engine ist nicht verfügbar".to_string())?;
        receiver
            .recv()
            .map_err(|_| "Engine-Verbindung unterbrochen".to_string())?
    }

    pub(crate) fn discard_changes(&self) -> Result<(), String> {
        self.post(|backend| {
            if let Some(session) = backend.session() {
                session.end_recovery();
            }
        })
    }

    pub(crate) fn shut_down(&self) {
        self.tracking_requests.cancel_all();
        let ended = self.with(|backend| {
            if let Some(session) = backend.session() {
                session.stop_render();
                session.end_session();
                session.wait_for_render(STOPPED_EXPORT_TIMEOUT);
            }
        });
        if let Ok(ended) = ended {
            let _ = ended.recv_timeout(SHUT_DOWN_TIMEOUT);
        }
    }

    pub(crate) fn tool(&self, name: String, args: Value) -> Result<l8engine_automation::tools::Reply, String> {
        crate::agent_wait::run_blocking(self, &crate::agent_wait::Call { name, args, undo: None, epoch: None, stopped: std::sync::Arc::new(|| false) })
    }

    pub(crate) fn post(&self, work: impl FnOnce(&mut Backend) + Send + 'static) -> Result<(), String> {
        self.sender
            .send(Request::With(Box::new(work)))
            .map_err(|_| "Engine ist nicht verfügbar".to_string())
    }

    pub(crate) fn with<T: Send + 'static>(
        &self,
        work: impl FnOnce(&mut Backend) -> T + Send + 'static,
    ) -> Result<mpsc::Receiver<T>, String> {
        let (reply, receiver) = mpsc::channel();
        self.post(move |backend| {
            let _ = reply.send(work(backend));
        })?;
        Ok(receiver)
    }

    pub(crate) fn serve<T: Send + 'static>(
        &self,
        work: impl FnOnce(&mut McpServer) -> T + Send + 'static,
    ) -> Result<mpsc::Receiver<T>, String> {
        let (reply, receiver) = mpsc::channel();
        self.sender
            .send(Request::Mcp(Box::new(move |server| {
                let _ = reply.send(work(server));
            })))
            .map_err(|_| "Engine ist nicht verfügbar".to_string())?;
        Ok(receiver)
    }

    pub(crate) fn clone_sender(&self) -> Sender<Request> {
        self.sender.clone()
    }

    pub(crate) fn preview_source(
        sender: Sender<Request>,
        request: &crate::preview::PreviewRequest,
    ) -> Result<crate::preview::PreviewSource, String> {
        let (reply, receiver) = mpsc::channel();
        sender
            .send(Request::Preview {
                request: request.clone(),
                reply,
            })
            .map_err(|_| "Engine ist nicht verfügbar")?;
        receiver
            .recv()
            .map_err(|_| "Engine-Verbindung unterbrochen")?
    }
}

#[path = "editor_commands.rs"]
mod editor_commands;
#[path = "editor_pixels.rs"]
mod editor_pixels;
#[path = "editor_state.rs"]
mod editor_state;
#[path = "viewer_pin.rs"]
mod viewer_pin;
#[path = "project_thumbnail.rs"]
mod project_thumbnail;
#[path = "scrub_frame.rs"]
mod scrub_frame;

fn dispatch(backend: &mut Backend, command: &str, params: Value) -> Result<Value, String> {
    if let Some(result) = crate::preferences::dispatch(backend, command, &params) {
        return result;
    }
    if command == "l8.allowMediaFolder" {
        let folder = params["folder"].as_str().ok_or("Ungültiger Medienordner")?;
        let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
        return session.allow_media_folder(folder).map_err(|error| error.to_string());
    }
    if command == "l8.existingOutputs" {
        let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
        return session.existing_outputs(&params).map_err(|error| error.to_string());
    }
    if command == "l8.workspaceCapture" {
        let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
        let project = session
            .project
            .to_file_json_with_view(&session.saved_view(), true)
            .map_err(|e| e.to_string())?;
        return Ok(
            json!({"project": project, "path": session.path, "preferences": session.prefs, "keymaps": session.keymaps}),
        );
    }
    if command == "l8.workspaceSettingsRestore" {
        let preferences = serde_json::from_value::<l8engine_engine::prefs::Prefs>(
            params
                .get("preferences")
                .cloned()
                .ok_or("Ungültige Einstellungen")?,
        )
        .map_err(|e| e.to_string())?;
        let keymaps = params
            .get("keymaps")
            .map(|value| {
                serde_json::from_value::<l8engine_engine::shortcuts::Keymaps>(value.clone())
            })
            .transpose()
            .map_err(|e| e.to_string())?;
        let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
        session.prefs = preferences;
        session.prefs_revision += 1;
        session.save_prefs();
        if let Some(keymaps) = keymaps {
            session.keymaps = keymaps;
            session.shortcuts_changed();
        }
        return Ok(Value::Null);
    }
    if command == "l8.workspaceRestore" {
        let text = params
            .get("project")
            .and_then(Value::as_str)
            .ok_or("Ungültiges Projekt")?;
        let project =
            l8engine_engine::project::Project::from_json(text).map_err(|e| e.to_string())?;
        let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
        let path = params
            .get("path")
            .and_then(Value::as_str)
            .map(str::to_owned);
        path.as_deref().map_or(Ok(()), |path| session.check_project(path)).map_err(|e| e.to_string())?;
        session.replace_project(project, path);
        session.restore_view(&l8engine_engine::project::saved_view(text));
        session.mark_unsaved();
        return Ok(Value::Null);
    }
    if command == "l8.editorUpdate" {
        return editor_state::update(backend, params);
    }
    if command == "l8.editorState" {
        return editor_state::read(backend, params);
    }
    if command == "l8.thumbnail" {
        return project_thumbnail::thumbnail(backend, params);
    }
    if command == "l8.snapshot" {
        let mut project = backend
            .exec("project.summary", json!({}))
            .map_err(|e| e.to_string())?;
        if let Some(session) = backend.session() {
            project["epoch"] = json!(session.script_ui.project_epoch);
        }
        let comp = if project["activeComp"].is_null() {
            Value::Null
        } else {
            backend
                .exec("comp.info", json!({}))
                .map_err(|e| e.to_string())?
        };
        let layer = match project["selectedLayers"]
            .as_array()
            .and_then(|layers| layers.first())
        {
            Some(id) if !comp.is_null() => backend
                .exec("layer.tree", json!({"layer": id}))
                .map_err(|e| e.to_string())?,
            _ => Value::Null,
        };
        let viewer = crate::viewer::layers(backend)?;
        let viewer_pin = viewer_pin::current(backend);
        return Ok(Value::from_iter([
            ("project", project),
            ("comp", comp),
            ("layer", layer),
            ("viewer", viewer),
            ("viewerPin", json!(viewer_pin)),
        ]));
    }
    if command == "l8.frame" {
        let time = params.get("time").and_then(Value::as_f64);
        if time.is_some_and(|t| !t.is_finite() || t < 0.0) {
            return Err("Ungültige Vorschauzeit".into());
        }
        let max_side = match params.get("maxSide") {
            None => 960,
            Some(value) => value
                .as_u64()
                .filter(|side| (1..=1920).contains(side))
                .ok_or("Ungültige Vorschauauflösung (1–1920 px)")?
                as u32,
        };
        if let Some(requested) = params.get("viewerPin") {
            let pin = viewer_pin::current(backend)
                .filter(|pin| requested.as_u64() == Some(pin.comp))
                .ok_or("Die angepinnte Vorschau ist nicht mehr verfügbar.")?;
            return frame_png(backend, Some(pin.comp), Some(pin.time), max_side);
        }
        return frame_png(backend, None, time, max_side);
    }
    backend.exec(command, params).map_err(|e| e.to_string())
}

fn frame_png(
    backend: &mut Backend,
    comp: Option<u64>,
    time: Option<f64>,
    max_side: u32,
) -> Result<Value, String> {
    let comp = comp.map(|id| json!(id));
    let frame = backend
        .render(comp.as_ref(), time, max_side)
        .map_err(|e| e.to_string())?;
    Ok(json!({"src": format!("data:image/png;base64,{}", base64::encode(&frame.png)),
        "width": frame.width, "height": frame.height, "time": frame.time}))
}

pub const PRO_COMMANDS: &[&str] = &["variants.queue"];

pub fn reaches_pro_command(command: &str, params: &Value) -> bool {
    fn mentions(value: &Value) -> bool {
        match value {
            Value::String(text) => PRO_COMMANDS.iter().any(|pro| text.contains(pro)),
            Value::Array(items) => items.iter().any(mentions),
            Value::Object(map) => map.values().any(mentions),
            _ => false,
        }
    }
    PRO_COMMANDS.contains(&command) || mentions(params)
}

fn purges_frames(command: &str, params: &Value) -> bool {
    let (command, params) = match command {
        "l8.editorUpdate" => (params["command"].as_str().unwrap_or_default(), &params["params"]),
        _ => (command, params),
    };
    command == "l8.clearCaches" || command == "edit.purge" && matches!(params["what"].as_str().unwrap_or("all"), "all" | "memoryAndDisk" | "memory" | "image" | "disk" | "3d")
}

fn purge_after(purge: bool, result: Result<Value, String>, previews: &crate::preview::Previews) -> Result<Value, String> {
    if purge && result.as_ref().is_ok_and(|response| response["error"].is_null()) {
        previews.purge()?;
    }
    result
}

fn include_frames(storage: bool, result: Result<Value, String>, previews: &crate::preview::Previews) -> Result<Value, String> {
    let mut value = result?;
    if storage {
        if let Ok(place) = serde_json::from_value(value["frames"].take()) {
            previews.settle(&place)?;
        }
        value["disk"]["bytes"] = json!(value["disk"]["bytes"].as_u64().unwrap_or_default() + previews.bytes());
    }
    Ok(value)
}

#[tauri::command]
pub async fn l8engine_call(
    engine: tauri::State<'_, Engine>,
    previews: tauri::State<'_, crate::preview::Previews>,
    command: String,
    params: Value,
) -> Result<Value, String> {
    if reaches_pro_command(&command, &params) {
        return Err("Varianten aus CSV laufen nur über die Pro-Prüfung.".into());
    }
    let tracking = engine.tracking_requests.prepare(&command, &params)?;
    let (engine, previews) = (engine.inner().clone(), previews.inner().clone());
    tauri::async_runtime::spawn_blocking(move || {
        let purge = purges_frames(&command, &params);
        let storage = matches!(command.as_str(), "l8.storage" | "l8.clearCaches");
        let result = purge_after(purge, engine.call_prepared(command, params, None, tracking), &previews);
        include_frames(storage, result, &previews)
    })
    .await
    .map_err(|e| format!("Engine-Auftrag fehlgeschlagen: {e}"))?
}

#[tauri::command]
pub async fn l8engine_editor_update(
    engine: tauri::State<'_, Engine>,
    previews: tauri::State<'_, crate::preview::Previews>,
    params: Value,
    on_frame: tauri::ipc::Channel<tauri::ipc::Response>,
) -> Result<Value, String> {
    let tracking = engine
        .tracking_requests
        .prepare("l8.editorUpdate", &params)?;
    let (engine, previews) = (engine.inner().clone(), previews.inner().clone());
    tauri::async_runtime::spawn_blocking(move || {
        let purge = purges_frames("l8.editorUpdate", &params);
        purge_after(purge, engine.call_prepared("l8.editorUpdate".into(), params, Some(on_frame), tracking), &previews)
    })
    .await
    .map_err(|error| format!("Engine-Auftrag fehlgeschlagen: {error}"))?
}

#[tauri::command]
pub fn l8engine_cancel_tracking(engine: tauri::State<'_, Engine>, id: String) -> bool {
    engine.tracking_requests.cancel(&id)
}

/// Render only pixels, preserving editor time, history and command availability.
#[tauri::command]
pub async fn l8engine_scrub_frame(
    engine: tauri::State<'_, Engine>,
    comp: u64,
    time: f64,
) -> Result<tauri::ipc::Response, String> {
    let sender = engine.sender.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let (reply, receiver) = mpsc::channel();
        sender
            .send(Request::Scrub { comp, time, reply })
            .map_err(|_| "Engine ist nicht verfügbar")?;
        let packet = receiver
            .recv()
            .map_err(|_| "Engine-Verbindung unterbrochen")??;
        Ok(tauri::ipc::Response::new(packet))
    })
    .await
    .map_err(|error| format!("Vorschau fehlgeschlagen: {error}"))?
}

#[tauri::command]
pub async fn l8engine_live_preview(
    engine: tauri::State<'_, Engine>,
    params: Value,
) -> Result<tauri::ipc::Response, String> {
    let sender = engine.sender.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let (reply, receiver) = mpsc::channel();
        sender
            .send(Request::LivePreview { params, reply })
            .map_err(|_| "Engine ist nicht verfügbar")?;
        let packet = receiver
            .recv()
            .map_err(|_| "Engine-Verbindung unterbrochen")??;
        Ok(tauri::ipc::Response::new(packet))
    })
    .await
    .map_err(|error| format!("Vorschau fehlgeschlagen: {error}"))?
}

#[cfg(test)]
#[path = "editor_benchmark.rs"]
mod editor_benchmark;
#[cfg(test)]
#[path = "export_tests.rs"]
mod export_tests;
#[cfg(test)]
#[path = "export_replacing_tests.rs"]
mod export_replacing_tests;
#[cfg(test)]
#[path = "text_direction_tests.rs"]
mod text_direction_tests;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn purging_the_engine_caches_also_ends_the_preview() {
        for what in ["all", "memoryAndDisk", "memory", "image", "disk", "3d"] {
            let params = json!({"what":what});
            assert!(purges_frames("edit.purge", &params), "{what}");
            assert!(purges_frames("l8.editorUpdate", &json!({"command":"edit.purge","params":params})), "{what}");
        }
        assert!(purges_frames("edit.purge", &json!({})));
        for (command, params) in [
            ("edit.purge", json!({"what":"snapshot"})),
            ("edit.purgeUndo", json!({})),
            ("l8.editorUpdate", json!({"command":"edit.undo","params":{"what":"all"}})),
            ("l8.editorUpdate", json!({})),
        ] {
            assert!(!purges_frames(command, &params), "{command} {params}");
        }
        assert!(purges_frames("l8.clearCaches", &json!({})));
        let engine = Engine::start().unwrap();
        let previews = crate::preview::Previews::default();
        let stored = Ok(json!({"frames": {"folder": null, "limit": 7}, "disk": {"bytes": 5}}));
        assert_eq!(include_frames(false, stored.clone(), &previews), stored);
        assert_eq!(include_frames(true, stored, &previews).unwrap(), json!({"frames": null, "disk": {"bytes": 5}}));
        let result = engine.call("edit.purge".into(), json!({"what":"memory"}));
        assert_eq!(purge_after(true, result, &previews).unwrap()["purged"], "memory");
        assert!(purge_after(true, Err("x".into()), &previews).is_err());
    }

    #[test]
    fn workspace_checkpoint_round_trips_without_changing_local_save_state() {
        let engine = Engine::start().unwrap();
        engine
            .call("comp.new".into(), json!({"width":64,"height":36}))
            .unwrap();
        let before = engine.call("project.summary".into(), json!({})).unwrap();
        let checkpoint = engine
            .call("l8.workspaceCapture".into(), json!({}))
            .unwrap();
        assert_eq!(
            engine.call("project.summary".into(), json!({})).unwrap(),
            before
        );
        engine.call("file.newProject".into(), json!({})).unwrap();
        engine
            .call("l8.workspaceRestore".into(), checkpoint)
            .unwrap();
        assert_eq!(
            engine.call("project.summary".into(), json!({})).unwrap()["items"],
            before["items"]
        );
        let restored = engine.call("project.summary".into(), json!({})).unwrap();
        assert!(
            engine
                .call("l8.workspaceRestore".into(), json!({"project":"invalid"}))
                .is_err()
        );
        assert_eq!(
            engine.call("project.summary".into(), json!({})).unwrap(),
            restored
        );
    }

    #[test]
    fn workspace_settings_are_independent_of_project_recovery_and_validated_before_changes() {
        let engine = Engine::start().unwrap();
        let checkpoint = engine
            .call("l8.workspaceCapture".into(), json!({}))
            .unwrap();
        let mut settings = checkpoint.clone();
        settings["preferences"]["general"]["undoLevels"] = json!(25);
        engine
            .call("l8.workspaceSettingsRestore".into(), settings.clone())
            .unwrap();
        engine
            .call("l8.workspaceRestore".into(), checkpoint)
            .unwrap();
        let current = engine
            .call("l8.workspaceCapture".into(), json!({}))
            .unwrap();
        assert_eq!(current["preferences"]["general"]["undoLevels"], 25);
        settings["keymaps"] = json!(42);
        assert!(
            engine
                .call("l8.workspaceSettingsRestore".into(), settings)
                .is_err()
        );
        assert_eq!(
            engine
                .call("l8.workspaceCapture".into(), json!({}))
                .unwrap()["preferences"],
            current["preferences"]
        );
    }

    #[test]
    fn editor_command_revisions_work_across_owner_thread_requests_and_clients() {
        let engine = Engine::start().unwrap();
        let update = |command, params, revision| {
            engine.call("l8.editorUpdate".into(),
            json!({"command":command,"params":params,"bindings":false,"render":false,"commandsRevision":revision})).unwrap()
        };
        let first = update("project.summary", json!({}), Value::Null);
        assert!(first["commands"].is_array());
        let revision = first["commandsRevision"].clone();
        let same = update("project.summary", json!({}), revision.clone());
        assert!(same.get("commands").is_none());
        let changed = update(
            "comp.new",
            json!({"width":64,"height":36}),
            revision.clone(),
        );
        assert!(changed["commands"].is_array());
        assert_ne!(changed["commandsRevision"], revision);
        let other_client = update("project.summary", json!({}), revision);
        assert!(other_client["commands"].is_array());
        let remount = update("project.summary", json!({}), Value::Null);
        assert!(remount["commands"].is_array());
    }

    #[test]
    fn preview_frames_use_the_requested_resolution_without_changing_editor_time() {
        let engine = Engine::start().unwrap();
        let call = |id: &str, params| engine.call(id.into(), params).unwrap();
        call(
            "comp.new",
            json!({"width":640,"height":360,"duration":1,"frameRate":30}),
        );
        call("layer.newSolid", json!({"color":"#ff0000"}));
        call("time.set", json!({"frame":15}));
        let before = call("project.summary", json!({}));
        for index in 0..3 {
            let frame = call(
                "l8.frame",
                json!({"time":index as f64 / 30.0,"maxSide":160}),
            );
            assert_eq!(
                (frame["width"].as_u64(), frame["height"].as_u64()),
                (Some(160), Some(90))
            );
            let png = base64::decode(
                frame["src"]
                    .as_str()
                    .unwrap()
                    .strip_prefix("data:image/png;base64,")
                    .unwrap(),
            )
            .unwrap();
            let pixels = image::load_from_memory(&png).unwrap().to_rgba8();
            assert_eq!(pixels.get_pixel(80, 45).0, [255, 0, 0, 255]);
        }
        assert_eq!(call("project.summary", json!({})), before);
        for max_side in [json!(0), json!(-1), json!(1921), json!(1.5), json!("160")] {
            assert!(
                engine
                    .call("l8.frame".into(), json!({"maxSide":max_side}))
                    .is_err()
            );
        }
        assert_eq!(call("l8.frame", json!({}))["width"], 640);
    }

    #[test]
    fn effect_library_applies_and_exposes_editable_parameters() {
        let engine = Engine::start().unwrap();
        let call = |id: &str, p| engine.call(id.into(), p).unwrap();
        call(
            "comp.new",
            json!({"width":64,"height":36,"duration":1,"frameRate":30}),
        );
        let layer = call("layer.newSolid", json!({"color":"#ff0000"}))["layer"]
            .as_u64()
            .unwrap();
        let effects = call("effect.list", json!({"filter":"ec.blur.gaussian"}));
        assert!(
            effects
                .as_array()
                .unwrap()
                .iter()
                .any(|effect| effect["id"] == "ec.blur.gaussian")
        );
        call(
            "effect.apply",
            json!({"layers":[layer],"effect":"ec.blur.gaussian"}),
        );
        call(
            "prop.set",
            json!({"layer":layer,"path":"effects/#1/blurriness","value":20,"time":0,"timeBase":"comp"}),
        );
        assert_eq!(
            call(
                "prop.get",
                json!({"layer":layer,"path":"effects/#1/blurriness"})
            )["value"],
            20.0
        );
        assert!(call("l8.snapshot", json!({}))["layer"]["properties"]["children"].is_array());
        assert!(
            call("l8.frame", json!({"time":0}))["src"]
                .as_str()
                .unwrap()
                .starts_with("data:image/png;base64,")
        );
        call("edit.undo", json!({}));
        assert_eq!(
            call(
                "prop.get",
                json!({"layer":layer,"path":"effects/#1/blurriness"})
            )["value"],
            0.0
        );
    }

    #[test]
    fn inspector_keys_keep_comp_time_and_undo_boundaries() {
        let engine = Engine::start().unwrap();
        let call = |id: &str, p| engine.call(id.into(), p).unwrap();
        call(
            "comp.new",
            json!({"name":"Keyframe test","width":64,"height":36,"duration":5,"frameRate":30}),
        );
        let layer = call("layer.newSolid", json!({"color":"#ff0000"}))["layer"]
            .as_u64()
            .unwrap();
        call("layer.timing", json!({"start":1}));
        call("layer.timeStretch", json!({"percent":200}));
        call("time.set", json!({"time":2}));
        call(
            "prop.addKey",
            json!({"layer":layer,"path":"transform/opacity","value":0,"time":2,"timeBase":"comp"}),
        );
        call(
            "prop.addKey",
            json!({"layer":layer,"path":"transform/opacity","value":100,"time":3,"timeBase":"comp"}),
        );
        let property = call(
            "prop.get",
            json!({"layer":layer,"path":"transform/opacity"}),
        );
        assert_eq!(property["keys"][0]["compTime"], 2.0);
        assert_eq!(property["keys"][0]["layerTime"], 0.5);
        let snapshot = call("l8.snapshot", json!({}));
        assert!(snapshot["layer"]["properties"]["children"].is_array());
        assert_eq!(snapshot["comp"]["layers"][0]["stretch"], 200.0);
        let selection = json!({"keys":[{"layer":layer,"prop":"transform/opacity","time":0.5}],"timeBase":"layer"});
        call(
            "engine.batch",
            json!({"label":"Ease", "steps":[
                {"command":"keys.select","params":selection}, {"command":"keys.easyEase","params":{}}
            ]}),
        );
        let eased = call("prop.get", json!({"path":"transform/opacity"}));
        assert_ne!(eased["keys"][0]["out"], property["keys"][0]["out"]);
        call(
            "engine.batch",
            json!({"label":"Delete", "steps":[
                {"command":"keys.select","params":selection}, {"command":"keys.delete","params":{}}
            ]}),
        );
        assert_eq!(
            call("prop.get", json!({"path":"transform/opacity"}))["keys"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        call("edit.undo", json!({}));
        assert_eq!(
            call("prop.get", json!({"path":"transform/opacity"}))["keys"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        // The two keys must produce different images, through the same IPC dispatch used by the UI.
        assert_ne!(
            call("l8.frame", json!({"time":2}))["src"],
            call("l8.frame", json!({"time":3}))["src"]
        );
        call("layer.select", json!({"layers":[]}));
        assert!(call("l8.snapshot", json!({}))["layer"].is_null());
    }

    #[test]
    fn rendered_pixels_animation_and_video_export() {
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec(
                "comp.new",
                json!({"name":"Render test","width":64,"height":36,"duration":0.1,"frameRate":30}),
            )
            .unwrap();
        backend
            .exec("layer.newSolid", json!({"color":"#ff0000"}))
            .unwrap();
        let frame = backend.render(None, Some(0.0), 64).unwrap();
        let pixels = image::load_from_memory(&frame.png).unwrap().to_rgba8();
        assert_eq!(pixels.dimensions(), (64, 36));
        assert_eq!(pixels.get_pixel(32, 18).0, [255, 0, 0, 255]);
        backend
            .exec(
                "prop.addKey",
                json!({"path":"transform/opacity","value":0,"time":0}),
            )
            .unwrap();
        backend
            .exec(
                "prop.addKey",
                json!({"path":"transform/opacity","value":100,"time":0.0666666667}),
            )
            .unwrap();
        let first = backend.render(None, Some(0.0), 64).unwrap();
        let last = backend.render(None, Some(2.0 / 30.0), 64).unwrap();
        assert_ne!(first.png, last.png);
        let path = std::env::temp_dir().join(format!("l8-video-{}.mp4", std::process::id()));
        backend
            .exec("renderQueue.add", json!({"output":path,"format":"h264"}))
            .unwrap();
        backend
            .exec("renderQueue.render", json!({"wait":true}))
            .unwrap();
        let video = std::fs::read(&path).unwrap();
        assert!(video.len() > 100);
        assert_eq!(&video[4..8], b"ftyp");
        // Decode our own export through the production media importer.
        backend
            .exec("file.import", json!({"paths":[path],"newComp":true}))
            .unwrap();
        let decoded = backend.render(None, Some(2.0 / 30.0), 64).unwrap();
        assert_eq!((decoded.width, decoded.height), (64, 36));
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn edits_render_undo_and_save_roundtrip() {
        let engine = Engine::start().unwrap();
        let call = |id: &str, p| engine.call(id.into(), p).unwrap();
        let caps = call("app.capabilities", json!({}));
        assert!(caps["commands"].as_u64().unwrap() > 100);
        assert!(caps["effects"]["total"].as_u64().unwrap() > 100);
        call(
            "comp.new",
            json!({"name":"Integration", "width":64,"height":36,"duration":1,"frameRate":30}),
        );
        call("layer.newSolid", json!({"name":"Red", "color":"#ff0000"}));
        let frame = call("l8.frame", json!({"time":0}));
        assert!(
            frame["src"]
                .as_str()
                .unwrap()
                .starts_with("data:image/png;base64,iVBOR")
        );
        call("edit.undo", json!({}));
        assert_eq!(
            call("l8.snapshot", json!({}))["comp"]["layers"]
                .as_array()
                .unwrap()
                .len(),
            0
        );
        call("edit.redo", json!({}));
        assert_eq!(
            call("l8.snapshot", json!({}))["comp"]["layers"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        let path =
            std::env::temp_dir().join(format!("l8-integration-{}.ecproj", std::process::id()));
        call("file.saveAs", json!({"path":path}));
        call("file.newProject", json!({}));
        call("file.open", json!({"path":path}));
        assert_eq!(
            call("l8.snapshot", json!({}))["comp"]["name"],
            "Integration"
        );
        std::fs::remove_file(path).unwrap();
        assert!(engine.call("not.a.command".into(), json!({})).is_err());
        assert!(engine.call("l8.frame".into(), json!({"time":-1})).is_err());
        assert!(call("project.summary", json!({})).is_object());
    }
}

#[cfg(test)]
mod tracking_cancellation_tests {
    use super::*;
    #[test]
    fn a_registered_cancel_rolls_back_before_execution_and_late_signals_are_ignored() {
        let engine = Engine::start().unwrap();
        engine
            .call("comp.new".into(), json!({"width":64,"height":36}))
            .unwrap();
        let target = engine
            .call("layer.newText".into(), json!({"text":"Before"}))
            .unwrap()["layer"]
            .clone();
        let before = engine.call("l8.snapshot".into(), json!({})).unwrap();
        let params = json!({"command":"engine.batch","params":{"cancellationId":"owned-request","steps":[
            {"command":"layer.rename","params":{"layer":target,"name":"Unwanted"}},
            {"command":"track.analyze","params":{"wait":true}}
        ]},"render":false,"bindings":false});
        let request = engine
            .tracking_requests
            .prepare("l8.editorUpdate", &params)
            .unwrap();
        assert!(!engine.tracking_requests.cancel("foreign-request"));
        assert!(engine.tracking_requests.cancel("owned-request"));
        let response = engine
            .call_prepared("l8.editorUpdate".into(), params, None, request)
            .unwrap();
        assert_eq!(response["cancelled"], true);
        assert_eq!(response["commandSucceeded"], false);
        assert!(response.get("error").is_none());
        assert_eq!(response["snapshot"], before);
        assert!(!engine.tracking_requests.cancel("owned-request"));
        engine
            .call(
                "layer.rename".into(),
                json!({"layer":target,"name":"After"}),
            )
            .unwrap();
        assert_eq!(
            engine.call("l8.snapshot".into(), json!({})).unwrap()["comp"]["layers"][0]["name"],
            "After"
        );
    }
}
