mod child;
pub mod join;
mod task;

use super::host::{SPEECH_MODEL_MISSING, StudioHost};
use super::stage;
use super::threads;
use super::turn::{StudioTurn, child_rules, rules};
use super::types::Parent;
use crate::ai::agent::Brain;
use crate::ai::provider::Message;
use crate::ai::requests::AiRequests;
use crate::ai::turn_log::{TurnEvent, TurnLog};
use child::{Child, Report};
use serde::Serialize;
use serde_json::{Value, json};
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Mutex, PoisonError};

pub const CHILD_EVENT: &str = "studio:child";
const MOST_PER_ANSWER: usize = 12;
const NOT_HERE: &str = "Subagenten kann nur der Haupt-Chat starten.";
const WORKING: &str = "Subagenten arbeiten";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum End {
    Done,
    Failed,
    Stopped,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Happening {
    Started { asked: Message },
    Ended { state: End, error: Option<String>, scenes: Vec<String>, seconds: f64 },
    #[serde(untagged)]
    Turn(TurnEvent),
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ChildEvent {
    pub parent: String,
    pub call: String,
    pub child: String,
    pub title: String,
    pub event: Happening,
}

pub struct Crew<'a> {
    brain: Brain,
    model: &'a str,
    requests: &'a AiRequests,
    tell: &'a (dyn Fn(ChildEvent) + Sync),
    hired: AtomicUsize,
    call: Mutex<String>,
}

impl<'a> Crew<'a> {
    pub fn new(brain: Brain, model: &'a str, requests: &'a AiRequests, tell: &'a (dyn Fn(ChildEvent) + Sync)) -> Self {
        Self { brain, model, requests, tell, hired: AtomicUsize::new(0), call: Mutex::default() }
    }

    pub fn calling(&self, id: &str) {
        *self.call.lock().unwrap_or_else(PoisonError::into_inner) = id.to_string();
    }

    pub async fn lead(&self, host: StudioHost<'_>, history: &[Message], log: &mut TurnLog<'_>) -> Result<(), String> {
        let turn = host.turn;
        let Some(parent) = threads::find(&host.root, &turn.thread)?.and_then(|meta| meta.parent) else {
            let host = StudioHost { crew: Some(self), ..host };
            return self.brain.answer(&rules(history, turn), &host, self.model, history, log).await;
        };
        let taken = host.read(|session| Ok(stage::used_names(&session.project))).await?;
        let _handing = HandOver { root: &host.root, child: &turn.thread, parent: &parent.thread, taken };
        self.brain.answer(&child_rules(history, turn), &host, self.model, history, log).await
    }

    fn turn_of(turn: &StudioTurn, thread: &str) -> StudioTurn {
        StudioTurn { thread: thread.to_string(), plan: false, ..turn.clone() }
    }
}

struct HandOver<'a> {
    root: &'a Path,
    child: &'a str,
    parent: &'a str,
    taken: Vec<String>,
}

impl Drop for HandOver<'_> {
    fn drop(&mut self) {
        stage::hand_over(self.root, self.child, self.parent, &self.taken);
    }
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<String, String> {
    let crew = host.crew.ok_or(NOT_HERE)?;
    let wanted = input.clone();
    let (tasks, taken) = host.read(move |session| Ok((task::all(session, &wanted)?, stage::used_names(&session.project)))).await?;
    let count = tasks.len();
    if crew.hired.load(Ordering::Relaxed) + count > MOST_PER_ANSWER {
        return Err(format!("Höchstens {MOST_PER_ANSWER} Subagenten je Antwort. Mach den Rest selbst."));
    }
    let parent = Parent { thread: host.turn.thread.clone(), call: crew.call.lock().unwrap_or_else(PoisonError::into_inner).clone() };
    let examples = tasks.iter().map(|task| task.example.as_deref().map(|name| stage::example(&host.root, &parent.thread, name, &taken)).transpose()).collect::<Result<Vec<_>, _>>()?;
    crew.hired.fetch_add(count, Ordering::Relaxed);
    let children = tasks.into_iter().zip(examples).map(|task| Child::hire(host, crew, &parent, task, &taken)).collect::<Result<Vec<_>, _>>()?;
    let ended = AtomicUsize::new(0);
    let show = |ended: usize| (host.report)(TurnEvent::Progress { text: format!("{WORKING}: {ended} von {count} fertig"), share: ended as f64 / count as f64 });
    show(0);
    let (ended, show) = (&ended, &show);
    let work = children.into_iter().map(|child| {
        Box::pin(async move {
            let report = child.work().await;
            show(ended.fetch_add(1, Ordering::Relaxed) + 1);
            report
        }) as join::Work<'_, Report>
    });
    let reports = join::all(work.collect()).await;
    if reports.iter().any(|report| report.needs_speech_model) {
        return Err(SPEECH_MODEL_MISSING.into());
    }
    Ok(json!({"results": reports}).to_string())
}

#[cfg(test)]
mod tests;
