use super::versions::NOT_OPEN;
use super::crew::Crew;
use super::{Studio, files, threads, versions};
use super::adapt::{self, BATCH, LIST_FONTS};
use super::main_video::Shown;
use super::memory::{Memory, Pick};
use super::names::{same_file, same_name};
use super::tools::input::text;
use super::skills;
use super::stage;
use super::tools::{self, ADD_GRAPHIC, ASK_USER, CAPTIONS, CODE_SCENE, DELEGATE, EXPORT_VIDEO, OWN_TOOLS, ROUGH_CUT, TASKS, TRANSCRIPT};
use super::turn::{APPROVAL_TIME, Approval, Place, StudioTurn, may_child, reads_only};
use crate::agent_tools::{self, Tier};
use crate::ai::agent::{Asking, EngineTools, ToolHost, ToolOutput};
use crate::ai::answer_undo::reply;
use crate::ai::style_tool::COMPARE_STYLE_TOOL;
use crate::agent_wait::REPLACED;
use crate::ai::turn_log::TurnEvent;
use crate::l8engine::Engine;
use crate::reference::compare;
use l8engine_automation::Backend;
use l8engine_engine::Session;
use l8engine_engine::project::Project;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

const FIRST_LOOK: Duration = Duration::from_millis(1_500);
const NEXT_LOOK: Duration = Duration::from_millis(700);
const NO_SESSION: &str = "Keine lokale Engine-Sitzung";
const INTERRUPTED: &str = "Der Auftrag wurde unterbrochen.";
pub const UNANSWERED: &str = "Nicht ausgeführt: Die Rückfrage blieb neun Minuten unbeantwortet. Mach ohne diesen Schritt weiter und sag das am Ende.";
pub const PLAN_ONLY: &str = "Nicht ausgeführt: Der Nutzer will zuerst einen Plan. Das Bauen ist absichtlich aus und kein Fehler. Erlaubt sind jetzt nur lesende Werkzeuge, tasks und ask_user.";
pub const CHILD_ONLY: &str = "Nicht ausgeführt: Als Subagent darfst du nur ansehen und entwerfen. Das ist Absicht und kein Fehler. Beschreibe dem Haupt-Chat am Ende, was er damit tun soll.";
pub const OTHER_PROJECT: &str = "Das offene Projekt gehört nicht zu diesem Chat. Die Antwort ändert nichts mehr daran.";
pub const ONE_PROJECT: &str = "Das geht im KI-Studio nicht: Jeder Chat gehört zu genau einem Projekt. Arbeite im offenen Projekt weiter.";
pub const SPEECH_MODEL_MISSING: &str = "Das Sprachmodell fehlt noch. l8editor zeigt dem Nutzer bereits einen Knopf zum Laden. Beende diese Antwort jetzt mit einem kurzen Satz. Frag nicht selbst, lade nichts und umgehe es nicht: Nach dem Laden kommt die Bitte von allein wieder.";
pub const SAVES_ITSELF: &str = "Nicht nötig: Das Studio speichert am Ende dieser Antwort selbst. Arbeite weiter.";
const SPEECH_MODEL: &str = "speech.model.";
pub const NOT_SAVED: &str = "Das Projekt hat noch keinen Ordner. Der Nutzer muss es zuerst speichern.";
const SWITCHING: &[&str] = &["file.open", "file.openRecent", "file.openDemoProject", "file.newProject", "file.revert", "file.saveAs", "file.incrementAndSave", "file.quit", "file.closeProject", "templates.create"];

pub struct StudioHost<'a> {
    pub tools: &'a EngineTools<'a>,
    pub folder: PathBuf,
    pub root: PathBuf,
    pub studio: &'a Studio,
    pub turn: &'a StudioTurn,
    pub epoch: Option<u64>,
    pub memory: &'a Memory,
    pub report: &'a (dyn Fn(TurnEvent) + Sync),
    pub is_child: bool,
    pub crew: Option<&'a Crew<'a>>,
}

pub fn commands_of(name: &str, input: &Value) -> Vec<(String, Value)> {
    let own = agent_tools::command_of(input).map(|id| (id.to_string(), agent_tools::unpacked(input.get("params"))));
    let steps = |value: &Value| -> Vec<(String, Value)> {
        let steps = agent_tools::unpacked(value.get("steps"));
        steps.as_array().into_iter().flatten().flat_map(|step| commands_of("", step)).collect()
    };
    let tool = match name {
        "open_project" => Some(("file.open".to_string(), input.clone())),
        "save_project" => Some(("file.save".to_string(), input.clone())),
        _ => None,
    };
    let nested = own.iter().filter(|(id, _)| id == "engine.batch").flat_map(|(_, params)| steps(params)).collect::<Vec<_>>();
    tool.into_iter().chain(steps(input)).chain(nested).chain(own).collect()
}

fn leaves_project(name: &str, input: &Value, open: Option<&str>) -> bool {
    commands_of(name, input).iter().any(|(id, params)| {
        let elsewhere = || params.get("path").and_then(Value::as_str).is_some_and(|path| !open.is_some_and(|open| same_name(open, path)));
        SWITCHING.contains(&id.as_str()) || (id == "file.save" && elsewhere())
    })
}

