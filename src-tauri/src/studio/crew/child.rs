use super::task::Task;
use super::{ChildEvent, Crew, End, Happening};
use crate::ai::agent::finished_turn;
use crate::ai::provider::{Block, Message, Role};
use crate::ai::requests::CANCELLED;
use crate::ai::turn_log::{TurnEvent, TurnLog, answered};
use crate::studio::host::StudioHost;
use crate::studio::stage::Example;
use crate::studio::memory::Memory;
use crate::studio::turn::{StudioTurn, child_rules};
use crate::studio::types::{Parent, Talk, Thread, ThreadMeta};
use crate::studio::{context, files, stage, threads};
use serde::Serialize;
use serde_json::{Value, json};
use std::pin::Pin;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

const MOST_RESULT_CHARS: usize = 4_000;
const TIME: Duration = Duration::from_secs(50 * 60);
const TOO_LONG: &str = "Der Subagent hat nach 50 Minuten noch gearbeitet und wurde beendet.";
const NOT_SAVED: &str = "Ein Subagent ließ sich nicht speichern";

#[derive(Debug, Serialize)]
pub struct Report {
    child: String,
    title: String,
    state: End,
    text: String,
    scenes: Vec<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    renamed: Vec<String>,
    seconds: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
    #[serde(skip)]
    pub needs_speech_model: bool,
}

pub struct Child<'a> {
    host: &'a StudioHost<'a>,
    crew: &'a Crew<'a>,
    parent: Parent,
    meta: ThreadMeta,
    asked: Vec<Message>,
    local: bool,
    said: Mutex<Vec<Message>>,
    taken: Vec<String>,
    started: Instant,
    open: bool,
}

fn first_message(task: &Task, example: Option<String>) -> Message {
    let context = (!task.media.is_empty()).then(|| context::of_media(&task.media));
    let text = [Some(task.task.clone()), example].into_iter().flatten().collect::<Vec<_>>().join("\n\n");
    Message { role: Role::User, content: context.into_iter().chain([text]).map(|text| Block::Text { text }).collect() }
}

fn last_words(messages: &[Message]) -> String {
    let texts = messages.iter().rev().filter(|message| message.role == Role::Assistant).map(|message| {
        let parts = message.content.iter().filter_map(|block| if let Block::Text { text } = block { Some(text.trim()) } else { None });
        parts.filter(|text| !text.is_empty()).collect::<Vec<_>>().join("\n")
    });
    texts.into_iter().find(|text| !text.is_empty()).unwrap_or_default().chars().take(MOST_RESULT_CHARS).collect()
}

impl<'a> Child<'a> {
    pub fn hire(host: &'a StudioHost<'a>, crew: &'a Crew<'a>, parent: &Parent, (task, example): (Task, Option<Example>), taken: &[String]) -> Result<Self, String> {
        let (id, now) = (files::new_id()?, files::now());
        let example = example.map(|example| example.lend(&host.root, &id)).transpose()?;
        let main = threads::load(&host.root, &parent.thread)?;
        let meta = ThreadMeta { id, project: main.meta.project, title: task.title.clone(), created_at: now, updated_at: now, parent: Some(parent.clone()), ..ThreadMeta::default() };
        let child = Self {
            host,
            crew,
            parent: parent.clone(),
            meta,
            asked: vec![first_message(&task, example)],
            local: main.transcript.local,
            said: Mutex::default(),
            taken: taken.to_vec(),
            started: Instant::now(),
            open: true,
        };
        threads::save(&host.root, Thread { meta: child.meta.clone(), transcript: Talk { messages: child.asked.clone(), local: child.local, ..Talk::default() }, ..Thread::default() })?;
        child.tell(Happening::Started { asked: child.asked[0].clone() });
        Ok(child)
    }

    fn tell(&self, event: Happening) {
        let Parent { thread, call } = self.parent.clone();
        (self.crew.tell)(ChildEvent { parent: thread, call, child: self.meta.id.clone(), title: self.meta.title.clone(), event });
    }

    fn save(&self, said: Vec<Message>, pending_results: Vec<Block>, answers: Vec<Value>) -> Result<(), String> {
        let transcript = Talk { messages: self.asked.iter().cloned().chain(said).collect(), pending_results, local: self.local };
        let root = &self.host.root;
        self.host.studio.alone(&self.meta.id, || {
            let Some(known) = threads::find(root, &self.meta.id)? else { return Ok(()) };
            threads::save(root, Thread { meta: ThreadMeta { updated_at: files::now(), ..known }, transcript, answers, ..Thread::default() })
        })
    }

