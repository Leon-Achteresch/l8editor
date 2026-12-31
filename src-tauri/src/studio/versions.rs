use super::files::{self, Found, read_json, write, write_json};
use super::main_video::{self, main_of};
use super::names::{self, claim_file, first_free, same_file};
use super::projects::EXTENSION;
use super::threads;
use super::types::{Talk, Thread, ThreadMeta, Version};
use crate::l8engine::Engine;
use image::ExtendedColorType;
use image::codecs::jpeg::JpegEncoder;
use l8engine_automation::{Backend, base64};
use l8engine_engine::Session;
use l8engine_engine::config::atomic_write;
use l8engine_engine::project::{ItemKind, Project, SavedView};
use l8engine_engine::time::Tick;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError, Weak};
use std::time::Duration;

const FILE: &str = "versions.json";
const FOLDER: &str = "versions";
const IMAGE_END: &str = "jpg";
const IMAGE_SIDE: u32 = 320;
const IMAGE_QUALITY: u8 = 72;
const IMAGE_AT: f64 = 0.4;
const IMAGE_START: &str = "data:image/jpeg;base64,";
const SAVE_PAUSES: [Duration; 4] = [Duration::from_millis(250), Duration::from_millis(500), Duration::from_secs(1), Duration::from_secs(2)];
const ORIGINAL: u32 = 0;
const FIRST: u32 = 1;
const NO_SESSION: &str = "Keine lokale Engine-Sitzung";
const DISCONNECTED: &str = "Engine-Verbindung unterbrochen";
pub const NO_PROJECT: &str = "Dieser Chat hat noch kein Projekt.";
pub const NOT_OPEN: &str = "Das Projekt dieses Chats ist gerade nicht offen. Öffne es zuerst.";
pub const FOLDER_GONE: &str = "Der Ordner dieses Projekts ist nicht mehr da. Wurde er verschoben, öffne das Projekt am neuen Ort.";
pub const VERSION_GONE: &str = "Diese Version ist nicht mehr da.";
pub const EDITED_MEANWHILE: &str = "Das Projekt wurde gerade noch geändert. Es bleibt, wie es ist. Versuch es noch einmal.";
pub const VERSION_DAMAGED: &str = "Diese Version ist beschädigt. Dein aktuelles Video bleibt unverändert.";

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Kept {
    id: String,
    number: u32,
    created_at: u64,
    end: u64,
    content: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Kepts {
    list: Vec<Kept>,
    current: Option<String>,
}

struct Saved {
    content: String,
    empty: bool,
    dirty: bool,
    image: Option<Vec<u8>>,
}

fn file_of(folder: &Path, id: &str) -> PathBuf {
    folder.join(FOLDER).join(format!("{id}{EXTENSION}"))
}

fn image_of(folder: &Path, id: &str) -> PathBuf {
    folder.join(FOLDER).join(id).with_extension(IMAGE_END)
}

fn read(folder: &Path) -> Result<Kepts, String> {
    let file = folder.join(FILE);
    Ok(match read_json(&file)? {
        Found::Ready(kept) => kept,
        Found::Missing => Kepts::default(),
        Found::Damaged => {
            let rebuilt = Kepts { list: found_in(folder), current: None };
            let _ = std::fs::copy(&file, file.with_extension("damaged"));
            if let Err(error) = write_json(&file, &rebuilt) {
                eprintln!("Die Liste der Versionen ließ sich nicht erneuern: {error}");
            }
            rebuilt
        }
    })
}

fn found_in(folder: &Path) -> Vec<Kept> {
    let entries = std::fs::read_dir(folder.join(FOLDER)).into_iter().flatten().flatten();
    let mut found: Vec<Kept> = entries
        .filter_map(|entry| {
            let id = entry.file_name().to_string_lossy().strip_suffix(EXTENSION)?.to_string();
            let modified = entry.metadata().ok()?.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?;
            Some(Kept { id, created_at: modified.as_millis() as u64, end: 1, ..Kept::default() })
        })
        .collect();
    found.sort_by_key(|kept| kept.created_at);
    for (index, kept) in found.iter_mut().enumerate() {
        kept.number = index as u32 + 1;
    }
    found
}

fn shown(folder: &Path, kept: &Kept) -> Version {
    let image = std::fs::read(image_of(folder, &kept.id)).ok().map(|bytes| format!("{IMAGE_START}{}", base64::encode(&bytes)));
    Version { id: kept.id.clone(), number: kept.number, created_at: kept.created_at, end: kept.end, image }
}

pub fn list(folder: &Path) -> Result<Vec<Version>, String> {
    Ok(read(folder)?.list.iter().map(|kept| shown(folder, kept)).collect())
}

fn content_of(project: &Project) -> Result<String, String> {
    let mut project = project.clone();
    project.render_queue.clear();
    for item in project.items.values_mut() {
        if let ItemKind::Footage(footage) = &mut item.kind {
            footage.path = footage.path.replace('\\', "/");
        }
    }
    let text = project.to_file_json_with_view(&SavedView::default(), true).map_err(|error| error.to_string())?;
    Ok(Sha256::digest(text.as_bytes()).iter().map(|byte| format!("{byte:02x}")).collect())
}

pub fn picture(session: &Session) -> Option<Vec<u8>> {
    let first = || session.project.items.values().find(|item| matches!(item.kind, ItemKind::Comp(_))).map(|item| item.id);
    let id = session.active_comp_id().or_else(first)?;
    let duration = session.project.comp(id)?.duration.seconds();
    let (width, height, rgba) = session.thumbnail_job(id, Tick::from_seconds_f64(duration * IMAGE_AT), IMAGE_SIDE)?()?;
    let rgb: Vec<u8> = rgba.as_chunks::<4>().0.iter().flat_map(|[red, green, blue, _]| [*red, *green, *blue]).collect();
    let mut bytes = Vec::new();
    JpegEncoder::new_with_quality(&mut bytes, IMAGE_QUALITY).encode(&rgb, width, height, ExtendedColorType::Rgb8).ok()?;
    Some(bytes)
}

fn opened<'a>(backend: &'a mut Backend, path: &str) -> Result<&'a mut Session, String> {
    let session = backend.session().ok_or(NO_SESSION)?;
    if session.path.as_deref().is_some_and(|open| same_file(open, path)) { Ok(session) } else { Err(NOT_OPEN.into()) }
}

