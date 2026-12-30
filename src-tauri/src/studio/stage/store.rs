use super::camera::UsedCamera;
use super::scene::{Scene, same_scene};
use super::types::StageObject;
use crate::studio::files::{explain, read_json};
use crate::studio::names::file_name;
use l8engine_engine::project::{Footage, ItemId, ItemKind, Project};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

pub const FOLDER: &str = "Szenen";
const NOTES: &str = "json";
const SOUND: &str = "wav";
const FILMS: [&str; 2] = ["mp4", "mov"];
const UNFINISHED: &str = "part";
const NOT_WRITTEN: &str = "Die Szene ließ sich nicht speichern";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Moment {
    pub time: f64,
    pub objects: Vec<StageObject>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Stored {
    pub scene: Scene,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub seconds: f64,
    pub layout: Vec<Moment>,
    #[serde(default)]
    pub hints: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub camera: Option<UsedCamera>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct SceneLayout {
    pub width: u32,
    pub height: u32,
    pub time: f64,
    pub objects: Vec<StageObject>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Used {
    pub films: Vec<ItemId>,
    pub sounds: Vec<ItemId>,
    pub paths: Vec<PathBuf>,
}

impl Used {
    pub fn base(&self) -> Option<String> {
        let mut hashes: Vec<String> = self.paths.iter().filter_map(|path| Some(path.file_stem()?.to_string_lossy().into_owned())).collect();
        hashes.sort();
        hashes.dedup();
        (!hashes.is_empty()).then(|| hashes.join("+"))
    }

    pub fn stored(&self) -> Option<Stored> {
        self.paths.iter().find_map(|path| read(path))
    }
}

fn footage(kind: &ItemKind) -> Option<&Footage> {
    if let ItemKind::Footage(footage) = kind { Some(footage) } else { None }
}

fn ending(path: &Path) -> String {
    path.extension().map(|end| end.to_string_lossy().to_lowercase()).unwrap_or_default()
}

fn scene_folder(path: &Path) -> Option<String> {
    let folder = path.parent()?;
    let above = folder.parent()?.file_name()?.to_string_lossy();
    let known = FILMS.contains(&ending(path).as_str()) || ending(path) == SOUND;
    (known && above.eq_ignore_ascii_case(FOLDER)).then(|| folder.file_name().map(|name| name.to_string_lossy().into_owned()))?
}

pub fn used(project: &Project, name: &str) -> Option<Used> {
    let mut used = Used::default();
    let mut sounds = Vec::new();
    for item in project.items.values() {
        let Some(path) = footage(&item.kind).map(|footage| PathBuf::from(&footage.path)) else { continue };
        if !scene_folder(&path).is_some_and(|folder| same_scene(&folder, name)) {
            continue;
        }
        if ending(&path) == SOUND {
            used.sounds.push(item.id);
            sounds.push(path);
        } else {
            used.films.push(item.id);
            used.paths.push(path);
        }
    }
    used.paths.extend(sounds);
    (!used.paths.is_empty()).then_some(used)
}

pub fn names(project: &Project) -> Vec<String> {
    let mut names: Vec<String> = project.items.values().filter_map(|item| scene_folder(Path::new(&footage(&item.kind)?.path))).collect();
    names.sort();
    names.dedup();
    names
}

pub fn read(film: &Path) -> Option<Stored> {
    read_json(&film.with_extension(NOTES)).ok()?.ready()
}

pub fn layout_at(project: &Project, item: ItemId, time: f64) -> Option<SceneLayout> {
    let path = PathBuf::from(&footage(&project.item(item)?.kind)?.path);
    scene_folder(&path)?;
    let stored = read(&path)?;
    let near = stored.layout.into_iter().min_by(|a, b| (a.time - time).abs().total_cmp(&(b.time - time).abs()))?;
    Some(SceneLayout { width: stored.width, height: stored.height, time: near.time, objects: near.objects })
}

fn files_in(folder: &Path) -> impl Iterator<Item = std::fs::DirEntry> + use<> {
    std::fs::read_dir(folder).into_iter().flatten().flatten()
}

pub fn bytes_in(project_folder: &Path) -> u64 {
    let sizes = files_in(&project_folder.join(FOLDER)).flat_map(|scene| files_in(&scene.path())).filter_map(|file| Some(file.metadata().ok()?.len()));
    sizes.sum()
}

pub struct Place {
    folder: PathBuf,
    hash: String,
}

impl Place {
    pub fn new(project_folder: &Path, scene: &str, hash: String) -> Self {
        Self { folder: project_folder.join(FOLDER).join(file_name(scene)), hash }
    }

    pub fn film(&self, transparent: bool) -> PathBuf {
        self.with(if transparent { FILMS[1] } else { FILMS[0] })
    }

    pub fn sound(&self) -> PathBuf {
        self.with(SOUND)
    }

    pub fn notes(&self) -> PathBuf {
        self.with(NOTES)
    }

    fn with(&self, ending: &str) -> PathBuf {
        self.folder.join(format!("{}.{ending}", self.hash))
    }

    pub fn open(&self) -> Result<Draft, String> {
        let draft = Draft { folder: self.folder.clone(), files: Vec::new() };
        std::fs::create_dir_all(&self.folder).map_err(|error| explain(NOT_WRITTEN, &error))?;
        let old = files_in(&self.folder).map(|entry| entry.path()).filter(|path| ending(path) == UNFINISHED);
        old.for_each(|path| {
            let _ = std::fs::remove_file(path);
        });
        Ok(draft)
    }
}

pub struct Draft {
    folder: PathBuf,
    files: Vec<PathBuf>,
}

impl Draft {
    pub fn part(&mut self, path: &Path) -> PathBuf {
        let mut name = path.as_os_str().to_owned();
        name.push(format!(".{UNFINISHED}"));
        let part = PathBuf::from(name);
        self.files.push(part.clone());
        part
    }

    pub fn write(&mut self, path: &Path, bytes: &[u8]) -> Result<(), String> {
        let part = self.part(path);
        std::fs::write(part, bytes).map_err(|error| explain(NOT_WRITTEN, &error))
    }

    pub fn publish(&mut self) -> Result<(), String> {
        for part in &mut self.files {
            let done = part.with_extension("");
            std::fs::rename(&*part, &done).map_err(|error| explain(NOT_WRITTEN, &error))?;
            *part = done;
        }
        Ok(())
    }

    pub fn keep(mut self) {
        self.files.clear();
    }
}

impl Drop for Draft {
    fn drop(&mut self) {
        for path in &self.files {
            let _ = std::fs::remove_file(path);
        }
        let _ = std::fs::remove_dir(&self.folder);
        if let Some(above) = self.folder.parent() {
            let _ = std::fs::remove_dir(above);
        }
    }
}
