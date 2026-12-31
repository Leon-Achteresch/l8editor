use super::consent::Topic;
use super::host::read;
use super::main_video::{self, Shown};
use super::tools::input::list;
use super::{Studio, versions};
use crate::l8engine::Engine;
use l8engine_engine::Session;
use l8engine_engine::project::{ItemId, LayerId};
use serde_json::Value;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock, PoisonError};
use tokio::sync::OnceCell;

const INTERRUPTED: &str = "Der Auftrag wurde unterbrochen.";
const REMIND_AFTER: usize = 8;
const REMINDER: &str = "\n[Die Aufgabenliste ist veraltet: Fertiges jetzt mit tasks abhaken.]";
const NO_LIST: &str = "\n[Der Nutzer sieht noch keine Aufgabenliste: jetzt mit tasks anlegen.]";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Pick {
    epoch: u64,
    comp: Option<ItemId>,
    layers: Vec<LayerId>,
}

impl Pick {
    pub fn of(session: &Session) -> Self {
        Self { epoch: session.script_ui.project_epoch, comp: session.active_comp_id(), layers: session.state.selected_layers.clone() }
    }
}

#[derive(Default)]
struct Picks {
    own: Option<Pick>,
    of_user: Pick,
}

#[derive(Clone, Copy, Default)]
struct Marks {
    own: Option<Shown>,
    of_user: Option<Shown>,
}

#[derive(Default)]
pub struct Memory {
    pub asked: u64,
    original: OnceCell<()>,
    shown: OnceLock<Shown>,
    exported: Mutex<Option<ItemId>>,
    ended: AtomicBool,
    changes: AtomicUsize,
    listed: AtomicBool,
    finished: AtomicBool,
    refused: Mutex<Vec<Topic>>,
    picks: Mutex<Picks>,
    marks: Mutex<Marks>,
}

impl Memory {
    pub fn after(asked: u64) -> Self {
        Self { asked, ..Self::default() }
    }

    pub fn beside(other: &Self) -> Self {
        let memory = Self { exported: Mutex::new(*other.exported.lock().unwrap_or_else(PoisonError::into_inner)), ..Self::default() };
        if let Some(shown) = other.shown.get() {
            memory.starts(*shown);
        }
        memory
    }

    pub async fn keep_original(&self, engine: &Engine, studio: &Studio, root: &Path, thread: &str) -> Result<(), String> {
        let keep = || async {
            let (engine, root, studio) = (engine.clone(), root.to_path_buf(), studio.clone());
            let (thread, asked) = (thread.to_string(), self.asked);
            let kept = tokio::task::spawn_blocking(move || studio.alone(&thread, || versions::prepare(&engine, &root, &thread, asked)));
            kept.await.map_err(|_| INTERRUPTED.to_string())?
        };
        self.original.get_or_try_init(keep).await.map(|()| ())
    }

    pub fn starts(&self, shown: Shown) {
        let _ = self.shown.set(shown);
    }

    pub fn exports(&self, comp: ItemId) {
        *self.exported.lock().unwrap_or_else(PoisonError::into_inner) = Some(comp);
    }

    pub fn known_videos(&self) -> Vec<ItemId> {
        let exported = *self.exported.lock().unwrap_or_else(PoisonError::into_inner);
        exported.into_iter().chain(self.shown.get().and_then(|shown| shown.comp)).collect()
    }

    pub fn end(&self) {
        self.ended.store(true, Ordering::Relaxed);
    }

    pub fn has_ended(&self) -> bool {
        self.ended.load(Ordering::Relaxed)
    }

    pub fn refuse(&self, topic: Topic) {
        self.refused.lock().unwrap_or_else(PoisonError::into_inner).push(topic);
    }

    pub fn has_refused(&self, topic: Topic) -> bool {
        self.refused.lock().unwrap_or_else(PoisonError::into_inner).contains(&topic)
    }

    pub fn tasks_shown(&self, input: &Value) {
        self.changes.store(0, Ordering::Relaxed);
        self.listed.store(true, Ordering::Relaxed);
        self.finished.store(list(input, "tasks").iter().all(|task| task["state"] == "done"), Ordering::Relaxed);
    }

    pub fn reminder(&self) -> Option<&'static str> {
        if self.finished.load(Ordering::Relaxed) || self.changes.fetch_add(1, Ordering::Relaxed) + 1 < REMIND_AFTER {
            return None;
        }
        self.changes.store(0, Ordering::Relaxed);
        Some(if self.listed.load(Ordering::Relaxed) { REMINDER } else { NO_LIST })
    }

    pub fn picked(&self, before: &Pick, after: Pick) {
        if *before == after {
            return;
        }
        let mut picks = self.picks.lock().unwrap_or_else(PoisonError::into_inner);
        if picks.own.as_ref() != Some(before) {
            picks.of_user = before.clone();
        }
        picks.own = Some(after);
    }

    pub fn moved(&self, before: Shown, after: Shown) {
        if before == after {
            return;
        }
        let mut marks = self.marks.lock().unwrap_or_else(PoisonError::into_inner);
        if marks.own != Some(before) {
            marks.of_user = Some(before);
        }
        marks.own = Some(after);
    }

    pub async fn settle(&self, engine: &Engine) -> bool {
        let released = self.release(engine).await;
        let (known, Some(started)) = (self.known_videos(), self.shown.get().copied()) else { return released };
        let marks = *self.marks.lock().unwrap_or_else(PoisonError::into_inner);
        let shown = read(engine, move |session| {
            let now = Shown::of(session);
            let before = marks.of_user.unwrap_or(started);
            Ok(started.epoch == now.epoch && main_video::show(session, &known, Some(before), marks.own == Some(now)))
        });
        shown.await.unwrap_or_default() || released
    }

    async fn release(&self, engine: &Engine) -> bool {
        let Picks { own: Some(own), of_user } = std::mem::take(&mut *self.picks.lock().unwrap_or_else(PoisonError::into_inner)) else { return false };
        let released = read(engine, move |session| {
            if own.layers.is_empty() || Pick::of(session) != own {
                return Ok(false);
            }
            session.execute("edit.deselectAll", Value::Null).map_err(|error| error.to_string())?;
            let still_there = |id: &LayerId| of_user.comp.and_then(|comp| session.project.comp(comp)).is_some_and(|comp| comp.layer(*id).is_some());
            if of_user.comp == own.comp && of_user.layers.iter().all(still_there) {
                session.state.selected_layers = of_user.layers;
            }
            Ok(true)
        });
        released.await.unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_reminder_comes_after_eight_changes_until_all_is_done() {
        let memory = Memory::default();
        let after = |count: usize| (0..count).map(|_| memory.reminder()).collect::<Vec<_>>();
        assert_eq!(after(8).last(), Some(&Some(NO_LIST)));
        memory.tasks_shown(&json!({"tasks": [{"title": "A", "state": "active"}]}));
        assert!(after(7).iter().all(Option::is_none));
        assert_eq!(memory.reminder(), Some(REMINDER));
        memory.tasks_shown(&json!({"tasks": [{"title": "A", "state": "done"}]}));
        assert!(after(20).iter().all(Option::is_none));
    }
}
