pub mod desk;
mod engine;
pub mod marker;
mod question;

use super::crew::{ChildEvent, Crew};
use super::host::{StudioHost, read};
use super::memory::Memory;
use super::names::same_file;
use super::turn::{Place, StudioTurn};
use super::types::{ThreadMeta, Version};
use super::versions::NO_PROJECT;
use super::{Studio, files, threads, versions};
use crate::ai::agent::{AgentTurn, Brain, EngineTools, finished_turn};
use crate::ai::provider::Message;
use crate::ai::requests::{AiRequests, CANCELLED};
use crate::ai::turn_log::{TurnEvent, TurnLog};
use crate::confirm::{ConfirmRequest, Confirmations};
use crate::l8engine::Engine;
use crate::undo_run::{ANSWER_LABEL, UndoRun};
use desk::{PROJECT_BUSY, Seat};
use engine::BackEngine;
use marker::Marker;
use serde::Serialize;
use std::path::Path;

pub const BACKGROUND_EVENT: &str = "studio:background";
const INTERRUPTED: &str = "Der Auftrag wurde unterbrochen.";
const NOTHING_ASKED: &str = "Ungültige Anfrage";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum State {
    Opening,
    Running,
    Saving,
    Done,
    Failed,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct BackgroundEvent {
    pub thread: String,
    pub state: State,
    pub error: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Behind {
    pub asked: Message,
    pub version: Option<Version>,
    pub problem: Option<String>,
}

pub struct Office<'a> {
    pub main: &'a Engine,
    pub studio: &'a Studio,
    pub folder: &'a Path,
    pub requests: &'a AiRequests,
    pub confirmations: &'a Confirmations,
    pub announce: &'a (dyn Fn(&ConfirmRequest) -> Result<(), String> + Sync),
    pub tell: &'a (dyn Fn(ChildEvent) + Sync),
    pub show: &'a (dyn Fn(BackgroundEvent) + Sync),
    pub emit: &'a (dyn Fn(TurnEvent) + Sync),
}

fn is_fresh(root: &Path, project: &str) -> bool {
    let own = |thread: &ThreadMeta| thread.project.as_deref().is_some_and(|known| same_file(known, project));
    let has_versions = |thread: ThreadMeta| threads::folder(root, &thread.id).and_then(|folder| versions::list(&folder)).map_or(true, |versions| !versions.is_empty());
    !threads::all(root).into_iter().filter(own).any(has_versions)
}

impl Studio {
    pub fn sit_in_app(&self, folder: &Path, turn: &StudioTurn) -> Result<Seat, String> {
        let project = threads::find(&files::root(folder), &turn.thread)?.and_then(|meta| meta.project);
        self.desk.sit(&turn.thread, project.as_deref(), Place::App)
    }
}

impl Office<'_> {
    fn shows(&self, thread: &str, state: State, error: Option<String>) {
        (self.show)(BackgroundEvent { thread: thread.to_string(), state, error });
    }

    pub async fn answer(&self, id: &str, brain: impl Future<Output = Result<Brain, String>>, model: &str, turn: &StudioTurn, asked: Vec<Message>) -> Result<AgentTurn, String> {
        let root = files::root(self.folder);
        let project = threads::meta(&root, &turn.thread)?.project.ok_or(NO_PROJECT)?;
        let seat = self.studio.desk.sit(&turn.thread, Some(&project), Place::Background)?;
        if read(self.main, |session| Ok(session.path.clone())).await?.is_some_and(|open| same_file(&open, &project)) {
            return Err(PROJECT_BUSY.into());
        }
        let before = asked.len().checked_sub(1).ok_or(NOTHING_ASKED)?;
        let marker = Marker::set(&threads::folder(&root, &turn.thread)?, before)?;
        self.shows(&turn.thread, State::Opening, None);
        let mut back = None;
        let answered = self.work(id, brain, model, turn, asked, (&root, &project, &seat, &marker), &mut back).await;
        if let Some(back) = back {
            back.end().await;
        }
        if !self.studio.desk.is_closing() {
            marker.done();
        }
        let failed = match &answered {
            Ok(answered) => answered.error.clone().filter(|error| error != CANCELLED).or_else(|| answered.background.as_ref()?.problem.clone()),
            Err(error) => Some(error.clone()).filter(|error| error != CANCELLED),
        };
        self.shows(&turn.thread, if failed.is_some() { State::Failed } else { State::Done }, failed);
        answered
    }

    async fn work(&self, id: &str, brain: impl Future<Output = Result<Brain, String>>, model: &str, turn: &StudioTurn, mut asked: Vec<Message>, (root, project, seat, marker): (&Path, &str, &Seat, &Marker), place: &mut Option<BackEngine>) -> Result<AgentTurn, String> {
        let memory = Memory::after(asked.len() as u64);
        let mut log = TurnLog::new(self.emit);
        let mut started = false;
        let outcome = self.requests.run(id, async {
            let brain = brain.await?;
            let back: &BackEngine = place.insert(BackEngine::start(self.main).await?);
            seat.staff(&back.engine);
            back.open(project, is_fresh(root, project)).await?;
            if !turn.files.is_empty() {
                memory.keep_original(&back.engine, self.studio, root, &turn.thread).await?;
            }
            let media = back.import(project, &turn.files).await?;
            if let Some(question) = asked.last_mut() {
                let current = question.clone();
                *question = read(&back.engine, move |session| Ok(question::completed(session, current, media))).await?;
            }
            let tools = EngineTools { engine: &back.engine, confirmations: self.confirmations, announce: self.announce, changed: &|| {}, undo: Some(UndoRun::labelled(ANSWER_LABEL)) };
            let host = StudioHost::open(&tools, self.folder, (self.studio, &memory), turn, self.emit).await?;
            started = true;
            self.shows(&turn.thread, State::Running, None);
            Crew::new(brain, model, self.requests, self.tell).lead(host, &asked, &mut log).await
        });
        let outcome = outcome.await;
        let (Some(back), true, Some(question)) = (place.as_ref(), started, asked.last().cloned()) else { return Err(outcome.err().unwrap_or_else(|| INTERRUPTED.into())) };
        self.shows(&turn.thread, State::Saving, None);
        memory.settle(&back.engine).await;
        let turned = finished_turn(log, outcome, false);
        let end = asked.len() + turned.messages.len() + usize::from(turned.error.as_deref() == Some(CANCELLED));
        let (studio, engine, root, thread, marker) = (self.studio.clone(), back.engine.clone(), root.to_path_buf(), turn.thread.clone(), marker.clone());
        let save = move || {
            let kept = versions::settle(&engine, &root, &thread, end as u64, || studio.desk.is_closing())?;
            if kept.1.is_none() {
                marker.done();
            }
            Ok(kept)
        };
        let (desk, alone) = (self.studio.clone(), turn.thread.clone());
        let saved = tokio::task::spawn_blocking(move || desk.desk.save(|| desk.alone(&alone, save))).await;
        let (version, problem) = saved.map_err(|_| INTERRUPTED.to_string()).flatten().unwrap_or_else(|error| (None, Some(error)));
        Ok(AgentTurn { background: Some(Behind { asked: question, version, problem }), ..turned })
    }
}

#[cfg(test)]
mod tests;
