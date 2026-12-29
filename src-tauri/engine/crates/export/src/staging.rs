use std::fs::{File, OpenOptions, TryLockError};
use std::io::{Error, ErrorKind, Result};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use l8engine_project::render_queue::{KeptOutput, numbered_template, sequence_frame};
use rayon::prelude::*;

use crate::guarded_output;

const FOLDER_PREFIX: &str = ".l8engine-export-";
const LOCK_NAME: &str = "lock";
const OPEN_ATTEMPTS: usize = 64;
const ATTEMPTS: usize = 20;
const PAUSE: Duration = Duration::from_millis(100);
const MAX_NUMBER: u32 = 1_000;
const ABANDONED_WITHOUT_LOCK_AFTER: Duration = Duration::from_secs(60);
const FILES_AT_ONCE: usize = 64;

static OPENING: Mutex<()> = Mutex::new(());

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(crate) fn parent(path: &Path) -> PathBuf {
    path.parent().filter(|folder| !folder.as_os_str().is_empty()).unwrap_or(Path::new(".")).to_path_buf()
}

pub(crate) struct Target<'a> {
    pub path: &'a Path,
    pub shared: Option<PathBuf>,
    pub root: Option<&'a str>,
}

pub(crate) struct Naming<'a> {
    pub root: Option<&'a str>,
    pub lead: Option<&'a str>,
    pub planned: &'a [String],
}

struct Staged {
    source: PathBuf,
    destination: PathBuf,
    wanted: PathBuf,
    is_new: bool,
}

#[derive(Default)]
struct Files {
    folders: Vec<Folder>,
    staged: Vec<Staged>,
    published: Vec<PathBuf>,
    count: u64,
}

#[derive(Default)]
pub(crate) struct Staging(Mutex<Files>);

impl Staging {
    pub fn create(&self, target: &Target) -> Result<File> {
        let (destination, is_new) = match target.root {
            Some(root) => guarded_output::prepare(root, target.path).map(|()| (target.path.to_path_buf(), true))?,
            None => prepare(target.path)?,
        };
        let beside = match (target.root, &target.shared) {
            (Some(root), _) => PathBuf::from(root),
            (None, Some(shared)) if destination == target.path => shared.clone(),
            _ => parent(&destination),
        };
        let source = {
            let mut files = lock(&self.0);
            let folder = match files.folders.iter().find(|folder| folder.beside == beside) {
                Some(folder) => folder.path.clone(),
                None => {
                    let folder = Folder::open(&beside, target.root)?;
                    let path = folder.path.clone();
                    files.folders.push(folder);
                    path
                }
            };
            files.count += 1;
            folder.join(files.count.to_string())
        };
        let file = create_new(&source, target.root)?;
        lock(&self.0).staged.push(Staged { source, destination, wanted: target.path.to_path_buf(), is_new });
        Ok(file)
    }

    pub fn write_through(&self, keep_going: &mut dyn FnMut() -> bool) -> Result<bool> {
        let replacing: Vec<PathBuf> = lock(&self.0).staged.iter().filter(|file| !file.is_new).map(|file| file.source.clone()).collect();
        for files in replacing.chunks(FILES_AT_ONCE) {
            if !keep_going() {
                return Ok(false);
            }
            files.par_iter().try_for_each(|file| write_through(file))?;
        }
        Ok(true)
    }

    pub fn publish(&self, naming: &Naming) -> Result<Option<KeptOutput>> {
        let mut staged = std::mem::take(&mut lock(&self.0).staged);
        staged.sort_by_cached_key(|file| (file.wanted.as_os_str().len(), file.wanted.clone()));
        publish(&staged, naming)
    }

    pub fn publish_new(&self, path: &Path) -> Result<()> {
        let mut files = lock(&self.0);
        let Some(index) = files.staged.iter().position(|file| file.wanted == path) else { return Ok(()) };
        let file = files.staged.swap_remove(index);
        match move_new(&file.source, &file.destination) {
            Err(error) if error.kind() == ErrorKind::AlreadyExists => std::fs::remove_file(&file.source),
            Err(error) => Err(error),
            Ok(()) => {
                files.published.push(file.destination);
                Ok(())
            }
        }
    }

    pub fn discard(&self) {
        for file in std::mem::take(&mut lock(&self.0).staged) {
            let _ = std::fs::remove_file(file.source);
        }
    }

    pub fn remove_published(&self) -> std::result::Result<(), String> {
        let mut failure = None;
        for path in std::mem::take(&mut lock(&self.0).published) {
            if let Err(error) = std::fs::remove_file(&path)
                && error.kind() != ErrorKind::NotFound
            {
                failure.get_or_insert_with(|| format!("cannot remove cancelled output {}: {error}", path.display()));
            }
        }
        failure.map_or(Ok(()), Err)
    }
}

struct Folder {
    beside: PathBuf,
    path: PathBuf,
    lock: Option<File>,
}

