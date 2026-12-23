use super::names::{MEDIA_FOLDER, file_name, is_entry, portable};
use super::references::{each_file_text, each_footage};
use l8engine_engine::doc_path::{self, StoredPaths};
use l8engine_engine::effects::{linked_file::is_followed, ocio_config::referenced_files};
use l8engine_engine::model;
use l8engine_engine::project::{Footage, FootageKind, Project};
use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::path::{Path, PathBuf};

const NEUTRAL_FOLDER: &str = "0";
const COLOR_CONFIG_EXTENSION: &str = "ocio";

pub struct PlannedFile {
    pub entry: String,
    pub source: PathBuf,
    pub size: u64,
}

struct Companion {
    place: Vec<String>,
    source: Option<PathBuf>,
}

pub struct Collector<'a> {
    stored: &'a StoredPaths,
    pub files: Vec<PlannedFile>,
    pub missing: BTreeSet<String>,
    placed: HashMap<PathBuf, String>,
    taken: HashSet<String>,
    folders: usize,
}

pub fn file_size(path: &Path) -> Option<u64> {
    std::fs::metadata(path).ok().filter(|metadata| metadata.is_file()).map(|metadata| metadata.len())
}

fn source_name(source: &Path) -> String {
    portable(&source.file_name().unwrap_or_default().to_string_lossy())
}

impl<'a> Collector<'a> {
    pub fn new(stored: &'a StoredPaths) -> Self {
        Self { stored, files: vec![], missing: BTreeSet::new(), placed: HashMap::new(), taken: HashSet::new(), folders: 0 }
    }

    pub fn collect(&mut self, project: &mut Project) {
        each_footage(project, &mut |name, footage| self.footage(name, footage));
        each_file_text(project, &mut |text| {
            let packed = is_followed(text).then(|| self.effect_file(Path::new(text.trim()))).flatten();
            *text = packed.unwrap_or_else(|| self.absent(text));
        });
    }

    pub fn next_folder(&mut self, root: &str) -> String {
        self.folders += 1;
        format!("{root}/{}", self.folders)
    }

    pub fn place(&mut self, source: &Path, entry: String) -> Option<String> {
        let size = file_size(source)?;
        if !is_entry(&entry) || !self.taken.insert(entry.to_lowercase()) {
            return None;
        }
        self.files.push(PlannedFile { entry: entry.clone(), source: source.to_path_buf(), size });
        self.placed.insert(source.to_path_buf(), entry.clone());
        Some(entry)
    }

    fn absent(&mut self, path: &str) -> String {
        let name = file_name(path).to_string();
        self.missing.insert(name.clone());
        name
    }

    fn footage(&mut self, name: &str, footage: &mut Footage) {
        if footage.path.is_empty() && footage.sequence.is_empty() {
            return;
        }
        let mut folder = self.next_folder(MEDIA_FOLDER);
        if footage.sequence.is_empty() {
            let source = self.stored.follow(&footage.path).ok();
            let entry = source.and_then(|source| match footage.kind {
                FootageKind::Model => self.with_companions(&source, &folder, &model_companions(&source)),
                _ => self.single(&source, &folder),
            });
            footage.missing = entry.is_none();
            footage.path = entry.unwrap_or_else(|| self.absent(&footage.path));
            return;
        }
        let mut found = 0;
        let mut frame = |collector: &mut Self, path: &str| {
            let entry = collector.stored.follow(path).ok().and_then(|source| {
                collector.single(&source, &folder).or_else(|| {
                    file_size(&source)?;
                    folder = collector.next_folder(MEDIA_FOLDER);
                    collector.single(&source, &folder)
                })
            });
            found += usize::from(entry.is_some());
            entry.unwrap_or_else(|| file_name(path).to_string())
        };
        footage.path = frame(self, &footage.path);
        for path in &mut footage.sequence {
            *path = frame(self, path);
        }
        footage.missing = found == 0;
        if found <= footage.sequence.len() {
            self.missing.insert(name.to_string());
        }
    }

    fn single(&mut self, source: &Path, folder: &str) -> Option<String> {
        if let Some(entry) = self.placed.get(source) {
            return Some(entry.clone());
        }
        self.place(source, format!("{folder}/{}", source_name(source)))
    }

