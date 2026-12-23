use std::collections::{HashMap, HashSet, VecDeque};
use std::fs::File;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

const MIN_SEGMENT_BYTES: u64 = 128 * 1024 * 1024;
const MAX_OPEN_FILES: u64 = 64;
const DISK_SHARE: u64 = 4;
const MAX_BUDGET: u64 = 24 * 1024 * 1024 * 1024;
const WINDOWS_DISK_FULL: [i32; 2] = [39, 112];
const SEGMENT_FOLDER: &str = "preview";
const FALLBACK_BUDGET: u64 = 4 * 1024 * 1024 * 1024;

#[derive(Clone)]
struct Entry {
    segment: u64,
    file: Arc<File>,
    offset: u64,
    bytes: usize,
}

struct Segment {
    id: u64,
    file: Arc<File>,
    end: u64,
    bytes: u64,
    keys: Vec<u64>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct CachePlace {
    pub folder: Option<PathBuf>,
    pub limit: Option<u64>,
}

#[derive(Default)]
struct Contents {
    index: HashMap<u64, Entry>,
    segments: VecDeque<Segment>,
    bytes: u64,
    next: u64,
    place: CachePlace,
    budget: u64,
    segment_bytes: u64,
}

pub struct FrameStore {
    contents: Mutex<Contents>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Stored {
    Kept,
    Full,
}

impl FrameStore {
    pub fn open() -> Self {
        let budget = disk_budget(&CachePlace::default(), 0);
        Self::with_budget(budget, segment_size(budget))
    }

    pub fn with_budget(budget: u64, segment_bytes: u64) -> Self {
        Self { contents: Mutex::new(Contents { budget, segment_bytes, ..Default::default() }) }
    }

    pub fn settle(&self, place: &CachePlace) -> Result<(), String> {
        let mut contents = self.lock()?;
        if contents.place == *place {
            return Ok(());
        }
        if contents.place.folder != place.folder {
            contents.clear();
            if let Some(folder) = &place.folder {
                remove_leftovers(folder);
            }
        }
        contents.budget = disk_budget(place, contents.bytes);
        contents.segment_bytes = segment_size(contents.budget);
        contents.place = place.clone();
        while contents.bytes > contents.budget && contents.evict_oldest(&HashSet::new()) {}
        Ok(())
    }

    pub fn bytes(&self) -> u64 {
        self.lock().map_or(0, |contents| contents.bytes)
    }

    fn lock(&self) -> Result<MutexGuard<'_, Contents>, String> {
        self.contents.lock().map_err(|_| "Vorschauspeicher ist nicht verfügbar".into())
    }

    pub fn contains(&self, key: u64) -> bool {
        self.lock().is_ok_and(|contents| contents.index.contains_key(&key))
    }

    pub fn room(&self, pinned: &HashSet<u64>) -> Result<u64, String> {
        let contents = self.lock()?;
        let kept: u64 = contents.segments.iter().filter(|segment| segment.keys.iter().any(|key| pinned.contains(key))).map(|segment| segment.bytes).sum();
        Ok(contents.budget.saturating_sub(kept))
    }

    pub fn drop_latest(&self, order: &HashMap<u64, usize>, after: usize) -> Result<Vec<u64>, String> {
        let mut contents = self.lock()?;
        let first_use = |segment: &Segment| segment.keys.iter().filter_map(|key| order.get(key)).min().copied();
        let latest = contents.segments.iter().filter_map(|segment| Some((first_use(segment)?, segment.id))).max();
        let Some((_, id)) = latest.filter(|(first, _)| *first > after) else { return Ok(vec![]) };
        let keys = contents.segments.iter().find(|segment| segment.id == id).map_or(vec![], |segment| segment.keys.clone());
        contents.forget(id);
        Ok(keys)
    }

    pub fn insert(&self, key: u64, packed: &[u8], pinned: &HashSet<u64>) -> Result<Stored, String> {
        self.insert_with(key, packed, pinned, write_at)
    }

