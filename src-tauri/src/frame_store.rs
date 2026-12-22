use std::collections::{HashMap, HashSet, VecDeque};
use std::fs::File;
use std::sync::{Arc, Mutex, MutexGuard};

const SEGMENT_BYTES: u64 = 128 * 1024 * 1024;
const DISK_SHARE: u64 = 4;
const MAX_BUDGET: u64 = 24 * 1024 * 1024 * 1024;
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
    bytes: u64,
    keys: Vec<u64>,
}

#[derive(Default)]
struct Contents {
    index: HashMap<u64, Entry>,
    segments: VecDeque<Segment>,
    bytes: u64,
    next: u64,
}

pub struct FrameStore {
    contents: Mutex<Contents>,
    budget: u64,
    segment_bytes: u64,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Stored {
    Kept,
    Full,
}

impl FrameStore {
    pub fn open() -> Self {
        let free = crate::system_limits::free_disk(&std::env::temp_dir()).unwrap_or(FALLBACK_BUDGET * DISK_SHARE);
        Self::with_budget((free / DISK_SHARE).min(MAX_BUDGET), SEGMENT_BYTES)
    }

    pub fn with_budget(budget: u64, segment_bytes: u64) -> Self {
        Self { contents: Mutex::default(), budget, segment_bytes }
    }

    fn lock(&self) -> Result<MutexGuard<'_, Contents>, String> {
        self.contents.lock().map_err(|_| "Vorschauspeicher ist nicht verfügbar".into())
    }

    pub fn contains(&self, key: u64) -> bool {
        self.lock().is_ok_and(|contents| contents.index.contains_key(&key))
    }

    pub fn insert(&self, key: u64, packed: &[u8], pinned: &HashSet<u64>) -> Result<Stored, String> {
        let needed = packed.len() as u64;
        let (file, offset, segment) = {
            let mut contents = self.lock()?;
            if contents.index.contains_key(&key) {
                return Ok(Stored::Kept);
            }
            while contents.bytes + needed > self.budget {
                let Some(position) = contents.segments.iter().position(|segment| !segment.keys.iter().any(|key| pinned.contains(key))) else {
                    return Ok(Stored::Full);
                };
                contents.evict(position);
            }
            if contents.segments.back().is_none_or(|segment| segment.bytes + needed > self.segment_bytes) {
                let file = tempfile::tempfile().map_err(|error| format!("Vorschauspeicher konnte nicht angelegt werden: {error}"))?;
                let id = contents.next;
                contents.next += 1;
                contents.segments.push_back(Segment { id, file: Arc::new(file), bytes: 0, keys: vec![] });
            }
            contents.bytes += needed;
            let segment = contents.segments.back_mut().ok_or("Vorschauspeicher ist nicht verfügbar")?;
            let offset = segment.bytes;
            segment.bytes += needed;
            segment.keys.push(key);
            (segment.file.clone(), offset, segment.id)
        };
        write_at(&file, packed, offset).map_err(|error| format!("Vorschauspeicher konnte nicht geschrieben werden: {error}"))?;
        let mut contents = self.lock()?;
        if contents.segments.iter().any(|candidate| candidate.id == segment) {
            contents.index.insert(key, Entry { segment, file, offset, bytes: packed.len() });
        }
        Ok(Stored::Kept)
    }

    pub fn read(&self, key: u64) -> Result<Option<Vec<u8>>, String> {
        let Some(entry) = self.lock()?.index.get(&key).cloned() else {
            return Ok(None);
        };
        let mut packed = vec![0; entry.bytes];
        read_at(&entry.file, &mut packed, entry.offset).map_err(|error| format!("Vorschauspeicher konnte nicht gelesen werden: {error}"))?;
        Ok(Some(packed))
    }

    pub fn clear(&self) -> Result<(), String> {
        let mut contents = self.lock()?;
        contents.index.clear();
        contents.segments.clear();
        contents.bytes = 0;
        Ok(())
    }
}

impl Contents {
    fn evict(&mut self, position: usize) {
        if let Some(segment) = self.segments.remove(position) {
            self.bytes -= segment.bytes;
            self.index.retain(|_, entry| entry.segment != segment.id);
        }
    }
}

#[cfg(windows)]
fn write_at(file: &File, mut bytes: &[u8], mut offset: u64) -> std::io::Result<()> {
    use std::os::windows::fs::FileExt;
    while !bytes.is_empty() {
        let written = file.seek_write(bytes, offset)?;
        if written == 0 {
            return Err(std::io::ErrorKind::WriteZero.into());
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
            return Err(std::io::ErrorKind::UnexpectedEof.into());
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
