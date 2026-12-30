use super::background::marker;
use super::files::{self, Found, read_json, valid_id, write_json};
use super::types::{Talk, Thread, ThreadMeta, ThreadPatch};
use super::versions;
use crate::ai::history::compact;
use crate::ai::provider::Message;
use crate::ai::transcript::without_image;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};

const FOLDER: &str = "threads";
const META_FILE: &str = "meta.json";
const CHAT_FILE: &str = "chat.json";
const GONE: &str = "Diesen Chat gibt es nicht mehr.";

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Chat {
    #[serde(flatten)]
    meta: ThreadMeta,
    transcript: Talk,
    queue: Vec<Value>,
    answers: Vec<Value>,
}

pub fn folder(root: &Path, id: &str) -> Result<PathBuf, String> {
    Ok(root.join(FOLDER).join(valid_id(id)?))
}

fn meta_in(folder: &Path, id: &str) -> Result<Option<ThreadMeta>, String> {
    let meta = match read_json(&folder.join(META_FILE))?.ready() {
        Some(meta) => Some(meta),
        None => read_json::<Chat>(&folder.join(CHAT_FILE))?.ready().map(|chat| chat.meta),
    };
    Ok(meta.map(|meta| ThreadMeta { id: id.to_string(), ..meta }))
}

pub fn find(root: &Path, id: &str) -> Result<Option<ThreadMeta>, String> {
    meta_in(&folder(root, id)?, id)
}

pub fn meta(root: &Path, id: &str) -> Result<ThreadMeta, String> {
    find(root, id)?.ok_or_else(|| GONE.to_string())
}

pub fn all(root: &Path) -> Vec<ThreadMeta> {
    let entries = std::fs::read_dir(root.join(FOLDER)).into_iter().flatten().flatten();
    entries
        .filter_map(|entry| {
            let id = entry.file_name().into_string().ok().filter(|id| valid_id(id).is_ok())?;
            let meta = meta_in(&entry.path(), &id).ok().flatten();
            if meta.is_none() {
                eprintln!("Studio-Chat {id} ist nicht lesbar und wird übersprungen.");
            }
            meta
        })
        .collect()
}

pub fn load(root: &Path, id: &str) -> Result<Thread, String> {
    let folder = folder(root, id)?;
    let meta = meta_in(&folder, id)?.ok_or(GONE)?;
    let file = folder.join(CHAT_FILE);
    let mut chat = match read_json::<Chat>(&file)? {
        Found::Ready(chat) => chat,
        Found::Missing => Chat::default(),
        Found::Damaged => {
            files::set_aside(&file);
            Chat::default()
        }
    };
    if marker::repair(&folder, &mut chat.transcript, &mut chat.queue) {
        write_json(&file, &chat)?;
        marker::forget(&folder);
    }
    Ok(Thread { meta, transcript: chat.transcript, queue: chat.queue, versions: versions::list(&folder)?, answers: chat.answers })
}

fn without_images(messages: Vec<Message>) -> Vec<Message> {
    messages.into_iter().map(|message| Message { role: message.role, content: message.content.into_iter().map(without_image).collect() }).collect()
}

pub fn save(root: &Path, thread: Thread) -> Result<(), String> {
    let folder = folder(root, &thread.meta.id)?;
    let parent = meta_in(&folder, &thread.meta.id)?.and_then(|known| known.parent).or(thread.meta.parent);
    let transcript = Talk {
        messages: compact(&without_images(thread.transcript.messages)),
        pending_results: thread.transcript.pending_results.into_iter().map(without_image).collect(),
        local: thread.transcript.local,
    };
    let chat = Chat { meta: ThreadMeta { parent, ..thread.meta }, transcript, queue: thread.queue, answers: thread.answers };
    write_json(&folder.join(CHAT_FILE), &chat)?;
    write_json(&folder.join(META_FILE), &chat.meta)
}

pub fn update(root: &Path, id: &str, patch: ThreadPatch) -> Result<ThreadMeta, String> {
    let known = meta(root, id)?;
    let changed = ThreadMeta {
        title: patch.title.unwrap_or(known.title),
        archived: patch.archived.unwrap_or(known.archived),
        unread: patch.unread.unwrap_or(known.unread),
        pinned: patch.pinned.unwrap_or(known.pinned),
        order: patch.order.unwrap_or(known.order),
        project: patch.project.unwrap_or(known.project),
        ..known
    };
    write_json(&folder(root, id)?.join(META_FILE), &changed)?;
    Ok(changed)
}

pub fn children(root: &Path, id: &str) -> Vec<String> {
    all(root).into_iter().filter(|thread| thread.parent.as_ref().is_some_and(|parent| parent.thread == id)).map(|thread| thread.id).collect()
}

pub fn delete(root: &Path, id: &str) -> Result<(), String> {
    let own = folder(root, id)?;
    for child in children(root, id) {
        files::remove_folder(&folder(root, &child)?)?;
    }
    files::remove_folder(&own)
}

#[cfg(test)]
#[path = "threads_tests.rs"]
mod tests;