    fn effect_file(&mut self, source: &Path) -> Option<String> {
        let folder = self.next_folder(MEDIA_FOLDER);
        if source.extension().is_some_and(|extension| extension.eq_ignore_ascii_case(COLOR_CONFIG_EXTENSION)) {
            return self.with_companions(source, &folder, &color_companions(source));
        }
        self.single(source, &folder)
    }

    fn with_companions(&mut self, source: &Path, folder: &str, companions: &[Companion]) -> Option<String> {
        if let Some(entry) = self.placed.get(source) {
            return Some(entry.clone());
        }
        let depth = companions.iter().filter(|companion| companion.source.is_some()).map(|companion| climbs(&companion.place)).max().unwrap_or_default();
        let base = vec![NEUTRAL_FOLDER.to_string(); depth];
        let main = self.place(source, format!("{folder}/{}", joined(&base, &[source_name(source)])))?;
        for companion in companions {
            let entry = format!("{folder}/{}", joined(&base, &companion.place));
            let packed = companion.source.as_ref().is_some_and(|source| self.taken.contains(&entry.to_lowercase()) || self.place(source, entry).is_some());
            let name = companion.place.last();
            let elsewhere = companion.source.is_none() && companions.iter().any(|other| other.source.is_some() && other.place.last() == name);
            if !packed && !elsewhere {
                self.missing.extend(name.filter(|name| !name.is_empty()).cloned());
            }
        }
        self.placed.retain(|path, _| path == source || !companions.iter().any(|companion| companion.source.as_ref() == Some(path)));
        Some(main)
    }
}

fn climbs(place: &[String]) -> usize {
    let mut depth = 0isize;
    let mut lowest = 0;
    for segment in place {
        depth += if segment == ".." { -1 } else { 1 };
        lowest = lowest.min(depth);
    }
    lowest.unsigned_abs()
}

fn joined(base: &[String], place: &[String]) -> String {
    let mut path = base.to_vec();
    for segment in place {
        if segment == ".." {
            path.pop();
        } else {
            path.push(segment.clone());
        }
    }
    path.join("/")
}

fn is_absolute(uri: &str) -> bool {
    uri.starts_with(['/', '\\']) || uri.contains(':')
}

fn relative_place(uri: &str) -> Vec<String> {
    if is_absolute(uri) {
        return vec![file_name(uri).to_string()];
    }
    uri.split(['/', '\\']).filter(|segment| !segment.is_empty() && *segment != ".").map(str::to_string).collect()
}

fn model_companions(source: &Path) -> Vec<Companion> {
    let (Some(path), Ok(bytes)) = (source.to_str(), std::fs::read(source)) else { return vec![] };
    let tried = RefCell::new(BTreeMap::new());
    let resolve = |uri: &str| {
        let file = doc_path::resolve(uri, Some(path)).ok().filter(|file| file_size(file).is_some());
        let bytes = file.as_ref().and_then(|file| std::fs::read(file).ok());
        tried.borrow_mut().insert(uri.to_string(), file.filter(|_| bytes.is_some()));
        bytes
    };
    let _ = model::load(path, &bytes, &resolve);
    let tried = tried.into_inner();
    let found = |uri: &String| tried.get(uri).is_some_and(Option::is_some);
    let covered = |uri: &String| {
        tried.keys().any(|other| {
            other != uri && uri.strip_suffix(other.as_str()).is_some_and(|rest| rest.ends_with(|c: char| c.is_whitespace() || c == '/' || c == '\\'))
        })
    };
    let wanted = tried.keys().filter(|uri| found(uri) || !covered(uri));
    wanted.map(|uri| Companion { place: relative_place(uri), source: tried[uri].clone() }).collect()
}

fn color_companions(source: &Path) -> Vec<Companion> {
    let (Some(folder), Ok(config)) = (source.parent(), std::fs::read_to_string(source)) else { return vec![] };
    let files = referenced_files(&config, folder).into_iter();
    files.map(|(name, file)| Companion { place: relative_place(&name), source: file.filter(|_| !is_absolute(&name)) }).collect()
}
