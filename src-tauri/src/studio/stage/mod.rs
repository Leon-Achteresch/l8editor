mod assets;
mod camera;
pub mod commands;
mod drafts;
pub(in crate::studio) mod fonts;
#[cfg(test)]
pub mod front;
mod guide;
pub mod job;
mod judge;
mod perform;
mod place;
mod preview;
pub mod protocol;
mod render;
mod scene;
mod store;
mod text;
mod tool;
pub mod types;

pub use drafts::{Example, example, hand_over};
pub use store::{layout_at, names as used_names};
pub use tool::{changes_project, run};

use super::Studio;
use tauri::{AppHandle, Emitter};

pub fn connected(app: &AppHandle) -> Studio {
    let (studio, app) = (Studio::default(), app.clone());
    studio.stage.connect(move |event, id| app.emit(event, id).map_err(|error| error.to_string()));
    studio
}