impl Folder {
    fn open(beside: &Path, root: Option<&str>) -> Result<Folder> {
        let _one_at_a_time = lock(&OPENING);
        remove_abandoned(beside);
        let mut last = None;
        for _ in 0..OPEN_ATTEMPTS {
            let now = web_time::SystemTime::now().duration_since(web_time::UNIX_EPOCH).unwrap_or_default().as_nanos();
            let path = beside.join(format!("{FOLDER_PREFIX}{now:x}"));
            match claim(&path, root) {
                Ok(lock) => return Ok(Folder { beside: beside.to_path_buf(), path, lock: Some(lock) }),
                Err(error) if matches!(error.kind(), ErrorKind::AlreadyExists | ErrorKind::NotFound | ErrorKind::WouldBlock) => last = Some(error),
                Err(error) => return Err(error),
            }
        }
        Err(last.unwrap_or_else(|| Error::other("no free temporary folder name")))
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        drop(self.lock.take());
        let _ = patiently(|| std::fs::remove_dir_all(&self.path));
    }
}

fn claim(folder: &Path, root: Option<&str>) -> Result<File> {
    if root.is_none() {
        std::fs::create_dir(folder)?;
    }
    let path = folder.join(LOCK_NAME);
    let lock = create_new(&path, root)?;
    match lock.try_lock() {
        Err(TryLockError::WouldBlock) => Err(ErrorKind::WouldBlock.into()),
        _ if exists(&path) => Ok(lock),
        _ => Err(ErrorKind::NotFound.into()),
    }
}

fn create_new(path: &Path, root: Option<&str>) -> Result<File> {
    match root {
        Some(root) => guarded_output::create(root, path),
        None => OpenOptions::new().write(true).create_new(true).open(path),
    }
}

