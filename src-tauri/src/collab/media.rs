use super::projection::{Places, each_path};
use crate::handover::{Failure, Note, Package, Plan, Progress, Source, pack};
use l8engine_engine::doc_path::StoredPaths;
use l8engine_engine::project::Project;
use l8engine_engine::sysinfo;
use std::collections::{BTreeSet, HashMap, HashSet};
use std::fs::{File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const DISK_RESERVE: u64 = 256 << 20;
const PART: &str = "teil";
const MAX_FONTS: usize = 60;
const NO_SPACE: &str = "Für die Medien ist nicht genug Platz frei.";

pub type Tokens = HashMap<String, String>;

pub struct Parcel {
    pub number: u32,
    pub bytes: u64,
    path: PathBuf,
    _folder: Arc<tempfile::TempDir>,
}

impl Parcel {
    pub fn open(&self, from: u64) -> std::io::Result<File> {
        let mut file = File::open(&self.path)?;
        file.seek(SeekFrom::Start(from.min(self.bytes)))?;
        Ok(file)
    }
}

pub fn read_piece(file: &mut File, buffer: &mut [u8]) -> std::io::Result<usize> {
    let mut filled = 0;
    while filled < buffer.len() {
        match file.read(&mut buffer[filled..])? {
            0 => break,
            count => filled += count,
        }
    }
    Ok(filled)
}

pub struct Packer {
    folder: Arc<tempfile::TempDir>,
    packed: HashMap<PathBuf, String>,
    tried: BTreeSet<String>,
    fonts: BTreeSet<String>,
    count: u32,
}

pub struct Packed {
    pub parcel: Option<Arc<Parcel>>,
    pub tokens: Tokens,
    pub problem: Option<String>,
}

impl Packer {
    pub fn new() -> Result<Self, String> {
        let folder = tempfile::Builder::new().prefix("l8editor-sitzung-").tempdir().map_err(|error| error.to_string())?;
        Ok(Self { folder: Arc::new(folder), packed: HashMap::new(), tried: BTreeSet::new(), fonts: BTreeSet::new(), count: 0 })
    }

    pub fn wants(&mut self, project: &Project) -> bool {
        let files = files_named(project);
        let fonts = l8engine_engine::font_names(project);
        let new: Vec<String> = fonts.into_iter().filter(|font| !self.fonts.contains(font)).take(MAX_FONTS.saturating_sub(self.fonts.len())).collect();
        let new_font = !new.is_empty();
        self.fonts.extend(new);
        new_font || files.iter().any(|name| !self.tried.contains(name))
    }

    pub fn retry(&mut self) {
        self.tried.clear();
        self.fonts.clear();
    }

    pub fn pack(&mut self, source: &Source, project: &Project, stored: &StoredPaths, stop: &AtomicBool) -> Packed {
        self.tried = files_named(project);
        let outcome = self.write(source, stop);
        let (parcel, problem) = match outcome {
            Ok(parcel) => (parcel, None),
            Err(problem) => (None, Some(problem)),
        };
        let mut tokens = Tokens::new();
        each_path(project, &mut |path| {
            if let Some(token) = stored.follow(path).ok().and_then(|file| self.packed.get(&file)) {
                tokens.insert(path.to_owned(), token.clone());
            }
        });
        Packed { parcel, tokens, problem }
    }

    fn write(&mut self, source: &Source, stop: &AtomicBool) -> Result<Option<Arc<Parcel>>, String> {
        let mut plan = Plan::new(source, false)?.without_project()?;
        plan.files.retain(|file| !self.packed.contains_key(&file.source));
        if plan.files.is_empty() {
            return Ok(None);
        }
        let number = self.count + 1;
        let path = self.folder.path().join(format!("{number}.{}", crate::handover::PACKAGE_EXTENSION));
        let bytes = pack(&plan, Note::default(), &path, &mut Progress::new(stop, &|_, _| {})).map_err(|failure| match failure {
            Failure::Cancelled => String::new(),
            Failure::Message(message) => message,
        })?;
        self.count = number;
        self.packed.extend(plan.files.into_iter().map(|file| (file.source, token(number, &file.entry))));
        Ok(Some(Arc::new(Parcel { number, bytes, path, _folder: self.folder.clone() })))
    }
}

fn token(number: u32, entry: &str) -> String {
    format!("p{number}/{entry}")
}

fn files_named(project: &Project) -> BTreeSet<String> {
    let mut names = BTreeSet::new();
    each_path(project, &mut |path| {
        names.insert(path.to_owned());
    });
    names
}

#[derive(Default)]
pub struct Shelf {
    folder: Option<PathBuf>,
    open: Option<Arriving>,
    arrived: HashSet<u32>,
    pub places: Tokens,
}

struct Arriving {
    number: u32,
    bytes: u64,
    received: u64,
    path: PathBuf,
    file: File,
}

pub struct Complete {
    number: u32,
    path: PathBuf,
    folder: PathBuf,
}

impl Places for Shelf {
    fn place(&self, token: &str) -> Option<String> {
        self.places.get(token).cloned()
    }
}

impl Shelf {
    pub fn new(folder: PathBuf) -> Self {
        Self { folder: Some(folder), ..Default::default() }
    }

    pub fn have(&self) -> Vec<(u32, u64)> {
        let partial = self.open.iter().map(|arriving| (arriving.number, arriving.received));
        self.arrived.iter().map(|number| (*number, u64::MAX)).chain(partial).collect()
    }

    pub fn progress(&self) -> Option<(u64, u64)> {
        self.open.as_ref().map(|arriving| (arriving.received, arriving.bytes))
    }

    pub fn begin(&mut self, number: u32, bytes: u64) -> Result<(), String> {
        if self.arrived.contains(&number) || self.open.as_ref().is_some_and(|arriving| arriving.number == number && arriving.bytes == bytes) {
            return Ok(());
        }
        let folder = self.folder.clone().ok_or("Es gibt keinen Ordner für die Medien.")?;
        std::fs::create_dir_all(&folder).map_err(|error| format!("Der Ordner für die Medien konnte nicht angelegt werden: {error}"))?;
        if sysinfo::disk_space(&folder).is_some_and(|(_, free)| free / 2 < bytes.saturating_add(DISK_RESERVE)) {
            return Err(NO_SPACE.into());
        }
        let path = folder.join(format!("{number}.{PART}"));
        let file = OpenOptions::new().write(true).create(true).truncate(true).open(&path).map_err(|error| error.to_string())?;
        self.open = Some(Arriving { number, bytes, received: 0, path, file });
        Ok(())
    }

    pub fn give_up(&mut self) {
        let Some(Arriving { number, path, file, .. }) = self.open.take() else {
            return;
        };
        self.arrived.insert(number);
        drop(file);
        let _ = std::fs::remove_file(path);
    }

    pub fn receive(&mut self, bytes: &[u8]) -> Result<Option<Complete>, String> {
        let Some(arriving) = &mut self.open else {
            return Ok(None);
        };
        let received = arriving.received + bytes.len() as u64;
        let written = if received > arriving.bytes {
            Err("Es kam mehr an als angekündigt.".to_string())
        } else {
            arriving.file.write_all(bytes).map_err(|error| format!("Die Medien konnten nicht gespeichert werden: {error}"))
        };
        if let Err(problem) = written {
            self.give_up();
            return Err(problem);
        }
        arriving.received = received;
        if arriving.received < arriving.bytes {
            return Ok(None);
        }
        let Some(Arriving { number, path, .. }) = self.open.take() else {
            return Ok(None);
        };
        self.arrived.insert(number);
        let folder = path.parent().map(Path::to_path_buf).unwrap_or_default();
        Ok(Some(Complete { number, path, folder }))
    }
}

impl Complete {
    pub fn unpack(self, stop: &AtomicBool) -> Result<Tokens, String> {
        let opened = Package::open(&self.path)?;
        let entries: Vec<String> = opened.manifest.files.iter().map(|file| file.path.clone()).collect();
        let document = opened.accept(&self.folder, &mut Progress::new(stop, &|_, _| {})).map_err(|failure| match failure {
            Failure::Cancelled => String::new(),
            Failure::Message(message) => message,
        })?;
        let _ = std::fs::remove_file(&self.path);
        let root = document.parent().map(Path::to_path_buf).unwrap_or_default();
        l8engine_engine::load_project_fonts(&document.to_string_lossy());
        let _ = std::fs::remove_file(&document);
        let local = |entry: &str| entry.split('/').fold(root.clone(), |path, segment| path.join(segment)).to_string_lossy().into_owned();
        Ok(entries.iter().map(|entry| (token(self.number, entry), local(entry))).collect())
    }
}