pub async fn read<T: Send + 'static>(engine: &Engine, work: impl FnOnce(&mut Session) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    reply(engine.with(move |backend| work(backend.session().ok_or(NO_SESSION)?))?).await?
}

impl<'a> StudioHost<'a> {
    pub async fn open(tools: &'a EngineTools<'a>, config: &Path, (studio, memory): (&'a Studio, &'a Memory), turn: &'a StudioTurn, report: &'a (dyn Fn(TurnEvent) + Sync)) -> Result<Self, String> {
        let (shown, open) = read(tools.engine, |session| Ok((Shown::of(session), session.path.clone()))).await?;
        let root = files::root(config);
        let known = threads::find(&root, &turn.thread)?.unwrap_or_default();
        if known.project.is_some_and(|project| !open.is_some_and(|open| same_file(&project, &open))) {
            return Err(NOT_OPEN.into());
        }
        memory.starts(shown);
        Ok(Self { tools, folder: config.to_path_buf(), root, studio, turn, epoch: Some(shown.epoch), memory, report, is_child: known.parent.is_some(), crew: None })
    }

    pub fn engine(&self) -> &Engine {
        self.tools.engine
    }

    pub async fn read<T: Send + 'static>(&self, work: impl FnOnce(&mut Session) -> Result<T, String> + Send + 'static) -> Result<T, String> {
        let epoch = self.epoch;
        read(self.engine(), move |session| same_project(session, epoch).and_then(work)).await
    }

    async fn keep_original(&self) -> Result<(), String> {
        let keep = || async {
            let (engine, root, studio) = (self.engine().clone(), self.root.clone(), self.studio.clone());
            let (thread, asked) = (self.turn.thread.clone(), self.memory.asked);
            let kept = tokio::task::spawn_blocking(move || {
                studio.alone(&thread, || versions::prepare(&engine, &root, &thread, asked))
            });
            kept.await.map_err(|_| INTERRUPTED.to_string())?
        };
        self.memory.original.get_or_try_init(keep).await.map(|()| ())
    }

    pub async fn change<T: Send + 'static>(&self, work: impl FnOnce(&mut Backend) -> Result<T, String> + Send + 'static) -> Result<T, String> {
        agent_tools::may_change(self.engine(), Tier::Edit)?;
        self.keep_original().await?;
        let (undo, epoch) = (self.tools.undo.clone(), self.epoch);
        let work = move |backend: &mut Backend| {
            let before = backend.session().ok_or(NO_SESSION)?.project.clone();
            work(backend).inspect_err(|_| take_back(backend, &before))
        };
        let changed = reply(self.engine().with(move |backend| {
            same_project(backend.session().ok_or(NO_SESSION)?, epoch)?;
            match undo {
                Some(undo) => undo.join(backend, work),
                None => work(backend),
            }
        })?)
        .await?;
        (self.tools.changed)();
        changed
    }

    async fn watched<T>(&self, name: &str, work: impl Future<Output = T>) -> T {
        let mut work = std::pin::pin!(work);
        let mut pause = FIRST_LOOK;
        loop {
            tokio::select! {
                done = &mut work => return done,
                () = tokio::time::sleep(pause) => pause = NEXT_LOOK,
            }
            let share = self.read(|session| Ok(session.jobs().into_iter().find_map(|job| job.fraction.filter(|_| job.running))));
            tokio::select! {
                done = &mut work => return done,
                found = share => if let Ok(Some(share)) = found {
                    (self.report)(TurnEvent::Progress { text: activity(name).to_string(), share: share.clamp(0.0, 1.0) });
                },
            }
        }
    }

    pub async fn project_folder(&self) -> Result<PathBuf, String> {
        let path = self.read(|session| session.path.clone().ok_or_else(|| NOT_SAVED.to_string())).await?;
        Path::new(&path).parent().filter(|folder| folder.is_dir()).map(Path::to_path_buf).ok_or_else(|| super::versions::FOLDER_GONE.to_string())
    }

    pub async fn ask_first(&self, name: &str, input: &Value) -> Result<(), String> {
        self.tools.approve(name, input, &self.asking(false)).await
    }

    pub async fn ask_unless_auto(&self, name: &str, input: &Value) -> Result<(), String> {
        if self.turn.approval == Approval::Auto { Ok(()) } else { self.ask_first(name, input).await }
    }

    async fn stays_in_project(&self, name: &str, input: &Value) -> Result<bool, String> {
        let (name, input) = (name.to_string(), input.clone());
        self.read(move |session| Ok(agent_tools::stays_in_project(session, &name, &input))).await
    }

    fn asking(&self, approved: bool) -> Asking {
        Asking { patience: APPROVAL_TIME, unanswered: UNANSWERED, approved, epoch: self.epoch }
    }
}

fn same_project(session: &mut Session, epoch: Option<u64>) -> Result<&mut Session, String> {
    if epoch.is_some_and(|known| known != session.script_ui.project_epoch) { Err(OTHER_PROJECT.into()) } else { Ok(session) }
}

