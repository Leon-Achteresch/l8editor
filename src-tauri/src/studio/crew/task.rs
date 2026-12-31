use crate::studio::context::{Medium, medium};
use crate::studio::tools::input::{item, list, text};
use l8engine_engine::Session;
use serde_json::Value;

pub const MOST_TASKS: usize = 4;
const MOST_TITLE_CHARS: usize = 60;
const MOST_TASK_CHARS: usize = 8_000;
const MOST_MEDIA: usize = 24;
const NEEDS_TASKS: &str = "delegate braucht tasks mit einer bis vier Aufgaben.";
const NEEDS_BOTH: &str = "Jede Aufgabe braucht title (kurzer Name) und task (der vollständige Auftrag). Der Subagent sieht dein Gespräch nicht.";

#[derive(Clone, Debug, PartialEq)]
pub struct Task {
    pub title: String,
    pub task: String,
    pub media: Vec<Medium>,
    pub example: Option<String>,
}

fn read(session: &Session, input: &Value) -> Result<Task, String> {
    let (Some(title), Some(task)) = (text(input, "title"), text(input, "task")) else { return Err(NEEDS_BOTH.into()) };
    if task.chars().count() > MOST_TASK_CHARS {
        return Err(format!("task ist zu lang, höchstens {MOST_TASK_CHARS} Zeichen."));
    }
    let media = list(input, "media");
    if media.len() > MOST_MEDIA {
        return Err(format!("media: höchstens {MOST_MEDIA} Medien je Aufgabe."));
    }
    let media = media.iter().map(|wanted| item(session, wanted).map(medium)).collect::<Result<_, _>>()?;
    Ok(Task { title: title.chars().take(MOST_TITLE_CHARS).collect(), task: task.to_string(), media, example: text(input, "example").map(str::to_string) })
}

pub fn all(session: &Session, input: &Value) -> Result<Vec<Task>, String> {
    let tasks = list(input, "tasks");
    if !(1..=MOST_TASKS).contains(&tasks.len()) {
        return Err(NEEDS_TASKS.into());
    }
    tasks.iter().map(|task| read(session, task)).collect()
}
