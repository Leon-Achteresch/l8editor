mod adapt;
pub mod background;
#[cfg(test)]
mod answer_tests;
pub mod commands;
mod consent;
mod context;
pub mod crew;
pub mod dictation;
mod files;
pub mod fonts;
pub mod host;
#[cfg(test)]
mod lab;
#[cfg(test)]
mod lab_run;
mod main_video;
mod media_check;
pub mod memory;
mod names;
mod projects;
mod prompt;
mod net;
mod search;
pub mod skills;
pub mod space;
pub mod stage;
mod styles;
mod threads;
mod tools;
pub mod turn;
pub mod types;
mod versions;

use crate::l8engine::Engine;
use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

#[derive(Clone, Default)]
pub struct Studio {
    turns: Arc<Mutex<HashMap<String, Arc<Mutex<()>>>>>,
    pub desk: background::desk::Desk,
    pub skills: Arc<skills::Shelf>,
    pub fonts: Arc<fonts::Google>,
    seen: Arc<Mutex<Option<versions::Seen>>>,
    pub stage: Arc<stage::job::Stage>,
}

impl Studio {
    pub fn alone<T>(&self, key: &str, work: impl FnOnce() -> T) -> T {
        let turn = self.turns.lock().unwrap_or_else(PoisonError::into_inner).entry(key.to_string()).or_default().clone();
        let _turn = turn.lock().unwrap_or_else(PoisonError::into_inner);
        work()
    }

    pub fn guard(&self, engine: &Engine) -> Result<(), String> {
        let desk = self.desk.clone();
        engine.post(move |backend| {
            if let Some(session) = backend.session() {
                session.project_guard = Some(Arc::new(move |path| desk.check(path)));
            }
        })
    }
}
