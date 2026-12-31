use crate::l8engine::Engine;
use crate::studio::names::key;
use crate::studio::turn::Place;
#[cfg(not(test))]
use crate::system_limits::free_memory;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, TryLockError};
use std::time::{Duration, Instant};

pub const MOST: usize = 3;
const GIB: f64 = (1_u64 << 30) as f64;
const LEAST_FREE_GB: f64 = 3.0;
const LAST_SAVE: Duration = Duration::from_secs(8);
const LOOK: Duration = Duration::from_millis(50);
pub const FULL: &str = "studio-capacity";
pub const PROJECT_BUSY: &str = "studio-project-busy";
pub const CLOSING: &str = "l8editor wird beendet.";
pub const CLAIMED: &str = "In diesem Projekt arbeitet gerade ein Chat im KI-Studio. Stopp die Antwort dort oder warte, bis sie fertig ist.";

#[derive(Clone, Debug, PartialEq)]
struct Work {
    thread: String,
    project: Option<String>,
    place: Place,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Capacity {
    pub running: usize,
    pub most: usize,
    pub free_memory_gb: Option<f64>,
    pub may_start: bool,
}

#[derive(Clone, Default)]
pub struct Desk {
    works: Arc<Mutex<Vec<Work>>>,
    engines: Arc<Mutex<Vec<(String, Engine)>>>,
    saving: Arc<Mutex<()>>,
    closing: Arc<AtomicBool>,
}

pub struct Seat {
    desk: Desk,
    work: Work,
}

#[cfg(test)]
fn free_memory() -> Option<u64> {
    None
}

fn capacity(running: usize, free: Option<u64>) -> Capacity {
    let free_memory_gb = free.map(|free| (free as f64 / GIB * 10.0).round() / 10.0);
    Capacity { running, most: MOST, free_memory_gb, may_start: running < MOST && free.is_none_or(|free| free as f64 >= LEAST_FREE_GB * GIB) }
}

impl Desk {
    fn works(&self) -> MutexGuard<'_, Vec<Work>> {
        self.works.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn capacity(&self) -> Capacity {
        capacity(self.works().len(), free_memory())
    }

    pub fn sit(&self, thread: &str, project: Option<&str>, place: Place) -> Result<Seat, String> {
        self.sit_with(thread, project, place, free_memory())
    }

    fn sit_with(&self, thread: &str, project: Option<&str>, place: Place, free: Option<u64>) -> Result<Seat, String> {
        if self.is_closing() {
            return Err(CLOSING.into());
        }
        let work = Work { thread: thread.to_string(), project: project.map(key), place };
        let mut works = self.works();
        if works.iter().any(|known| known.thread == work.thread || (work.project.is_some() && known.project == work.project)) {
            return Err(PROJECT_BUSY.into());
        }
        let room = capacity(works.len(), free);
        if room.running >= room.most || (place == Place::Background && !room.may_start) {
            return Err(FULL.into());
        }
        works.push(work.clone());
        Ok(Seat { desk: self.clone(), work })
    }

    pub fn check(&self, path: &str) -> Result<(), String> {
        let background = |work: &Work| work.place == Place::Background;
        if !self.works().iter().any(background) {
            return Ok(());
        }
        let wanted = Some(key(path));
        if self.works().iter().any(|work| background(work) && work.project == wanted) { Err(CLAIMED.into()) } else { Ok(()) }
    }

    pub fn works_behind(&self, thread: &str) -> bool {
        self.works().iter().any(|work| work.place == Place::Background && work.thread == thread)
    }

    pub fn is_closing(&self) -> bool {
        self.closing.load(Ordering::SeqCst)
    }

    pub fn save<T>(&self, work: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
        let _saving = self.saving.lock().unwrap_or_else(PoisonError::into_inner);
        if self.is_closing() { Err(CLOSING.into()) } else { work() }
    }

    pub fn close(&self) {
        self.closing.store(true, Ordering::SeqCst);
        let begun = Instant::now();
        while begun.elapsed() < LAST_SAVE && matches!(self.saving.try_lock(), Err(TryLockError::WouldBlock)) {
            std::thread::sleep(LOOK);
        }
        let engines = std::mem::take(&mut *self.engines.lock().unwrap_or_else(PoisonError::into_inner));
        std::thread::scope(|scope| {
            for (_, engine) in &engines {
                scope.spawn(|| end(engine));
            }
        });
    }
}

pub fn end(engine: &Engine) {
    let _ = engine.discard_changes();
    engine.shut_down();
}

impl Seat {
    pub fn staff(&self, engine: &Engine) {
        self.desk.engines.lock().unwrap_or_else(PoisonError::into_inner).push((self.work.thread.clone(), engine.clone()));
    }
}

impl Drop for Seat {
    fn drop(&mut self) {
        self.desk.engines.lock().unwrap_or_else(PoisonError::into_inner).retain(|(thread, _)| *thread != self.work.thread);
        self.desk.works().retain(|work| *work != self.work);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PLENTY: Option<u64> = Some(16 << 30);

    #[test]
    fn three_answers_fit_and_each_project_only_once() {
        let desk = Desk::default();
        let app = desk.sit_with("a", Some("C:/v/A.ecproj"), Place::App, Some(1)).unwrap();
        let behind = |thread: &str, project: &str, free| desk.sit_with(thread, Some(project), Place::Background, free).map(|_seat| ());
        assert_eq!(behind("b", "C:/v/B.ecproj", Some(2 << 30)), Err(FULL.into()), "too little memory");
        assert_eq!(behind("b", "C:/v/A.ecproj", PLENTY), Err(PROJECT_BUSY.into()));
        assert_eq!(behind("a", "C:/v/B.ecproj", PLENTY), Err(PROJECT_BUSY.into()));
        let second = desk.sit_with("b", Some("C:/v/B.ecproj"), Place::Background, PLENTY).unwrap();
        let _third = desk.sit_with("c", Some("C:/v/C.ecproj"), Place::Background, None).unwrap();
        assert_eq!(behind("d", "C:/v/D.ecproj", PLENTY), Err(FULL.into()));
        assert_eq!((desk.check("C:/v/A.ecproj"), desk.check("C:/v/B.ecproj")), (Ok(()), Err(CLAIMED.into())));
        if cfg!(windows) {
            assert_eq!(desk.check("c:\\V\\b.ECPROJ"), Err(CLAIMED.into()));
        }
        assert!(desk.works_behind("b") && !desk.works_behind("a"));
        drop((app, second));
        assert_eq!((desk.capacity().running, desk.check("C:/v/B.ecproj")), (1, Ok(())));
    }

    #[test]
    fn closing_waits_for_a_running_save_and_allows_no_new_one() {
        let desk = Desk::default();
        let (begun, waits) = std::sync::mpsc::channel();
        let other = desk.clone();
        let saving = std::thread::spawn(move || {
            other.save(|| {
                begun.send(()).unwrap();
                std::thread::sleep(Duration::from_millis(300));
                Ok(Instant::now())
            })
        });
        waits.recv().unwrap();
        desk.close();
        let closed = Instant::now();
        assert!(saving.join().unwrap().unwrap() <= closed);
        assert_eq!(desk.save(|| Ok(())), Err(CLOSING.into()));
        assert!(desk.sit("a", None, Place::App).is_err());
    }
}