fn remove_abandoned(beside: &Path) {
    let Ok(entries) = std::fs::read_dir(beside) else { return };
    for entry in entries.filter_map(std::result::Result::ok) {
        let ours = entry.file_name().to_str().is_some_and(is_staging_name) && entry.file_type().is_ok_and(|kind| kind.is_dir());
        if ours && let Some(held) = abandoned(&entry.path()) {
            let _ = std::fs::remove_dir_all(entry.path());
            drop(held);
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

fn is_staging_name(name: &str) -> bool {
    name.strip_prefix(FOLDER_PREFIX).is_some_and(|rest| !rest.is_empty() && rest.bytes().all(|byte| byte.is_ascii_hexdigit()))
}

fn abandoned(folder: &Path) -> Option<Option<File>> {
    match OpenOptions::new().write(true).open(folder.join(LOCK_NAME)) {
        Ok(file) => file.try_lock().is_ok().then_some(Some(file)),
        Err(error) => {
            let age = std::fs::metadata(folder).and_then(|found| found.modified()).ok().and_then(|changed| changed.elapsed().ok());
            (error.kind() == ErrorKind::NotFound && age > Some(ABANDONED_WITHOUT_LOCK_AFTER)).then_some(None)
        }
    }
}

fn exists(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok()
}

fn prepare(path: &Path) -> Result<(PathBuf, bool)> {
    let invalid = |reason: &str| Err(Error::new(ErrorKind::InvalidInput, format!("{} {reason}", path.display())));
    if cfg!(windows) && path.file_name().is_some_and(|name| name.to_string_lossy().contains(':')) {
        return invalid("is not a valid file name");
    }
    std::fs::create_dir_all(parent(path))?;
    let linked = std::fs::symlink_metadata(path).is_ok_and(|found| found.is_symlink());
    let destination = if linked { path.canonicalize().or_else(|_| path.read_link().map(|target| parent(path).join(target)))? } else { path.to_path_buf() };
    let found = match std::fs::metadata(&destination) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok((destination, true)),
        found => found?,
    };
    if !found.is_file() {
        return invalid("is not a file");
    }
    match OpenOptions::new().write(true).open(&destination) {
        Err(error) if !in_use(&error) => Err(error),
        _ => Ok((destination, false)),
    }
}

fn in_use(error: &Error) -> bool {
    const SHARING_VIOLATION: i32 = 32;
    const LOCK_VIOLATION: i32 = 33;
    cfg!(windows) && matches!(error.raw_os_error(), Some(SHARING_VIOLATION | LOCK_VIOLATION))
}

fn write_through(file: &Path) -> Result<()> {
    let file = patiently(|| OpenOptions::new().write(true).open(file))?;
    match file.sync_all() {
        Err(error) if cannot_write_through(&error) => Ok(()),
        outcome => outcome,
    }
}

fn cannot_write_through(error: &Error) -> bool {
    const INVALID_FUNCTION: i32 = 1;
    const NOT_A_TERMINAL: i32 = 25;
    let refused = if cfg!(windows) { INVALID_FUNCTION } else { NOT_A_TERMINAL };
    matches!(error.kind(), ErrorKind::Unsupported | ErrorKind::InvalidInput) || error.raw_os_error() == Some(refused)
}

impl Naming<'_> {
    fn place(&self, file: &Staged, destination: &Path, replace: bool) -> Result<()> {
        match self.root {
            Some(root) => guarded_output::publish(root, &file.source, destination),
            None if replace => patiently(|| std::fs::rename(&file.source, destination)),
            None => move_new(&file.source, destination),
        }
    }

    fn free_number(&self, staged: &[Staged]) -> Result<u32> {
        let free = |file: &Staged, number: u32| {
            let path = numbered(&file.destination, self.lead, number);
            !exists(&path) && !self.is_planned(&path)
        };
        (1..=MAX_NUMBER).find(|number| staged.iter().all(|file| free(file, *number))).ok_or_else(|| Error::other("no free file name beside the output"))
    }

    fn is_planned(&self, path: &Path) -> bool {
        let name = |path: &Path| path.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
        let wanted = name(path);
        self.planned.iter().map(|other| name(other.as_ref())).any(|other| other == wanted || sequence_frame(&other, &wanted).is_some())
    }
}

fn publish(staged: &[Staged], naming: &Naming) -> Result<Option<KeptOutput>> {
    let blocked = !staged.iter().all(|file| if file.is_new { !exists(&file.destination) } else { replaceable(&file.destination) });
    let mut number = if blocked { Some(naming.free_number(staged)?) } else { None };
    let mut kept = None;
    let mut collisions = 0;
    for (index, file) in staged.iter().enumerate() {
        let rest = staged.get(index..).unwrap_or_default();
        if number.is_none() {
            match naming.place(file, &file.destination, !file.is_new) {
                Ok(()) => continue,
                Err(error) if !exists(&file.destination) => return Err(error),
                Err(_) => number = Some(naming.free_number(rest)?),
            }
        }
        while let Some(taken) = number {
            let destination = numbered(&file.destination, naming.lead, taken);
            match naming.place(file, &destination, false) {
                Err(error) if error.kind() == ErrorKind::AlreadyExists && collisions < MAX_NUMBER => {
                    collisions += 1;
                    number = Some(naming.free_number(rest)?);
                }
                outcome => {
                    outcome?;
                    kept.get_or_insert_with(|| KeptOutput {
                        wanted: file.wanted.to_string_lossy().into_owned(),
                        path: destination.to_string_lossy().into_owned(),
                    });
                    break;
                }
            }
        }
    }
    Ok(kept)
}

pub(crate) fn move_new(source: &Path, destination: &Path) -> Result<()> {
    match std::fs::hard_link(source, destination) {
        Ok(()) => {
            let _ = std::fs::remove_file(source);
            return Ok(());
        }
        Err(error) if error.kind() == ErrorKind::AlreadyExists => return Err(error),
        Err(_) => {}
    }
    move_onto_placeholder(source, destination)
}

fn move_onto_placeholder(source: &Path, destination: &Path) -> Result<()> {
    drop(OpenOptions::new().write(true).create_new(true).open(destination)?);
    patiently(|| std::fs::rename(source, destination)).inspect_err(|_| {
        if std::fs::metadata(destination).is_ok_and(|found| found.len() == 0) {
            let _ = std::fs::remove_file(destination);
        }
    })
}

pub(crate) fn patiently<T>(mut action: impl FnMut() -> Result<T>) -> Result<T> {
    for _ in 1..ATTEMPTS {
        match action() {
            Err(error) if !matches!(error.kind(), ErrorKind::NotFound | ErrorKind::AlreadyExists) => std::thread::sleep(PAUSE),
            outcome => return outcome,
        }
    }
    action()
}

#[cfg(windows)]
fn replaceable(destination: &Path) -> bool {
    use std::os::windows::fs::OpenOptionsExt;
    const DELETE: u32 = 0x0001_0000;
    const SHARE_ALL: u32 = 0x7;
    let opened = patiently(|| OpenOptions::new().access_mode(DELETE).share_mode(SHARE_ALL).open(destination).map(drop));
    opened.is_ok() || !exists(destination)
}

#[cfg(not(windows))]
fn replaceable(_: &Path) -> bool {
    true
}

fn numbered(destination: &Path, lead: Option<&str>, number: u32) -> PathBuf {
    let name = destination.file_name().unwrap_or_default().to_string_lossy();
    let name = match lead.and_then(|lead| name.strip_prefix(lead).map(|rest| (lead, rest))) {
        Some((lead, rest)) => {
            let lead = numbered_template(&format!("{lead}#"), number).replace('#', "");
            let gap = if lead.ends_with(|end: char| end.is_ascii_digit()) { "_" } else { "" };
            format!("{lead}{gap}{rest}")
        }
        None => numbered_template(&name, number),
    };
    destination.with_file_name(name)
}

#[cfg(test)]
mod tests;