fn take_back(backend: &mut Backend, before: &Arc<Project>) {
    let Some(session) = backend.session() else { return };
    while !Arc::ptr_eq(&session.project, before) && session.undo() {}
    if !Arc::ptr_eq(&session.project, before) {
        let _ = session.edit("Zurücknehmen", None, |project, _| {
            *project = Project::clone(before);
            Ok(())
        });
    }
}

fn activity(name: &str) -> &'static str {
    match name {
        EXPORT_VIDEO => "Video wird exportiert",
        TRANSCRIPT | CAPTIONS => "Sprache wird erkannt",
        _ => "Wird verarbeitet",
    }
}

impl ToolHost for StudioHost<'_> {
    async fn run(&self, name: &str, input: &Value) -> Result<ToolOutput, String> {
        let (open, before, mark) = self.read(|session| Ok((session.path.clone(), Pick::of(session), Shown::of(session)))).await?;
        if name != TASKS && (self.memory.has_ended() || changes_speech_model(name, input)) {
            self.memory.end();
            return Err(SPEECH_MODEL_MISSING.into());
        }
        let result = self.perform(name, input, open).await.map_err(|error| if error == REPLACED { OTHER_PROJECT.into() } else { error });
        if name == TASKS && result.is_ok() {
            self.memory.tasks_shown(input);
        }
        if result.as_ref().is_err_and(|error| error == SPEECH_MODEL_MISSING) {
            self.memory.end();
        }
        if !changes(name, input) {
            return result;
        }
        if let Ok((after, moved)) = self.read(|session| Ok((Pick::of(session), Shown::of(session)))).await {
            self.memory.picked(&before, after);
            self.memory.moved(mark, moved);
        }
        let mut output = result?;
        output.text.push_str(self.memory.reminder().unwrap_or_default());
        Ok(output)
    }

    async fn context(&self) -> Option<String> {
        let parts = [self.tools.context().await, skills::tool::section(&self.root)];
        Some(parts.into_iter().flatten().collect::<Vec<_>>().join("\n\n")).filter(|text| !text.is_empty())
    }

    fn calling(&self, id: &str) {
        if let Some(crew) = self.crew {
            crew.calling(id);
        }
    }

    async fn check_card(&self, name: &str, input: &Value) -> Result<(), String> {
        if name == ASK_USER { tools::check_questions(input) } else { Err(format!("Unbekanntes Werkzeug `{name}`")) }
    }
}

fn changes(name: &str, input: &Value) -> bool {
    if name == CODE_SCENE {
        return stage::changes_project(input);
    }
    [ROUGH_CUT, CAPTIONS, ADD_GRAPHIC].contains(&name) || agent_tools::tier(name, input).is_ok_and(|tier| tier != Tier::Read)
}

fn changes_speech_model(name: &str, input: &Value) -> bool {
    commands_of(name, input).iter().any(|(id, _)| id.starts_with(SPEECH_MODEL))
}

impl StudioHost<'_> {
    async fn perform(&self, name: &str, input: &Value, open: Option<String>) -> Result<ToolOutput, String> {
        if self.is_child && !may_child(name, input) {
            return Err(CHILD_ONLY.into());
        }
        if self.turn.plan && !(name == COMPARE_STYLE_TOOL || (reads_only(name) && (OWN_TOOLS.contains(&name) || agent_tools::tier(name, input)? == Tier::Read))) {
            return Err(PLAN_ONLY.into());
        }
        if self.turn.plan && name == CODE_SCENE && stage::changes_project(input) {
            return Err(PLAN_ONLY.into());
        }
        if name == CODE_SCENE || name == DELEGATE {
            return tools::run(self, name, input).await;
        }
        if OWN_TOOLS.contains(&name) {
            return self.watched(name, tools::run(self, name, input)).await;
        }
        if name == COMPARE_STYLE_TOOL {
            return compare::run(self.engine(), &self.folder, input).await;
        }
        agent_tools::check_known(name, input)?;
        if leaves_project(name, input, open.as_deref()) {
            return Err(ONE_PROJECT.into());
        }
        if self.turn.place == Place::Background && commands_of(name, input).iter().any(|(id, _)| id == "file.save") {
            return Err(SAVES_ITSELF.into());
        }
        if let Some(steps) = adapt::steps_in(name, input) {
            return self.run_engine(BATCH, &adapt::batch(&steps)).await;
        }
        let output = self.run_engine(name, input).await?;
        let names = Some(&output.text).filter(|_| name == LIST_FONTS && text(input, "query").is_none()).and_then(|text| adapt::font_names(text));
        Ok(names.map_or(output, ToolOutput::from))
    }

    async fn run_engine(&self, name: &str, input: &Value) -> Result<ToolOutput, String> {
        if changes(name, input) {
            self.keep_original().await?;
        }
        let approved = self.turn.approval == Approval::Auto && agent_tools::tier(name, input)? == Tier::Confirm && self.stays_in_project(name, input).await?;
        self.watched(name, self.tools.run_asking(name, input, &self.asking(approved))).await
    }
}

#[cfg(test)]
#[path = "host_tests.rs"]
mod tests;