    fn insert_with(&self, key: u64, packed: &[u8], pinned: &HashSet<u64>, write: impl Fn(&File, &[u8], u64) -> std::io::Result<()>) -> Result<Stored, String> {
        let mut retried = false;
        loop {
            let place = match self.lock()?.reserve(key, packed.len() as u64, pinned) {
                Ok(Reserved::Place(place)) => place,
                Ok(Reserved::Known) => return Ok(Stored::Kept),
                Ok(Reserved::Full) => return Ok(Stored::Full),
                Err(error) if disk_is_full(&error) => {
                    if self.lock()?.evict_oldest(pinned) {
                        continue;
                    }
                    return Ok(Stored::Full);
                }
                Err(error) => return Err(format!("Vorschauspeicher konnte nicht angelegt werden: {error}")),
            };
            let outcome = write(&place.file, packed, place.offset);
            let mut contents = self.lock()?;
            match outcome {
                Ok(()) => {
                    if contents.segments.iter().any(|segment| segment.id == place.segment) {
                        contents.index.insert(key, place);
                    }
                    return Ok(Stored::Kept);
                }
                Err(error) => {
                    contents.release(key, &place);
                    if disk_is_full(&error) {
                        if !contents.evict_oldest(pinned) {
                            return Ok(Stored::Full);
                        }
                        continue;
                    }
                    contents.forget(place.segment);
                    if std::mem::replace(&mut retried, true) {
                        return Err(format!("Vorschauspeicher konnte nicht geschrieben werden: {error}"));
                    }
                }
            }
        }
    }

    pub fn read(&self, key: u64) -> Result<Option<Vec<u8>>, String> {
        let Some(entry) = self.lock()?.index.get(&key).cloned() else {
            return Ok(None);
        };
        let mut packed = vec![0; entry.bytes];
        if let Err(error) = read_at(&entry.file, &mut packed, entry.offset) {
            self.lock()?.forget(entry.segment);
            return Err(format!("Vorschauspeicher konnte nicht gelesen werden: {error}"));
        }
        Ok(Some(packed))
    }

    pub fn clear(&self) -> Result<(), String> {
        self.lock()?.clear();
        Ok(())
    }
}

enum Reserved {
    Place(Entry),
    Known,
    Full,
}

impl Contents {
    fn clear(&mut self) {
        self.index.clear();
        self.segments.clear();
        self.bytes = 0;
    }

    fn reserve(&mut self, key: u64, needed: u64, pinned: &HashSet<u64>) -> std::io::Result<Reserved> {
        if self.index.contains_key(&key) {
            return Ok(Reserved::Known);
        }
        while self.bytes + needed > self.budget {
            if !self.evict_oldest(pinned) {
                return Ok(Reserved::Full);
            }
        }
        if self.segments.back().is_none_or(|segment| segment.end + needed > self.segment_bytes) {
            let file = Arc::new(segment_file(self.place.folder.as_deref())?);
            self.segments.push_back(Segment { id: self.next, file, end: 0, bytes: 0, keys: vec![] });
            self.next += 1;
        }
        let Some(segment) = self.segments.back_mut() else { return Ok(Reserved::Full) };
        let place = Entry { segment: segment.id, file: segment.file.clone(), offset: segment.end, bytes: needed as usize };
        segment.end += needed;
        segment.bytes += needed;
        segment.keys.push(key);
        self.bytes += needed;
        Ok(Reserved::Place(place))
    }

    fn release(&mut self, key: u64, place: &Entry) {
        let Some(segment) = self.segments.iter_mut().find(|segment| segment.id == place.segment) else { return };
        let bytes = place.bytes as u64;
        if let Some(position) = segment.keys.iter().rposition(|known| *known == key) {
            segment.keys.swap_remove(position);
        }
        segment.bytes -= bytes;
        self.bytes -= bytes;
        if segment.end == place.offset + bytes {
            segment.end = place.offset;
        }
    }

    fn evict_oldest(&mut self, pinned: &HashSet<u64>) -> bool {
        let oldest = self.segments.iter().position(|segment| !segment.keys.is_empty() && !segment.keys.iter().any(|key| pinned.contains(key)));
        let Some(id) = oldest.map(|position| self.segments[position].id) else { return false };
        self.forget(id);
        true
    }

