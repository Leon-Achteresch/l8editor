use super::package::{File, MAIN, NOTES, Package};
use super::{folder, head};
use crate::studio::files::{explain, new_id, now, read_json, remove_folder, write, write_json};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const FOLDER: &str = "skills";
const OLD: &str = ".alt-";
const NOT_ADDED: &str = "Der Skill ließ sich nicht hinzufügen";
pub const GONE: &str = "Diesen Skill gibt es nicht mehr.";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Notes {
    pub url: String,
    pub commit: Option<String>,
    pub license: Option<String>,
    pub installed: u64,
    pub enabled: bool,
}

impl Default for Notes {
    fn default() -> Self {
        Self { url: String::new(), commit: None, license: None, installed: 0, enabled: true }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Skill {
    pub name: String,
    pub description: String,
    pub files: usize,
    #[serde(flatten)]
    pub notes: Notes,
}

pub fn root(studio: &Path) -> PathBuf {
    studio.join(FOLDER)
}

pub fn place(studio: &Path, name: &str) -> Result<PathBuf, String> {
    let is_own = super::package::folder_name(name).is_ok_and(|own| own == name);
    let place = root(studio).join(name);
    if is_own && place.is_dir() { Ok(place) } else { Err(GONE.into()) }
}

fn notes(place: &Path) -> Notes {
    read_json(&place.join(NOTES)).ok().and_then(|found| found.ready()).unwrap_or_default()
}

fn skill(place: &Path, name: &str) -> Option<Skill> {
    let head = head::read(&std::fs::read_to_string(place.join(MAIN)).ok()?)?;
    let files = folder::read(place).map_or(1, |walked| walked.files.len());
    Some(Skill { name: name.to_string(), description: head.description, files, notes: notes(place) })
}

pub fn all(studio: &Path) -> Vec<Skill> {
    let entries = std::fs::read_dir(root(studio)).into_iter().flatten().flatten();
    let mut skills: Vec<Skill> = entries.filter_map(|entry| {
        let name = entry.file_name().into_string().ok()?;
        skill(&place(studio, &name).ok()?, &name)
    }).collect();
    skills.sort_by(|a, b| a.name.cmp(&b.name));
    skills
}

pub fn files(studio: &Path, name: &str) -> Result<Vec<File>, String> {
    folder::read(&place(studio, name)?).map(|walked| walked.files)
}

pub fn of(studio: &Path, name: &str) -> Result<Skill, String> {
    skill(&place(studio, name)?, name).ok_or_else(|| GONE.to_string())
}

pub fn add(studio: &Path, package: &Package, notes: &Notes) -> Result<Skill, String> {
    let root = root(studio);
    let (fresh, old, target) = (root.join(format!(".neu-{}", new_id()?)), root.join(format!("{OLD}{}", package.name)), root.join(&package.name));
    let enabled = if target.is_dir() { self::notes(&target).enabled } else { true };
    let written = (|| {
        for file in &package.files {
            write(&fresh.join(&file.path), file.text.as_bytes())?;
        }
        write_json(&fresh.join(NOTES), &Notes { installed: now(), enabled, ..notes.clone() })?;
        let replaces = target.is_dir();
        if replaces {
            let _ = std::fs::remove_dir_all(&old);
            std::fs::rename(&target, &old).map_err(|error| explain(NOT_ADDED, &error))?;
        }
        std::fs::rename(&fresh, &target).map_err(|error| {
            if replaces {
                let _ = std::fs::rename(&old, &target);
            }
            explain(NOT_ADDED, &error)
        })
    })();
    let _ = std::fs::remove_dir_all(&fresh);
    written?;
    let _ = std::fs::remove_dir_all(&old);
    of(studio, &package.name)
}

pub fn remove(studio: &Path, name: &str) -> Result<(), String> {
    remove_folder(&place(studio, name)?)
}

pub fn enable(studio: &Path, name: &str, enabled: bool) -> Result<Skill, String> {
    let place = place(studio, name)?;
    write_json(&place.join(NOTES), &Notes { enabled, ..notes(&place) })?;
    of(studio, name)
}

pub fn clean_up(studio: &Path) {
    let root = root(studio);
    for entry in std::fs::read_dir(&root).into_iter().flatten().flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let lost = name.strip_prefix(OLD).map(|name| root.join(name)).filter(|target| !target.exists());
        if let Some(target) = lost {
            let _ = std::fs::rename(entry.path(), target);
        } else if name.starts_with('.') {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}
