use super::camera::UsedCamera;
use super::guide;
use super::scene::{Scene, same_scene};
use super::store::Used;
use crate::studio::files::{read_json, write_json};
use crate::studio::threads;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::{Mutex, PoisonError};

const FILE: &str = "scenes.json";
const MOST_DRAFTS: usize = 60;
const MOST_NAME_CHARS: usize = 55;
static WRITING: Mutex<()> = Mutex::new(());

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Origin {
    thread: String,
    name: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Draft {
    scene: Scene,
    base: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    origin: Option<Origin>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    camera: Option<UsedCamera>,
}

pub struct Example {
    text: String,
    draft: Option<Draft>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Handed {
    pub given: String,
    pub name: String,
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

fn write(root: &Path, thread: &str, mut drafts: Drafts) -> Result<(), String> {
    let old = drafts.list.len().saturating_sub(MOST_DRAFTS);
    drafts.list.drain(..old);
    write_json(&threads::folder(root, thread)?.join(FILE), &drafts)
}

pub fn keep(root: &Path, thread: &str, scene: &Scene, base: Option<String>) -> Result<(), String> {
    let _writing = WRITING.lock().unwrap_or_else(PoisonError::into_inner);
    let mut drafts = read(root, thread)?;
    let known = drafts.list.iter().position(|draft| same_scene(&draft.scene.name, &scene.name)).map(|place| drafts.list.remove(place));
    let camera = known.as_ref().filter(|known| scene.camera.is_some() && (known.base == base || known.scene == *scene)).and_then(|known| known.camera.clone());
    let origin = known.filter(|known| known.scene.code == scene.code).and_then(|known| known.origin);
    drafts.list.push(Draft { scene: scene.clone(), base, origin, camera });
    write(root, thread, drafts)
}

pub fn camera(root: &Path, thread: &str, name: &str, used: Option<&Used>) -> Result<Option<UsedCamera>, String> {
    let draft = read(root, thread)?.list.into_iter().find(|draft| same_scene(&draft.scene.name, name));
    Ok(draft.and_then(|draft| draft.camera).or_else(|| used.and_then(Used::stored)?.camera))
}

pub fn keep_camera(root: &Path, thread: &str, name: &str, camera: &UsedCamera) -> Result<(), String> {
    let _writing = WRITING.lock().unwrap_or_else(PoisonError::into_inner);
    let mut drafts = read(root, thread)?;
    match drafts.list.iter_mut().find(|draft| same_scene(&draft.scene.name, name)) {
        Some(draft) if draft.camera.as_ref() != Some(camera) => draft.camera = Some(camera.clone()),
        _ => return Ok(()),
    }
    write(root, thread, drafts)
}

fn free_name(name: &str, drafts: &Drafts, taken: &[String]) -> String {
    let known = |wanted: &str| taken.iter().chain(drafts.list.iter().map(|draft| &draft.scene.name)).any(|name| same_scene(name, wanted));
    let short: String = name.chars().take(MOST_NAME_CHARS).collect();
    let numbered = (2..).map(|number| format!("{short} {number}"));
    std::iter::once(name.to_string()).chain(numbered).find(|name| !known(name)).unwrap_or_default()
}

pub fn hand_over(root: &Path, child: &str, parent: &str, taken: &[String]) -> Vec<Handed> {
    let _writing = WRITING.lock().unwrap_or_else(PoisonError::into_inner);
    let given = || -> Result<Vec<Handed>, String> {
        let own = read(root, child)?.list.into_iter().filter(|draft| draft.origin.is_none()).collect::<Vec<_>>();
        if own.is_empty() || threads::find(root, parent)?.is_none() {
            return Ok(Vec::new());
        }
        let mut drafts = read(root, parent)?;
        let mut handed = Vec::new();
        for Draft { scene, camera, .. } in own {
            let origin = Origin { thread: child.to_string(), name: scene.name.clone() };
            let known = drafts.list.iter_mut().find(|draft| draft.origin.as_ref() == Some(&origin));
            let name = match known {
                Some(known) => {
                    known.scene = Scene { name: known.scene.name.clone(), ..scene };
                    known.camera = camera;
                    known.scene.name.clone()
                }
                None => {
                    let name = free_name(&scene.name, &drafts, taken);
                    drafts.list.push(Draft { scene: Scene { name: name.clone(), ..scene }, base: None, origin: Some(origin.clone()), camera });
                    name
                }
            };
            handed.push(Handed { given: origin.name, name });
        }
        write(root, parent, drafts)?;
        Ok(handed)
    };
    given().unwrap_or_else(|error| {
        eprintln!("Die Entwürfe eines Subagenten ließen sich nicht übergeben: {error}");
        Vec::new()
    })
}

pub fn example(root: &Path, thread: &str, name: &str, used: &[String]) -> Result<Example, String> {
    let draft = read(root, thread)?.list.into_iter().find(|draft| same_scene(&draft.scene.name, name));
    let is_used = used.iter().any(|used| same_scene(used, name));
    match (draft, guide::names().contains(&name)) {
        (Some(draft), _) => {
            let (text, origin) = (model(&draft.scene.name), Some(Origin { thread: thread.to_string(), name: draft.scene.name.clone() }));
            Ok(Example { text, draft: Some(Draft { origin, ..draft }) })
        }
        (None, _) if is_used => Ok(Example { text: model(name), draft: None }),
        (None, true) => Ok(Example { text: format!("Vorbild ist das Beispiel „{name}“: Lies es mit code_scene, action guide und example {name}."), draft: None }),
        (None, false) => Err(format!("example: Die Szene „{name}“ gibt es nicht. Möglich sind eigene Szenen und die Beispiele {}.", guide::names().join(", "))),
    }
}

impl Example {
    pub fn lend(self, root: &Path, child: &str) -> Result<String, String> {
        if let Some(draft) = self.draft {
            write(root, child, Drafts { list: vec![draft] })?;
        }
        Ok(self.text)
    }
}

fn model(name: &str) -> String {
    format!("Vorbild für Look, Licht, Schrift und Bewegung ist die Szene „{name}“: Lies sie zuerst mit code_scene, action read. Gib deiner Szene einen eigenen Namen.")
}

pub fn names(root: &Path, thread: &str) -> Vec<String> {
    read(root, thread).map(|drafts| drafts.list.into_iter().map(|draft| draft.scene.name).collect()).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::studio::types::{Thread, ThreadMeta};

    fn scene(name: &str, code: &str) -> Scene {
        Scene { name: name.into(), code: code.into(), duration: 2.0, ..Scene::default() }
    }

    fn chats() -> tempfile::TempDir {
        let root = tempfile::tempdir().unwrap();
        for id in ["haupt", "kind", "zwei"] {
            threads::save(root.path(), Thread { meta: ThreadMeta { id: id.into(), ..ThreadMeta::default() }, ..Thread::default() }).unwrap();
        }
        root
    }

    fn names_of(handed: Vec<Handed>) -> Vec<String> {
        handed.into_iter().map(|handed| handed.name).collect()
    }

    fn code(root: &Path, name: &str) -> String {
        latest(root, "haupt", name, None).unwrap().unwrap().code
    }

    #[test]
    fn a_scene_handed_over_twice_stays_one_and_never_replaces_another() {
        let root = chats();
        let root = root.path();
        keep(root, "haupt", &scene("Titel", "eigen"), None).unwrap();
        keep(root, "kind", &scene("Titel", "a"), None).unwrap();
        assert_eq!(names_of(hand_over(root, "kind", "haupt", &["Titel 2".into()])), ["Titel 3"], "neither a draft nor a used scene is replaced");
        keep(root, "kind", &scene("Titel", "b"), None).unwrap();
        assert_eq!(names_of(hand_over(root, "kind", "haupt", &[])), ["Titel 3"]);
        assert_eq!((code(root, "Titel"), code(root, "Titel 3")), ("eigen".into(), "b".into()));
        keep(root, "haupt", &scene("Titel 3", "b"), Some("hash".into())).unwrap();
        keep(root, "kind", &scene("Titel", "c"), None).unwrap();
        assert_eq!(names_of(hand_over(root, "kind", "haupt", &["Titel 3".into()])), ["Titel 3"], "rendering a scene keeps the link");
        keep(root, "haupt", &scene("Titel 3", "umgebaut"), None).unwrap();
        assert_eq!(names_of(hand_over(root, "kind", "haupt", &[])), ["Titel 2"], "the work of the main chat stays");
        assert_eq!(code(root, "Titel 3"), "umgebaut");
    }

    #[test]
    fn a_lent_example_comes_back_only_when_it_was_changed() {
        let root = chats();
        let root = root.path();
        keep(root, "haupt", &scene("Vorbild", "a"), None).unwrap();
        let text = example(root, "haupt", "vorbild", &[]).unwrap().lend(root, "kind").unwrap();
        assert!(text.contains("„Vorbild“"), "{text}");
        assert!(hand_over(root, "kind", "haupt", &[]).is_empty());
        keep(root, "kind", &scene("Vorbild", "neu"), None).unwrap();
        assert_eq!(names_of(hand_over(root, "kind", "haupt", &[])), ["Vorbild 2"]);
        assert!(example(root, "haupt", "titel", &[]).unwrap().text.contains("example titel"));
        assert!(example(root, "haupt", "nichts", &[]).is_err());
    }
}