    fn forget(&mut self, id: u64) {
        let position = self.segments.iter().position(|segment| segment.id == id);
        let Some(segment) = position.and_then(|position| self.segments.remove(position)) else { return };
        self.bytes -= segment.bytes;
        self.index.retain(|_, entry| entry.segment != id);
    }
}

fn segment_file(folder: Option<&Path>) -> std::io::Result<File> {
    let Some(folder) = folder.map(|folder| folder.join(SEGMENT_FOLDER)) else { return tempfile::tempfile() };
    std::fs::create_dir_all(&folder).and_then(|()| tempfile::tempfile_in(&folder)).or_else(|_| tempfile::tempfile())
}

fn remove_leftovers(folder: &Path) {
    let Ok(files) = std::fs::read_dir(folder.join(SEGMENT_FOLDER)) else { return };
    for file in files.flatten().filter(|file| file.file_name().to_string_lossy().starts_with(".tmp")) {
        let _ = std::fs::remove_file(file.path());
    }
}

fn disk_budget(place: &CachePlace, used: u64) -> u64 {
    let folder = place.folder.clone().unwrap_or_else(std::env::temp_dir);
    let available = crate::system_limits::free_disk(&folder).map_or(FALLBACK_BUDGET * DISK_SHARE, |free| free + used);
    (available / DISK_SHARE).min(MAX_BUDGET).min(place.limit.unwrap_or(MAX_BUDGET))
}

fn segment_size(budget: u64) -> u64 {
    budget.div_ceil(MAX_OPEN_FILES).max(MIN_SEGMENT_BYTES)
}

fn disk_is_full(error: &std::io::Error) -> bool {
    matches!(error.kind(), ErrorKind::StorageFull | ErrorKind::QuotaExceeded) || (cfg!(windows) && error.raw_os_error().is_some_and(|code| WINDOWS_DISK_FULL.contains(&code)))
}

#[cfg(windows)]
fn write_at(file: &File, mut bytes: &[u8], mut offset: u64) -> std::io::Result<()> {
    use std::os::windows::fs::FileExt;
    while !bytes.is_empty() {
        let written = file.seek_write(bytes, offset)?;
        if written == 0 {
            return Err(ErrorKind::WriteZero.into());
        }
        bytes = &bytes[written..];
        offset += written as u64;
    }
    Ok(())
}

#[cfg(windows)]
fn read_at(file: &File, mut bytes: &mut [u8], mut offset: u64) -> std::io::Result<()> {
    use std::os::windows::fs::FileExt;
    while !bytes.is_empty() {
        let read = file.seek_read(bytes, offset)?;
        if read == 0 {
            return Err(ErrorKind::UnexpectedEof.into());
        }
        bytes = &mut bytes[read..];
        offset += read as u64;
    }
    Ok(())
}

#[cfg(unix)]
fn write_at(file: &File, bytes: &[u8], offset: u64) -> std::io::Result<()> {
    std::os::unix::fs::FileExt::write_all_at(file, bytes, offset)
}

#[cfg(unix)]
fn read_at(file: &File, bytes: &mut [u8], offset: u64) -> std::io::Result<()> {
    std::os::unix::fs::FileExt::read_exact_at(file, bytes, offset)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_every_frame_unchanged_across_segments() {
        let store = FrameStore::with_budget(1_000, 25);
        for key in 0..20u64 {
            assert_eq!(store.insert(key, &[key as u8; 10], &HashSet::new()).unwrap(), Stored::Kept);
        }
        for key in 0..20u64 {
            assert_eq!(store.read(key).unwrap().unwrap(), vec![key as u8; 10]);
        }
        assert_eq!(store.read(99).unwrap(), None);
    }

    #[test]
    fn evicts_old_frames_but_never_the_range_being_played() {
        let store = FrameStore::with_budget(100, 20);
        for key in 0..10u64 {
            store.insert(key, &[1; 10], &HashSet::new()).unwrap();
        }
        let pinned = HashSet::from_iter(10..18u64).union(&HashSet::from([0])).copied().collect();
        for key in 10..18u64 {
            assert_eq!(store.insert(key, &[2; 10], &pinned).unwrap(), Stored::Kept);
        }
        assert!(store.contains(0) && (10..18).all(|key| store.contains(key)));
        assert_eq!(store.insert(18, &[3; 10], &pinned).unwrap(), Stored::Full);
        assert!(!store.contains(18));
    }

    #[test]
    fn clearing_forgets_frames_and_frees_the_budget() {
        let store = FrameStore::with_budget(30, 30);
        store.insert(1, &[1; 30], &HashSet::from([1])).unwrap();
        store.clear().unwrap();
        assert!(!store.contains(1));
        assert_eq!(store.insert(2, &[2; 30], &HashSet::from([1])).unwrap(), Stored::Kept);
    }

    #[test]
    fn a_frame_larger_than_the_budget_or_a_segment_is_handled() {
        let store = FrameStore::with_budget(100, 20);
        assert_eq!(store.insert(1, &[1; 50], &HashSet::new()).unwrap(), Stored::Kept);
        assert_eq!(store.read(1).unwrap().unwrap(), vec![1; 50]);
        assert_eq!(store.insert(2, &[2; 101], &HashSet::new()).unwrap(), Stored::Full);
        assert_eq!(store.insert(3, &[3; 100], &HashSet::new()).unwrap(), Stored::Kept);
        assert!(!store.contains(1) && store.contains(3));
    }

    fn files(folder: &Path) -> usize {
        std::fs::read_dir(folder.join(SEGMENT_FOLDER)).unwrap().count()
    }

    #[test]
    fn files_left_by_a_power_cut_are_removed_but_never_those_in_use() {
        let folder = tempfile::tempdir().unwrap();
        let place = CachePlace { folder: Some(folder.path().to_owned()), limit: None };
        std::fs::create_dir(folder.path().join(SEGMENT_FOLDER)).unwrap();
        for name in [".tmpabc123", "notiz.txt"] {
            std::fs::write(folder.path().join(SEGMENT_FOLDER).join(name), "alt").unwrap();
        }
        let (first, second) = (FrameStore::open(), FrameStore::open());
        first.settle(&place).unwrap();
        assert_eq!(files(folder.path()), 1);
        first.insert(1, &[1; 10], &HashSet::new()).unwrap();
        second.settle(&place).unwrap();
        assert_eq!(first.read(1).unwrap().unwrap(), vec![1; 10]);
        assert_eq!(files(folder.path()), if cfg!(windows) { 2 } else { 1 });
    }

    #[test]
    fn a_lost_drive_costs_only_its_own_frames() {
        let store = FrameStore::with_budget(1_000, 20);
        for key in 0..3u64 {
            store.insert(key, &[1; 10], &HashSet::new()).unwrap();
        }
        let failures = std::cell::Cell::new(1);
        let write = |file: &File, bytes: &[u8], offset: u64| {
            if failures.replace(0) > 0 { Err(ErrorKind::NotConnected.into()) } else { write_at(file, bytes, offset) }
        };
        assert_eq!(store.insert_with(3, &[3; 10], &HashSet::new(), write).unwrap(), Stored::Kept);
        assert_eq!(store.read(3).unwrap().unwrap(), vec![3; 10]);
        assert!(store.contains(0) && store.contains(1) && !store.contains(2));
        store.lock().unwrap().index.get_mut(&3).unwrap().offset = 1 << 20;
        assert!(store.read(3).is_err());
        assert_eq!((store.read(3).unwrap(), store.bytes()), (None, 20));
    }

    #[test]
    fn follows_the_chosen_folder_and_limit() {
        let (first, second) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let place = |folder: &Path, limit| CachePlace { folder: Some(folder.to_owned()), limit: Some(limit) };
        let store = FrameStore::with_budget(1_000, 20);
        store.settle(&place(first.path(), 60)).unwrap();
        store.lock().unwrap().segment_bytes = 20;
        for key in 0..6u64 {
            assert_eq!(store.insert(key, &[key as u8; 10], &HashSet::new()).unwrap(), Stored::Kept);
        }
        assert_eq!(store.bytes(), 60);
        #[cfg(windows)]
        assert_eq!(files(first.path()), 3);
        store.settle(&place(first.path(), 60)).unwrap();
        assert!(store.contains(0));
        store.settle(&place(first.path(), 20)).unwrap();
        assert_eq!(store.bytes(), 20);
        assert_eq!(store.read(5).unwrap().unwrap(), vec![5; 10]);
        store.settle(&place(second.path(), 20)).unwrap();
        assert_eq!(store.bytes(), 0);
        assert_eq!(files(first.path()), 0);
    }

    #[test]
    fn a_missing_cache_folder_falls_back_to_the_temporary_one() {
        let store = FrameStore::open();
        store.settle(&CachePlace { folder: Some(std::env::temp_dir().join("l8-fehlt").join("cache")), limit: Some(1 << 30) }).unwrap();
        assert_eq!(store.insert(1, &[1; 10], &HashSet::new()).unwrap(), Stored::Kept);
        assert_eq!(store.read(1).unwrap().unwrap(), vec![1; 10]);
    }

    #[test]
    fn recognises_a_full_disk() {
        assert!(disk_is_full(&ErrorKind::StorageFull.into()));
        assert!(disk_is_full(&ErrorKind::QuotaExceeded.into()));
        assert!(!disk_is_full(&ErrorKind::PermissionDenied.into()));
        #[cfg(windows)]
        for code in WINDOWS_DISK_FULL {
            assert!(disk_is_full(&std::io::Error::from_raw_os_error(code)));
        }
    }

    #[test]
    fn a_full_disk_drops_old_frames_and_tries_again() {
        let store = FrameStore::with_budget(1_000, 20);
        for key in 0..6u64 {
            store.insert(key, &[1; 10], &HashSet::new()).unwrap();
        }
        let failures = std::cell::Cell::new(2);
        let write = |file: &File, bytes: &[u8], offset: u64| {
            if failures.get() > 0 {
                failures.set(failures.get() - 1);
                return Err(ErrorKind::StorageFull.into());
            }
            write_at(file, bytes, offset)
        };
        assert_eq!(store.insert_with(6, &[6; 10], &HashSet::from([0, 6]), write).unwrap(), Stored::Kept);
        assert_eq!(store.read(6).unwrap().unwrap(), vec![6; 10]);
        assert!([0, 1].iter().all(|key| store.contains(*key)));
        assert!((2..6).all(|key| !store.contains(key)));
        assert_eq!(store.lock().unwrap().bytes, 30);
    }

    #[test]
    fn failed_writes_leave_no_trace() {
        for (kind, pinned) in [(ErrorKind::StorageFull, HashSet::from([1, 2])), (ErrorKind::PermissionDenied, HashSet::new())] {
            let store = FrameStore::with_budget(40, 40);
            store.insert(1, &[1; 10], &pinned).unwrap();
            for _ in 0..10 {
                let outcome = store.insert_with(2, &[2; 10], &pinned, |_, _, _| Err(kind.into()));
                assert!(if kind == ErrorKind::StorageFull { outcome == Ok(Stored::Full) } else { outcome.is_err() });
            }
            let full = kind == ErrorKind::StorageFull;
            {
                let contents = store.lock().unwrap();
                assert_eq!((contents.bytes, contents.segments.len()), if full { (10, 1) } else { (0, 0) });
                assert!(contents.segments.iter().all(|segment| (segment.end, segment.bytes, &segment.keys) == (10, 10, &vec![1])));
            }
            assert_eq!(store.insert(2, &[2; 30], &pinned).unwrap(), Stored::Kept);
            assert_eq!((store.read(1).unwrap(), store.read(2).unwrap().unwrap()), (full.then(|| vec![1; 10]), vec![2; 30]));
        }
    }

    #[test]
    fn the_largest_cache_keeps_few_files_open() {
        for budget in [0, FALLBACK_BUDGET, MAX_BUDGET] {
            assert!(budget.div_ceil(segment_size(budget)) <= MAX_OPEN_FILES);
        }
        assert_eq!(segment_size(FALLBACK_BUDGET), MIN_SEGMENT_BYTES);
    }

    #[test]
    fn stores_from_many_workers_at_once() {
        let store = FrameStore::with_budget(1 << 20, 4_096);
        std::thread::scope(|scope| {
            for worker in 0..8u64 {
                let store = &store;
                scope.spawn(move || {
                    for index in 0..50 {
                        let key = worker * 100 + index;
                        store.insert(key, &key.to_le_bytes().repeat(20), &HashSet::new()).unwrap();
                    }
                });
            }
        });
        for key in (0..8u64).flat_map(|worker| (0..50).map(move |index| worker * 100 + index)) {
            assert_eq!(store.read(key).unwrap().unwrap(), key.to_le_bytes().repeat(20));
        }
    }
}
