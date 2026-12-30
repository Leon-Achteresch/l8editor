pub mod commands;
mod consent;
pub mod file;
mod google;
mod tool;

pub use google::Google;
pub use tool::run;

use super::Studio;
use file::{Added, Font};
use l8engine_engine::{Event, Session};
use std::path::Path;

pub fn import(project: &Path, paths: &[String]) -> Result<Vec<Added>, String> {
    let fonts = paths.iter().map(|path| Font::open(path)).collect::<Result<Vec<_>, _>>()?;
    file::keep(project, &fonts, None)
}

pub fn show(session: &mut Session) {
    session.layer_cache.clear();
    session.events.push(Event::PurgeCaches);
}

#[cfg(test)]
mod tests;