fn is_empty(project: &Project) -> bool {
    !project.items.values().any(|item| matches!(item.kind, ItemKind::Comp(_)))
}

fn save_open(backend: &mut Backend, path: &str) -> Result<Saved, String> {
    let session = opened(backend, path)?;
    if !Path::new(path).parent().is_some_and(Path::is_dir) {
        return Err(FOLDER_GONE.into());
    }
    let (dirty, empty) = (session.is_dirty(), is_empty(&session.project));
    let content = content_of(&session.project)?;
    if dirty || !Path::new(path).is_file() {
        backend.exec("file.save", json!({})).map_err(|error| format!("Das Projekt ließ sich nicht speichern. {error}"))?;
    }
    let image = backend.session().and_then(|session| picture(session));
    Ok(Saved { content, empty, dirty, image })
}

fn in_engine<T: Send + 'static>(engine: &Engine, work: impl FnOnce(&mut Backend) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    if engine.guest().is_some() {
        return Err(crate::collab::GUEST_ONLY_LOOKS.into());
    }
    engine.with(work)?.recv().map_err(|_| DISCONNECTED.to_string())?
}

fn project_of(meta: &ThreadMeta) -> Result<String, String> {
    meta.project.clone().ok_or_else(|| NO_PROJECT.to_string())
}

fn keep(folder: &Path, project: &str, saved: &Saved, end: u64, first: u32) -> Result<Kept, String> {
    let bytes = std::fs::read(project).map_err(|error| files::explain("Das Projekt ist nicht lesbar", &error))?;
    keep_bytes(folder, &bytes, saved, end, first)
}

fn keep_bytes(folder: &Path, bytes: &[u8], saved: &Saved, end: u64, first: u32) -> Result<Kept, String> {
    let mut kept = read(folder)?;
    let id = files::new_id()?;
    let entry = Kept { id: id.clone(), number: kept.list.last().map_or(first, |kept| kept.number + 1), created_at: files::now(), end, content: saved.content.clone() };
    write(&file_of(folder, &id), bytes)?;
    if let Some(image) = &saved.image {
        let _ = write(&image_of(folder, &id), image);
    }
    kept.list.push(entry.clone());
    kept.current = Some(saved.content.clone());
    write_json(&folder.join(FILE), &kept).inspect_err(|_| {
        let _ = std::fs::remove_file(file_of(folder, &id));
        let _ = std::fs::remove_file(image_of(folder, &id));
    })?;
    Ok(entry)
}

fn saved_as<'a>(folder: &Path, known: &'a Kepts, project: &str) -> Option<&'a Kept> {
    let size = |path: &Path| std::fs::metadata(path).map(|file| file.len()).ok();
    let (project, file) = (Path::new(project), |kept: &Kept| file_of(folder, &kept.id));
    let length = size(project)?;
    let alike: Vec<&Kept> = known.list.iter().rev().filter(|kept| size(&file(kept)) == Some(length)).collect();
    let now = std::fs::read(project).ok().filter(|_| !alike.is_empty())?;
    alike.into_iter().find(|kept| std::fs::read(file(kept)).is_ok_and(|bytes| bytes == now))
}

pub struct Seen {
    project: Weak<Project>,
    content: String,
}

