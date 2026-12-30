mod captions;
mod check;
mod check_edges;
mod check_text;
pub mod cuts;
mod export;
mod graphic;
pub mod input;
mod list;
pub mod look;
mod rough_cut;
pub mod speech;
mod style;
mod takes;
mod tasks;
mod transcript;

pub use list::offered;

use super::crew;
use super::fonts;
use super::host::StudioHost;
use super::skills;
use super::stage;
use crate::ai::agent::ToolOutput;
use serde_json::Value;

pub const LOOK: &str = "look";
pub const SPACE: &str = "space";
pub const TRANSCRIPT: &str = "transcript";
pub const ROUGH_CUT: &str = "rough_cut";
pub const CAPTIONS: &str = "captions";
pub const ADD_GRAPHIC: &str = "add_graphic";
pub const CHECK_VIDEO: &str = "check_video";
pub const EXPORT_VIDEO: &str = "export_video";
pub const SAVE_STYLE: &str = "save_style";
pub const CODE_SCENE: &str = "code_scene";
pub const DELEGATE: &str = "delegate";
pub const SKILL: &str = "skill";
pub const FONT: &str = "font";
pub const TASKS: &str = "tasks";
pub const ASK_USER: &str = "ask_user";
pub const OWN_TOOLS: &[&str] = &[LOOK, SPACE, TRANSCRIPT, ROUGH_CUT, CAPTIONS, ADD_GRAPHIC, CHECK_VIDEO, EXPORT_VIDEO, SAVE_STYLE, CODE_SCENE, DELEGATE, SKILL, FONT, TASKS];
pub const READING_TOOLS: &[&str] = &[LOOK, SPACE, TRANSCRIPT, CHECK_VIDEO, CODE_SCENE, SKILL];

pub use tasks::check_questions;

pub async fn run(host: &StudioHost<'_>, name: &str, input: &Value) -> Result<ToolOutput, String> {
    match name {
        LOOK => look::run(host, input).await,
        SPACE => super::space::run(host, input).await,
        TRANSCRIPT => transcript::run(host, input).await,
        ROUGH_CUT => rough_cut::run(host, input).await,
        CAPTIONS => captions::run(host, input).await,
        ADD_GRAPHIC => graphic::run(host, input).await,
        CHECK_VIDEO => check::run(host, input).await,
        EXPORT_VIDEO => export::run(host, input).await,
        SAVE_STYLE => style::run(host, input).await,
        CODE_SCENE => stage::run(host, input).await,
        DELEGATE => crew::run(host, input).await.map(ToolOutput::from),
        SKILL => skills::tool::run(host, input).await.map(ToolOutput::from),
        FONT => fonts::run(host, input).await.map(ToolOutput::from),
        TASKS => tasks::run(input).map(ToolOutput::from),
        _ => Err(format!("Unbekanntes Werkzeug `{name}`")),
    }
}
