mod adapt;
#[cfg(test)]
mod answer_tests;
pub mod commands;
mod files;
pub mod host;
#[cfg(test)]
mod lab;
#[cfg(test)]
mod lab_run;
pub mod memory;
mod names;
mod projects;
mod prompt;
mod styles;
mod threads;
mod tools;
pub mod turn;
pub mod types;
mod versions;

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

#[derive(Clone, Default)]
pub struct Studio(Arc<Mutex<()>>);

impl Studio {
    fn turn(&self) -> MutexGuard<'_, ()> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
