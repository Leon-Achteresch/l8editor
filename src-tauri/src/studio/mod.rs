mod adapt;
#[cfg(test)]
mod answer_tests;
pub mod commands;
mod context;
pub mod crew;
pub mod dictation;
mod files;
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
pub mod space;
pub mod stage;
mod styles;
mod threads;
mod tools;
pub mod turn;
pub mod types;
mod versions;

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

#[derive(Clone, Default)]
pub struct Studio {
    turn: Arc<Mutex<()>>,
    seen: Arc<Mutex<Option<versions::Seen>>>,
    pub stage: Arc<stage::job::Stage>,
}

impl Studio {
    fn turn(&self) -> MutexGuard<'_, ()> {
        self.turn.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