fn seen_content(seen: &Mutex<Option<Seen>>, project: &Arc<Project>) -> Result<String, String> {
    let mut seen = seen.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(known) = seen.as_ref().filter(|known| known.project.ptr_eq(&Arc::downgrade(project))) {
        return Ok(known.content.clone());
    }
    let content = content_of(project)?;
    *seen = Some(Seen { project: Arc::downgrade(project), content: content.clone() });
    Ok(content)
}

pub fn current(engine: &Engine, root: &Path, thread: &str, seen: &Mutex<Option<Seen>>) -> Result<Option<String>, String> {
    let folder = threads::folder(root, thread)?;
    let project = project_of(&threads::meta(root, thread)?)?;
    let path = project.clone();
    let (open, dirty) = in_engine(engine, move |backend| {
        let session = opened(backend, &path)?;
        Ok((session.project.clone(), session.is_dirty()))
    })?;
    let known = read(&folder)?;
    if known.list.is_empty() {
        return Ok(None);
    }
    let content = seen_content(seen, &open)?;
    let same = known.list.iter().rev().find(|kept| kept.content == content);
    let same = same.or_else(|| if dirty { None } else { saved_as(&folder, &known, &project) });
    Ok(same.map(|kept| kept.id.clone()))
}

pub fn prepare(engine: &Engine, root: &Path, thread: &str, asked: u64) -> Result<(), String> {
    let Some(project) = threads::find(root, thread)?.filter(|meta| meta.parent.is_none()).and_then(|meta| meta.project) else { return Ok(()) };
    let folder = threads::folder(root, thread)?;
    let known = read(&folder)?;
    let path = project.clone();
    let (content, empty) = in_engine(engine, move |backend| {
        let project = &opened(backend, &path)?.project;
        Ok((content_of(project)?, is_empty(project)))
    })?;
    if empty && known.list.is_empty() {
        return write_json(&folder.join(FILE), &Kepts { list: Vec::new(), current: Some(content) });
    }
    if empty || (!known.list.is_empty() && known.current.as_ref() == Some(&content)) {
        return Ok(());
    }
    let path = project.clone();
    let saved = in_engine(engine, move |backend| save_open(backend, &path))?;
    if !saved.dirty && saved_as(&folder, &known, &project).is_some() {
        return Ok(());
    }
    let (end, first) = if known.list.is_empty() { (asked, ORIGINAL) } else { (asked.saturating_sub(1), FIRST) };
    keep(&folder, &project, &saved, end, first).map(drop)
}

pub fn create(engine: &Engine, root: &Path, thread: &str, end: u64) -> Result<Option<Version>, String> {
    let (folder, meta) = (threads::folder(root, thread)?, threads::meta(root, thread)?);
    if meta.parent.is_some() {
        return Ok(None);
    }
    let project = project_of(&meta)?;
    let path = project.clone();
    let saved = in_engine(engine, move |backend| save_open(backend, &path))?;
    let known = read(&folder)?;
    let unchanged = match &known.current {
        Some(current) => *current == saved.content,
        None => known.list.is_empty() && !saved.dirty,
    };
    if unchanged || saved.empty || (!saved.dirty && saved_as(&folder, &known, &project).is_some()) {
        return Ok(None);
    }
    keep(&folder, &project, &saved, end, FIRST).map(|kept| Some(shown(&folder, &kept)))
}

fn save_behind(engine: &Engine, root: &Path, thread: &str, end: u64) -> Result<Option<Version>, String> {
    let meta = threads::meta(root, thread)?;
    if meta.parent.is_none() {
        return create(engine, root, thread, end);
    }
    let project = project_of(&meta)?;
    in_engine(engine, move |backend| save_open(backend, &project)).map(|_| None)
}

fn rescue(engine: &Engine, root: &Path, thread: &str, end: u64) -> Result<Option<Version>, String> {
    let (folder, project) = (threads::folder(root, thread)?, project_of(&threads::meta(root, thread)?)?);
    let unsaved = in_engine(engine, move |backend| {
        let session = opened(backend, &project)?;
        if !session.is_dirty() {
            return Ok(None);
        }
        let text = session.project_text(&project).map_err(|error| error.to_string())?;
        Ok(Some((text, Saved { content: content_of(&session.project)?, empty: false, dirty: true, image: picture(session) })))
    })?;
    let Some((text, saved)) = unsaved else { return Ok(None) };
    keep_bytes(&folder, text.as_bytes(), &saved, end, FIRST).map(|kept| Some(shown(&folder, &kept)))
}