    fn heard(&self, event: TurnEvent) {
        let mut said = self.said.lock().unwrap_or_else(PoisonError::into_inner);
        match &event {
            TurnEvent::Message { message } => said.push(message.clone()),
            TurnEvent::Result { result } => {
                answered(&mut said, result.clone());
                if let Err(error) = self.save(said.clone(), Vec::new(), Vec::new()) {
                    eprintln!("{NOT_SAVED}: {error}");
                }
            }
            _ => {}
        }
        drop(said);
        self.tell(Happening::Turn(event));
    }

    pub async fn work(mut self) -> Report {
        let turn = Crew::turn_of(self.host.turn, &self.meta.id);
        let memory = Memory::beside(self.host.memory);
        let (messages, pending, outcome) = {
            let hear = |event| self.heard(event);
            let mut log = TurnLog::new(&hear);
            let outcome = self.crew.requests.run(&self.meta.id, answer(&self, &turn, &memory, &hear, &mut log)).await;
            let turn = finished_turn(log, outcome, false);
            (turn.messages, turn.pending_results, turn.error)
        };
        self.open = false;
        Report { needs_speech_model: memory.has_ended(), ..self.settle(messages, pending, outcome) }
    }

    fn settle(&self, messages: Vec<Message>, pending: Vec<Block>, error: Option<String>) -> Report {
        let state = match error.as_deref() {
            None => End::Done,
            Some(CANCELLED) => End::Stopped,
            Some(_) => End::Failed,
        };
        let (text, seconds) = (last_words(&messages), (self.started.elapsed().as_secs_f64() * 10.0).round() / 10.0);
        let mut entry = json!({"end": self.asked.len() + messages.len(), "startedAt": self.meta.created_at, "workedUntil": null, "finishedAt": files::now(), "from": 0});
        if let Some(recipient) = &self.host.turn.recipient {
            entry["recipient"] = json!(recipient);
        }
        let root = &self.host.root;
        let saved = self.save(messages, pending, vec![entry]);
        let handed = stage::hand_over(root, &self.meta.id, &self.parent.thread, &self.taken);
        let error = error.filter(|_| state != End::Stopped).or(saved.err());
        let scenes: Vec<String> = handed.iter().map(|scene| scene.name.clone()).collect();
        let renamed = handed.iter().filter(|scene| scene.name != scene.given).map(|scene| format!("„{}“ heißt bei dir „{}“, weil es den Namen schon gab.", scene.given, scene.name)).collect();
        self.tell(Happening::Ended { state, error: error.clone(), scenes: scenes.clone(), seconds });
        Report { child: self.meta.id.clone(), title: self.meta.title.clone(), state, text, scenes, renamed, seconds, error, needs_speech_model: false }
    }
}

impl Drop for Child<'_> {
    fn drop(&mut self) {
        if !self.open {
            return;
        }
        let quiet = |_| {};
        let mut log = TurnLog::new(&quiet);
        log.messages = std::mem::take(&mut *self.said.lock().unwrap_or_else(PoisonError::into_inner));
        let turn = finished_turn(log, Err(CANCELLED.into()), false);
        self.settle(turn.messages, turn.pending_results, turn.error);
    }
}

fn answer<'b>(child: &'b Child<'_>, turn: &'b StudioTurn, memory: &'b Memory, hear: &'b (dyn Fn(TurnEvent) + Sync), log: &'b mut TurnLog<'_>) -> Pin<Box<dyn Future<Output = Result<(), String>> + Send + 'b>> {
    Box::pin(async move {
        let Child { host, crew, asked, .. } = child;
        let beside = StudioHost { tools: host.tools, folder: host.folder.clone(), root: host.root.clone(), studio: host.studio, turn, epoch: host.epoch, memory, report: hear, is_child: true, crew: None };
        let rules = child_rules(asked, turn);
        let answered = crew.brain.answer(&rules, &beside, crew.model, asked, log);
        tokio::time::timeout(TIME, answered).await.unwrap_or_else(|_| Err(TOO_LONG.into()))
    })
}
