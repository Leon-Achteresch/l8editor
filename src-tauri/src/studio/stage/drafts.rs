use super::scene::{Scene, same_scene};
use super::store::Used;
use crate::studio::files::{read_json, write_json};
use crate::studio::threads;
use serde::{Deserialize, Serialize};
use std::path::Path;

const FILE: &str = "scenes.json";
const MOST_DRAFTS: usize = 60;

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Draft {
    scene: Scene,
    base: Option<String>,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Drafts {
    list: Vec<Draft>,
}

fn read(root: &Path, thread: &str) -> Result<Drafts, String> {
    Ok(read_json(&threads::folder(root, thread)?.join(FILE))?.ready().unwrap_or_default())
}

pub fn latest(root: &Path, thread: &str, name: &str, used: Option<&Used>) -> Result<Option<Scene>, String> {
    let draft = read(root, thread)?.list.into_iter().find(|draft| same_scene(&draft.scene.name, name));
    let base = used.and_then(Used::base);
    Ok(match draft {
        Some(draft) if base.is_none() || draft.base == base => Some(draft.scene),
        draft => used.and_then(Used::stored).map(|stored| stored.scene).or(draft.map(|draft| draft.scene)),
    })
}

pub fn keep(root: &Path, thread: &str, scene: &Scene, base: Option<String>) -> Result<(), String> {
    let mut drafts = read(root, thread)?;
    drafts.list.retain(|draft| !same_scene(&draft.scene.name, &scene.name));
    drafts.list.push(Draft { scene: scene.clone(), base });
    let old = drafts.list.len().saturating_sub(MOST_DRAFTS);
    drafts.list.drain(..old);
    write_json(&threads::folder(root, thread)?.join(FILE), &drafts)
}

pub fn names(root: &Path, thread: &str) -> Vec<String> {
    read(root, thread).map(|drafts| drafts.list.into_iter().map(|draft| draft.scene.name).collect()).unwrap_or_default()
}