pub fn settle(engine: &Engine, root: &Path, thread: &str, end: u64, hurries: impl Fn() -> bool) -> Result<(Option<Version>, Option<String>), String> {
    let mut pauses = SAVE_PAUSES.into_iter();
    let error = loop {
        match save_behind(engine, root, thread, end) {
            Ok(version) => return Ok((version, None)),
            Err(error) => match pauses.next().filter(|_| !hurries()) {
                Some(pause) => std::thread::sleep(pause),
                None => break error,
            },
        }
    };
    let Some(version) = rescue(engine, root, thread, end).ok().flatten() else { return Err(error) };
    let place = format!("{error}\nDer neue Stand ist sicher: Er liegt als Version {} in diesem Chat. Hol sie zurück, sobald die Datei wieder frei ist.", version.number);
    Ok((Some(version), Some(place)))
}

pub fn restore(engine: &Engine, root: &Path, thread: &str, version: &str) -> Result<Version, String> {
    let folder = threads::folder(root, thread)?;
    let project = project_of(&threads::meta(root, thread)?)?;
    let known = read(&folder)?;
    let wanted = known.list.iter().find(|kept| kept.id == version).cloned().ok_or(VERSION_GONE)?;
    let bytes = std::fs::read(file_of(&folder, &wanted.id)).map_err(|_| VERSION_GONE)?;
    let text = std::str::from_utf8(&bytes).map_err(|_| VERSION_DAMAGED)?;
    Project::from_json(text).map_err(|_| VERSION_DAMAGED)?;
    let path = project.clone();
    let saved = in_engine(engine, move |backend| save_open(backend, &path))?;
    let same = known.list.iter().rev().find(|kept| kept.content == saved.content).cloned();
    let safety = match same {
        Some(kept) => kept,
        None => keep(&folder, &project, &saved, threads::load(root, thread)?.transcript.messages.len() as u64, FIRST)?,
    };
    let previous = std::fs::read(&project).map_err(|error| files::explain("Das Projekt ist nicht lesbar", &error))?;
    let content = in_engine(engine, move |backend| replace_open(backend, &project, &bytes, &previous, &saved.content))?;
    let kept = Kepts { current: Some(content), ..read(&folder)? };
    write_json(&folder.join(FILE), &kept)?;
    Ok(shown(&folder, &safety))
}

fn replace_open(backend: &mut Backend, path: &str, bytes: &[u8], previous: &[u8], known: &str) -> Result<String, String> {
    if content_of(&opened(backend, path)?.project)? != known {
        return Err(EDITED_MEANWHILE.into());
    }
    let shown = backend.session().and_then(|session| session.active_comp_id().map(|comp| main_of(&session.project, comp, &[])));
    let file = Path::new(path);
    atomic_write(file, bytes).map_err(|error| files::explain("Die Version ließ sich nicht zurückholen", &error))?;
    if let Err(error) = backend.exec("file.open", json!({"path": path})) {
        let _ = atomic_write(file, previous);
        let _ = backend.exec("file.open", json!({"path": path}));
        return Err(format!("Die Version ließ sich nicht öffnen. {error}"));
    }
    let session = backend.session().ok_or(NO_SESSION)?;
    main_video::show(session, shown.as_slice(), None, false);
    content_of(&session.project)
}

pub fn fork(root: &Path, thread: &str, version: &str, title: &str) -> Result<Thread, String> {
    let source = threads::load(root, thread)?;
    let folder = threads::folder(root, thread)?;
    let project = project_of(&source.meta)?;
    let beside = Path::new(&project).parent().filter(|folder| folder.is_dir()).ok_or(FOLDER_GONE)?;
    let kept = read(&folder)?.list.into_iter().find(|kept| kept.id == version).ok_or(VERSION_GONE)?;
    let bytes = std::fs::read(file_of(&folder, &kept.id)).map_err(|_| VERSION_GONE)?;
    let told = kept.end - u64::from(kept.number == ORIGINAL && kept.end > 0);
    let copy = first_free(beside, &names::file_name(title), EXTENSION, claim_file).map_err(|error| files::explain("Die Variante ließ sich nicht anlegen", &error))?;
    let written = atomic_write(&copy, &bytes).map_err(|error| files::explain("Die Variante ließ sich nicht anlegen", &error));
    let made = written.and_then(|()| {
        let (id, now) = (files::new_id()?, files::now());
        let meta = ThreadMeta { id: id.clone(), project: Some(copy.to_string_lossy().into_owned()), title: title.trim().into(), created_at: now, updated_at: now, ..ThreadMeta::default() };
        let messages = source.transcript.messages.into_iter().take(told as usize).collect();
        let transcript = Talk { messages, pending_results: Vec::new(), local: source.transcript.local };
        let answers = source.answers.into_iter().filter(|answer| answer["end"].as_u64().is_some_and(|end| end <= told)).collect();
        threads::save(root, Thread { meta, transcript, answers, ..Thread::default() })?;
        threads::load(root, &id)
    });
    made.inspect_err(|_| {
        let _ = std::fs::remove_file(&copy);
    })
}

#[cfg(test)]
#[path = "versions_tests.rs"]
mod tests;
