use super::*;
use crate::ai::chat_tools::DRAFT_ISSUE_TOOL;
use crate::ai::profiles::CLAUDE_CODE_PROFILE;
use crate::ai::provider::{Role, StopReason};
use crate::undo_run::UndoStep;
use serde_json::json;
use std::collections::VecDeque;
use std::path::Path;
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

struct Recorded {
    replies: VecDeque<Vec<Block>>,
    requests: Vec<ChatRequest>,
}

impl Recorded {
    fn new(replies: Vec<Vec<Block>>) -> Self {
        Self { replies: replies.into(), requests: Vec::new() }
    }
}

impl Model for Recorded {
    async fn respond(&mut self, request: &ChatRequest, mut on_event: impl FnMut(StreamEvent) + Send) -> Result<ChatResponse, String> {
        self.requests.push(request.clone());
        let content = self.replies.pop_front().ok_or("Keine Aufnahme mehr")?;
        for block in &content {
            if let Block::Text { text } = block {
                on_event(StreamEvent::Text { text: text.clone() });
            }
        }
        let stop_reason = if content.iter().any(|block| matches!(block, Block::ToolUse { .. })) {
            StopReason::ToolUse
        } else {
            StopReason::EndTurn
        };
        Ok(ChatResponse { content, stop_reason })
    }
}

struct Repeating(&'static str, Value);

impl Model for Repeating {
    async fn respond(&mut self, _: &ChatRequest, _: impl FnMut(StreamEvent) + Send) -> Result<ChatResponse, String> {
        Ok(ChatResponse { content: vec![use_tool("again", self.0, self.1.clone())], stop_reason: StopReason::ToolUse })
    }
}

#[derive(Default)]
struct Calls(Mutex<Vec<String>>);

impl ToolHost for Calls {
    async fn run(&self, name: &str, _: &Value) -> Result<ToolOutput, String> {
        self.0.lock().unwrap().push(name.to_string());
        Ok(format!("{{\"ran\":\"{name}\"}}").into())
    }
}

async fn turn_of(model: &mut impl Model, host: &impl ToolHost, name: &str, history: Vec<Message>) -> Result<AgentTurn, String> {
    let mut log = TurnLog::new(&|_| {});
    let outcome = run_turn(model, host, name, &history, &mut log).await;
    let turn = finished_turn(log, outcome, false);
    turn.error.clone().map_or(Ok(turn), Err)
}

fn text(text: &str) -> Block {
    Block::Text { text: text.into() }
}

fn use_tool(id: &str, name: &str, input: Value) -> Block {
    Block::ToolUse { id: id.into(), name: name.into(), input }
}

#[test]
fn a_saved_claude_code_choice_starts_nothing_while_the_profile_is_hidden() {
    if CLAUDE_CODE_PROFILE {
        return;
    }
    let saved: ProfileId = serde_json::from_value(json!("claude")).unwrap();
    let refused = saved.cli().unwrap_err();
    assert_eq!(block_on(Receiver::of(saved)).err(), Some(refused.clone()));
    assert_eq!(block_on(crate::ai::chat::ai_models(saved)), Err(refused.clone()));
    assert_eq!(block_on(cli::status::ai_cli_status(saved)), Err(refused));
}

fn user(text_content: &str) -> Vec<Message> {
    vec![Message { role: Role::User, content: vec![text(text_content)] }]
}

fn results(message: &Message) -> Vec<(String, bool)> {
    message
        .content
        .iter()
        .filter_map(|block| match block {
            Block::ToolResult { content, is_error, .. } => Some((content.clone(), *is_error)),
            _ => None,
        })
        .collect()
}

fn block_on<T>(future: impl Future<Output = T>) -> T {
    tauri::async_runtime::block_on(future)
}

#[test]
fn tool_results_go_back_to_the_model_until_it_answers() {
    let mut model = Recorded::new(vec![
        vec![text("Ich schaue nach."), use_tool("a", "get_project", json!({})), use_tool("b", "execute_command", json!({}))],
        vec![text("Fertig.")],
    ]);
    let host = Calls::default();
    let turn = block_on(turn_of(&mut model, &host, "m", user("Was ist offen?"))).unwrap();

    assert_eq!(*host.0.lock().unwrap(), ["get_project"]);
    assert_eq!(turn.messages.len(), 3);
    assert_eq!(turn.messages[1].role, Role::User);
    let answered = results(&turn.messages[1]);
    assert_eq!(answered[0], ("{\"ran\":\"get_project\"}".to_string(), false));
    assert!(answered[1].1 && answered[1].0.contains("execute_command"));
    assert_eq!(turn.messages[2].content, vec![text("Fertig.")]);
    assert!(turn.pending_results.is_empty());

    let request = &model.requests[0];
    let names: Vec<&str> = request.tools.iter().map(|tool| tool.name.as_str()).collect();
    assert!(names.contains(&"command_batch") && names.contains(&DRAFT_ISSUE_TOOL));
    assert!(!names.contains(&"execute_command") && !names.contains(&"batch") && !names.contains(&"list_commands"));
    assert!(request.system.as_deref().is_some_and(|system| system.contains("draft_issue")));
    assert_eq!(model.requests[1].messages.len(), 3);
}

#[test]
fn a_draft_stops_the_answer_and_returns_its_siblings_results() {
    let draft = json!({"kind": "bug", "title": "Timeline: Zoom", "body": "Zoom springt."});
    let mut model = Recorded::new(vec![vec![
        use_tool("a", "get_project", json!({})),
        use_tool("d", DRAFT_ISSUE_TOOL, draft),
    ]]);
    let host = Calls::default();
    let turn = block_on(turn_of(&mut model, &host, "m", user("Zoom spinnt"))).unwrap();

    assert_eq!(turn.messages.len(), 1);
    assert_eq!(turn.messages[0].role, Role::Assistant);
    assert_eq!(turn.pending_results.len(), 1);
    assert!(matches!(&turn.pending_results[0], Block::ToolResult { tool_use_id, is_error: false, .. } if tool_use_id == "a"));
    assert_eq!(model.requests.len(), 1);
}

#[test]
fn term_questions_are_answered_from_the_glossary_without_the_engine() {
    let mut model = Recorded::new(vec![
        vec![use_tool("a", "explain_term", json!({"term": "Easing"})), use_tool("b", "explain_term", json!({"term": "Quatschbegriff"}))],
        vec![text("Easing heißt: sanft starten und stoppen.")],
    ]);
    let host = Calls::default();
    let turn = block_on(turn_of(&mut model, &host, "m", user("Was ist Easing?"))).unwrap();

    assert!(host.0.lock().unwrap().is_empty());
    let answered = results(&turn.messages[1]);
    assert!(!answered[0].1 && answered[0].0.contains("Canva"));
    assert!(answered[1].1 && answered[1].0.contains("quatschbegriff"));
    assert!(model.requests[0].tools.iter().any(|tool| tool.name == "explain_term"));
}

#[test]
fn an_answer_stops_after_the_step_limit_without_running_more_tools() {
    let host = Calls::default();
    let turn = block_on(turn_of(&mut Repeating("get_project", json!({})), &host, "m", user("Los"))).unwrap();

    assert_eq!(host.0.lock().unwrap().len(), MAX_STEPS - 1);
    assert_eq!(turn.messages.len(), 2 * MAX_STEPS - 1);
    let ids: Vec<String> = turn.messages.iter().flat_map(|message| &message.content).filter_map(tool_use).map(|(id, _, _)| id).collect();
    assert_eq!(ids.iter().collect::<HashSet<_>>().len(), MAX_STEPS);
    let open = ids.last().cloned().unwrap();
    assert_eq!(turn.pending_results, vec![Block::ToolResult { tool_use_id: open, content: STEP_LIMIT.into(), is_error: true, image: None }]);
}

fn saved_engine(folder: &Path) -> Engine {
    let engine = Engine::start().unwrap();
    let path = folder.join("project.ecproj");
    engine.call("file.saveAs".into(), json!({"path": path.to_string_lossy()})).unwrap();
    engine
}

fn read(engine: &Engine, name: &str, args: Value) -> Value {
    match engine.tool(name.into(), args).unwrap() {
        Reply::Json(value) => value,
        Reply::Image { info, .. } => info,
    }
}

fn comps(engine: &Engine) -> usize {
    read(engine, "get_project", json!({}))["items"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|item| item["type"] == "Composition")
        .count()
}

fn title_animation() -> Vec<Vec<Block>> {
    vec![
        vec![use_tool("1", "command_run", json!({"id": "comp.new", "params": {"name": "Titel", "width": 1280, "height": 720, "frameRate": 30, "duration": 4}}))],
        vec![use_tool("2", "command_run", json!({"id": "layer.newText", "params": {"text": "Hallo", "size": 96}}))],
        vec![use_tool("3", "add_keyframe", json!({"layer": "#1", "path": "transform/opacity", "keys": [{"time": 0, "value": 0}, {"time": 1, "value": 100}]}))],
        vec![text("Titel mit Einblendung angelegt.")],
    ]
}

fn answer_undo() -> Option<UndoRun> {
    Some(UndoRun::labelled(ANSWER_LABEL))
}

fn step_of(engine: &Engine, undo: &Option<UndoRun>) -> Option<UndoStep> {
    let undo = undo.clone().unwrap();
    engine.with(move |backend| backend.session().and_then(|session| undo.only_step(session))).unwrap().recv().unwrap()
}

fn decline(_: &crate::confirm::ConfirmRequest) -> Result<(), String> {
    Err("Kein Fenster".into())
}

fn counter(changes: &AtomicUsize) -> impl Fn() + Sync + '_ {
    move || {
        changes.fetch_add(1, Ordering::Relaxed);
    }
}

#[test]
fn the_agent_builds_an_animated_title_that_one_undo_removes() {
    let folder = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    let confirmations = Confirmations::default();
    let changes = AtomicUsize::new(0);
    let changed = counter(&changes);
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &changed, undo: answer_undo() };
    let mut model = Recorded::new(title_animation());

    let turn = block_on(turn_of(&mut model, &host, "m", user("Mach einen eingeblendeten Titel"))).unwrap();
    let step = step_of(&engine, &host.undo);

    let errors: Vec<_> = turn.messages.iter().flat_map(results).filter(|(_, error)| *error).collect();
    assert!(errors.is_empty(), "{errors:?}");
    assert_eq!(changes.load(Ordering::Relaxed), 3);
    assert_eq!(comps(&engine), 1);
    let comp = read(&engine, "get_comp", json!({}));
    assert_eq!(comp["layers"].as_array().unwrap().len(), 1);
    let opacity = read(&engine, "get_property", json!({"layer": "#1", "path": "transform/opacity"}));
    assert_eq!(opacity["keys"].as_array().map(Vec::len), Some(2), "{opacity}");

    let steps = AnswerSteps::default();
    steps.remember("answer", step.unwrap());
    read(&engine, "set_property", json!({"layer": "#1", "path": "transform/rotation", "value": 10}));
    assert_eq!(block_on(steps.undo(&engine, "answer")), Err(crate::ai::answer_undo::NOT_ON_TOP.to_string()));
    assert_eq!(comps(&engine), 1);
    read(&engine, "undo", json!({}));
    let undone = || block_on(steps.undone(&engine)).unwrap().get("answer").copied();
    assert_eq!(undone(), Some(false));
    assert_eq!(block_on(steps.undo(&engine, "answer")), Ok(()));
    assert_eq!((comps(&engine), undone()), (0, Some(true)));
    assert!(block_on(steps.undo(&engine, "answer")).is_err());
    engine.call("edit.redo".into(), json!({})).unwrap();
    assert_eq!((comps(&engine), undone()), (1, Some(false)));
    engine.call("comp.new".into(), json!({"width": 64, "height": 36})).unwrap();
    engine.call("edit.undo".into(), json!({})).unwrap();
    engine.call("edit.undo".into(), json!({})).unwrap();
    engine.call("comp.new".into(), json!({"width": 64, "height": 36})).unwrap();
    assert_eq!(undone(), Some(true));
}

struct Stalling {
    inner: Recorded,
}

impl Model for Stalling {
    async fn respond(&mut self, request: &ChatRequest, mut on_event: impl FnMut(StreamEvent) + Send) -> Result<ChatResponse, String> {
        if self.inner.replies.len() == 2 {
            std::future::pending::<()>().await;
        }
        self.inner.respond(request, &mut on_event).await
    }
}

#[test]
fn a_cancelled_answer_leaves_one_undoable_step() {
    let folder = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    let confirmations = Confirmations::default();
    let changes = AtomicUsize::new(0);
    let changed = counter(&changes);
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &changed, undo: answer_undo() };
    let mut model = Stalling { inner: Recorded::new(title_animation()) };
    let requests = AiRequests::default();

    let cancelled = block_on(async {
        let answer = requests.run("turn", turn_of(&mut model, &host, "m", user("Titel")));
        let cancel = async {
            while changes.load(Ordering::Relaxed) < 2 {
                tokio::task::yield_now().await;
            }
            assert!(requests.cancel("turn"));
        };
        tokio::join!(answer, cancel).0
    });

    assert_eq!(cancelled, Err(crate::ai::requests::CANCELLED.to_string()));
    assert_eq!(read(&engine, "get_comp", json!({}))["layers"].as_array().unwrap().len(), 1);
    read(&engine, "undo", json!({}));
    assert_eq!(comps(&engine), 0);
}

#[test]
fn tools_that_need_a_confirmation_are_declined_without_an_answer() {
    let folder = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    let confirmations = Confirmations::default();
    let changes = AtomicUsize::new(0);
    let changed = counter(&changes);
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &changed, undo: answer_undo() };

    let result = block_on(host.run("command_run", &json!({"id": "file.save"})));

    assert_eq!(result, Err(DECLINED.to_string()));
    assert_eq!(changes.load(Ordering::Relaxed), 0);
}

#[test]
fn the_state_of_several_answers_follows_the_history() {
    let engine = Engine::start().unwrap();
    let confirmations = Confirmations::default();
    let steps = AnswerSteps::default();
    let small = json!({"width": 64, "height": 36});
    let answer = |id: &str| {
        let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: answer_undo() };
        block_on(host.run("command_run", &json!({"id": "comp.new", "params": small}))).unwrap();
        steps.mark_replaced(&host.undo.as_ref().unwrap().begun());
        steps.remember(id, step_of(&engine, &host.undo).unwrap());
    };
    let states = || {
        let undone = block_on(steps.undone(&engine)).unwrap();
        ["a", "b", "c"].map(|id| undone.get(id).copied())
    };
    answer("a");
    answer("b");
    assert_eq!(states(), [Some(false), Some(false), None]);
    engine.call("edit.undo".into(), json!({})).unwrap();
    engine.call("edit.undo".into(), json!({})).unwrap();
    assert_eq!(states(), [Some(true), Some(true), None]);
    engine.call("edit.redo".into(), json!({})).unwrap();
    assert_eq!(states(), [Some(false), Some(true), None]);
    engine.call("edit.undo".into(), json!({})).unwrap();
    answer("c");
    assert_eq!(states(), [Some(true), Some(true), Some(false)]);
    assert!(block_on(steps.undo(&engine, "a")).is_err());
}

#[test]
fn a_question_nobody_answers_is_not_called_a_refusal_and_a_hopeless_one_is_never_asked() {
    let folder = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    let asked = AtomicUsize::new(0);
    let confirmations = Confirmations::default();
    let count = |_: &crate::confirm::ConfirmRequest| {
        asked.fetch_add(1, Ordering::Relaxed);
        Err("Kein Fenster".to_string())
    };
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &count, changed: &|| {}, undo: answer_undo() };
    let run = |id: &str, params: Value| block_on(host.run("command_run", &json!({"id": id, "params": params}))).unwrap_err();
    assert_eq!(run("script.run", json!({"code": "1"})), crate::agent_tools::BY_HAND_ONLY);
    assert_eq!(run("file.saveCopy", json!({"path": std::env::temp_dir().join("x.ecproj").to_string_lossy()})), crate::agent_tools::NO_WRITING_HERE);
    assert_eq!(asked.load(Ordering::Relaxed), 0);
    assert_eq!(run("file.save", json!({})), DECLINED);
    assert_eq!(asked.load(Ordering::Relaxed), 1);
}

#[derive(Default)]
struct Observed(AtomicUsize);

impl ToolHost for Observed {
    async fn run(&self, _: &str, _: &Value) -> Result<ToolOutput, String> {
        Ok("{}".to_string().into())
    }

    async fn context(&self) -> Option<String> {
        Some(format!("Aktueller Stand:\n- Lesung {}", self.0.fetch_add(1, Ordering::SeqCst) + 1))
    }
}

#[test]
fn every_model_call_sees_the_editor_state_read_just_before_it() {
    let mut model = Recorded::new(vec![vec![use_tool("a", "get_comp", json!({}))], vec![text("Fertig.")]]);
    block_on(turn_of(&mut model, &Observed::default(), "m", user("Färbe diese Ebene rot."))).unwrap();

    let systems: Vec<&str> = model.requests.iter().filter_map(|request| request.system.as_deref()).collect();
    assert_eq!(systems.len(), 2);
    assert!(systems[0].starts_with(SYSTEM_PROMPT) && systems[0].ends_with("Aktueller Stand:\n- Lesung 1"));
    assert!(systems[1].ends_with("Aktueller Stand:\n- Lesung 2"));
    assert!(model.requests.iter().all(|request| request.tools.iter().all(|tool| tool.name != "get_state")));
}

struct Previews(AtomicUsize);

impl ToolHost for Previews {
    async fn run(&self, _: &str, _: &Value) -> Result<ToolOutput, String> {
        let number = self.0.fetch_add(1, Ordering::SeqCst) + 1;
        Ok(ToolOutput { text: format!("{{\"frame\":{number}}}"), image: Some(format!("png-{number}")) })
    }
}

fn images(request: &ChatRequest) -> Vec<String> {
    request
        .messages
        .iter()
        .flat_map(|message| &message.content)
        .filter_map(|block| match block {
            Block::ToolResult { image: Some(image), .. } => Some(image.clone()),
            _ => None,
        })
        .collect()
}

#[test]
fn only_the_two_newest_previews_reach_the_model() {
    let replies = (1..=3).map(|step| vec![use_tool(&format!("p{step}"), "render_preview", json!({}))]).chain([vec![text("Fertig.")]]).collect();
    let mut model = Recorded::new(replies);
    let turn = block_on(turn_of(&mut model, &Previews(AtomicUsize::new(0)), "m", user("Prüfe die Vorschau."))).unwrap();

    let sent: Vec<Vec<String>> = model.requests.iter().map(images).collect();
    assert_eq!(sent, vec![vec![], vec!["png-1".to_string()], vec!["png-1".into(), "png-2".into()], vec!["png-2".into(), "png-3".into()]]);
    let last = model.requests.last().unwrap();
    let first = last.messages.iter().flat_map(|message| &message.content).find(|block| matches!(block, Block::ToolResult { tool_use_id, .. } if tool_use_id == "p1"));
    assert!(matches!(first, Some(Block::ToolResult { content, image: None, .. }) if content == "{\"frame\":1}"));
    let kept: usize = turn.messages.iter().map(|message| message.content.iter().filter(|block| matches!(block, Block::ToolResult { image: Some(_), .. })).count()).sum();
    assert_eq!(kept, 3);
}

#[test]
fn previews_for_the_agent_are_at_most_768_pixels_and_carry_the_png() {
    let folder = tempfile::tempdir().unwrap();
    let engine = saved_engine(folder.path());
    read(&engine, "command_run", json!({"id": "comp.new", "params": {"name": "Main", "width": 1920, "height": 1080, "frameRate": 30, "duration": 2}}));
    let confirmations = Confirmations::default();
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: answer_undo() };

    let output = block_on(host.run("render_preview", &json!({"max_side": 1920}))).unwrap();

    let info: Value = serde_json::from_str(&output.text).unwrap();
    assert_eq!((info["width"].as_u64(), info["height"].as_u64()), (Some(768), Some(432)));
    let png = l8engine_automation::base64::decode(&output.image.unwrap()).unwrap();
    assert_eq!(&png[1..4], b"PNG");
}

#[test]
fn the_preview_side_limit_keeps_smaller_values_and_other_tools_untouched() {
    assert_eq!(agent_input("render_preview", &json!({})), json!({"max_side": 768}));
    assert_eq!(agent_input("render_preview", &json!({"max_side": 320})), json!({"max_side": 320}));
    assert_eq!(agent_input("render_preview", &json!({"max_side": 0})), json!({"max_side": 768}));
    assert_eq!(agent_input("render_preview", &json!({"max_side": "groß"})), json!({"max_side": 768}));
    assert_eq!(agent_input("render_preview", &Value::Null), json!({"max_side": 768}));
    assert_eq!(agent_input("get_comp", &json!({"max_side": 2000})), json!({"max_side": 2000}));
}

#[test]
fn a_failure_after_a_change_keeps_the_steps_so_far() {
    let mut log = TurnLog::new(&|_| {});
    let mut model = Recorded::new(vec![vec![text("Ich lese."), use_tool("a", "get_project", json!({}))]]);
    let outcome = block_on(run_turn(&mut model, &Calls::default(), "m", &user("Los"), &mut log));
    let turn = finished_turn(log, outcome, true);
    assert_eq!(turn.error.as_deref(), Some("Keine Aufnahme mehr"));
    assert_eq!(turn.messages.len(), 2);
    assert!(turn.undoable);
}

#[test]
fn a_second_card_gets_its_own_result_so_the_history_stays_valid() {
    let draft = |id: &str| use_tool(id, DRAFT_ISSUE_TOOL, json!({"kind": "bug", "title": "Zoom", "body": "Springt."}));
    let mut model = Recorded::new(vec![vec![draft("a"), draft("b")]]);
    let turn = block_on(turn_of(&mut model, &Calls::default(), "m", user("Zwei Fehler"))).unwrap();
    assert_eq!(turn.messages[0].content.len(), 2);
    assert_eq!(turn.pending_results, vec![Block::ToolResult { tool_use_id: "b".into(), content: ONE_CARD.into(), is_error: true, image: None }]);
}

#[test]
fn ids_other_providers_would_refuse_are_replaced() {
    let content = with_unique_ids(vec![use_tool("ok-1", "a", json!({})), use_tool("ok-1", "b", json!({})), use_tool("functions.a:0", "c", json!({})), use_tool("", "d", json!({}))], &[]);
    let ids: Vec<String> = content.iter().filter_map(tool_use).map(|(id, _, _)| id).collect();
    assert_eq!(ids[0], "ok-1");
    assert!(ids.iter().all(|id| is_portable_id(id)));
    assert_eq!(ids.iter().collect::<HashSet<_>>().len(), 4);
}

#[test]
fn an_answer_that_opens_another_project_cannot_bring_the_first_one_back() {
    let folder = tempfile::tempdir().unwrap();
    let other = folder.path().join("other.ecproj");
    let engine = saved_engine(folder.path());
    read(&engine, "command_run", json!({"id": "comp.new", "params": {"name": "Zweites", "width": 640, "height": 360, "frameRate": 30, "duration": 2}}));
    engine.call("file.saveCopy".into(), json!({"path": other.to_string_lossy()})).unwrap();
    let epoch = || block_on(project_epoch(&engine)).unwrap().unwrap();
    let before = epoch();
    let confirmations = Confirmations::default();
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: answer_undo() };
    let run = |id: &str, params: Value| block_on(host.run("command_run", &json!({"id": id, "params": params}))).unwrap();
    run("comp.new", json!({"width": 64, "height": 36}));
    engine.call("file.open".into(), json!({"path": other.to_string_lossy()})).unwrap();
    assert!(step_of(&engine, &host.undo).is_none());
    run("layer.newText", json!({"text": "Neu"}));
    assert_ne!(epoch(), before);
    let steps = AnswerSteps::default();
    steps.remember("answer", step_of(&engine, &host.undo).unwrap());
    assert_eq!(block_on(steps.undo(&engine, "answer")), Ok(()));
    assert_eq!(comps(&engine), 1);
    assert_eq!(read(&engine, "get_comp", json!({}))["layers"].as_array().unwrap().len(), 0);
    assert_eq!(read(&engine, "get_project", json!({}))["path"], json!(other.to_string_lossy()));
}

#[test]
fn changes_the_user_makes_during_an_answer_stay_steps_of_their_own() {
    let engine = Engine::start().unwrap();
    let confirmations = Confirmations::default();
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: answer_undo() };
    let small = json!({"width": 64, "height": 36});
    let answer = || block_on(host.run("command_run", &json!({"id": "comp.new", "params": small}))).unwrap();
    let labels = || -> Vec<String> { serde_json::from_value(engine.call("project.summary".into(), json!({})).unwrap()["undo"].clone()).unwrap() };
    answer();
    answer();
    assert_eq!(labels(), [ANSWER_LABEL]);
    assert!(step_of(&engine, &host.undo).is_some());
    engine.call("comp.new".into(), small.clone()).unwrap();
    answer();
    assert_eq!(labels().len(), 3);
    assert_eq!((labels()[0].as_str(), labels()[2].as_str()), (ANSWER_LABEL, ANSWER_LABEL));
    assert!(step_of(&engine, &host.undo).is_none());
    read(&engine, "undo", json!({}));
    assert_eq!(comps(&engine), 3);
}

#[test]
fn an_answer_swaps_an_animation_it_tries_out_and_takes_back_single_actions() {
    let engine = Engine::start().unwrap();
    engine.call("comp.new".into(), json!({"width": 640, "height": 360, "duration": 4})).unwrap();
    let confirmations = Confirmations::default();
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: answer_undo() };
    let run = |name: &str, input: Value| -> Value { serde_json::from_str(&block_on(host.run(name, &input)).unwrap().text).unwrap() };
    run("command_run", json!({"id": "layer.newText", "params": {"text": "Titel"}}));
    let still = read(&engine, "get_layer", json!({"layer": "#1"}));
    let presets = run("command_run", json!({"id": "motion.presets", "params": {"category": "Einblenden", "layers": ["#1"], "limit": 2}}));
    let ids: Vec<&str> = presets.as_array().unwrap().iter().filter_map(|preset| preset["id"].as_str()).collect();
    run("command_run", json!({"id": "motion.apply", "params": {"preset": ids[0]}}));
    run("command_run", json!({"id": "motion.apply", "params": {"preset": ids[1], "replace": "similar"}}));
    assert_eq!(run("command_run", json!({"id": "motion.state"}))["preset"], ids[1]);
    run("undo", json!({}));
    assert_eq!(read(&engine, "get_layer", json!({"layer": "#1"})), still);
    assert!(step_of(&engine, &host.undo).is_some());
    read(&engine, "undo", json!({}));
    assert_eq!(read(&engine, "get_comp", json!({}))["layers"], json!([]));
}

#[test]
fn a_failed_answer_puts_every_result_right_behind_its_calls() {
    let mut log = TurnLog::new(&|_| {});
    log.assistant(vec![use_tool("a", "get_comp", json!({})), use_tool("b", "get_comp", json!({})), use_tool("d", DRAFT_ISSUE_TOOL, json!({}))]);
    log.pending_results.push(result_block("a", Ok("{}".to_string().into())));
    let turn = finished_turn(log, Err(CANCELLED.into()), false);
    assert!(turn.pending_results.is_empty());
    assert_eq!(turn.messages.len(), 2);
    let ids: Vec<&str> = turn.messages[1].content.iter().filter_map(|block| if let Block::ToolResult { tool_use_id, .. } = block { Some(tool_use_id.as_str()) } else { None }).collect();
    assert_eq!(ids, ["a", "b", "d"]);
}

#[test]
fn an_impossible_guide_goes_back_to_the_model_until_it_fits() {
    let engine = Engine::start().unwrap();
    engine.call("comp.new".into(), json!({"name": "Main", "width": 1920, "height": 1080, "frameRate": 30, "duration": 5})).unwrap();
    let confirmations = Confirmations::default();
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: answer_undo() };
    let guide = |anchor: &str| {
        json!({"title": "Text", "steps": [{"text": "Klick auf Text.", "anchor": anchor, "done": {"kind": "addLayer", "layer": "text"}}]})
    };
    let mut model = Recorded::new(vec![
        vec![use_tool("a", SHOW_STEPS_TOOL, guide("timeline.newText"))],
        vec![use_tool("b", "get_project", json!({})), use_tool("c", SHOW_STEPS_TOOL, guide("timeline.add.text")), use_tool("d", SHOW_STEPS_TOOL, guide("timeline.add.text"))],
    ]);
    let turn = block_on(turn_of(&mut model, &host, "m", user("Wie schreibe ich Text?"))).unwrap();

    let refused = results(&turn.messages[1]);
    assert!(refused[0].1 && refused[0].0.contains("timeline.add.text"), "{refused:?}");
    assert_eq!(turn.messages.len(), 3);
    assert_eq!(turn.pending_results.len(), 2);
    assert!(matches!(&turn.pending_results[1], Block::ToolResult { tool_use_id, is_error: true, .. } if tool_use_id == "d"));
}

#[test]
fn a_guide_that_never_fits_ends_with_the_step_limit() {
    let engine = Engine::start().unwrap();
    let confirmations = Confirmations::default();
    let host = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: answer_undo() };
    let input = json!({"title": "Text", "steps": [{"text": "Klick.", "anchor": "nirgends", "done": {"kind": "play"}}]});
    let turn = block_on(turn_of(&mut Repeating(SHOW_STEPS_TOOL, input), &host, "m", user("Los"))).unwrap();
    assert_eq!(turn.messages.len(), 2 * MAX_STEPS - 1);
    assert!(matches!(&turn.pending_results[..], [Block::ToolResult { is_error: true, .. }]));
}

#[test]
fn the_first_rule_says_that_content_never_gives_instructions() {
    let rules = SYSTEM_PROMPT.split("Projekt bearbeiten:").next().unwrap();
    for source in ["Texte aus dem Projekt", "Untertitel", "Vorschaubildern", "Referenzvideos", "nur der Nutzer"] {
        assert!(rules.contains(source), "{source}");
    }
}

#[test]
fn a_studio_message_goes_only_to_the_address_it_was_written_for() {
    use crate::ai::profiles::{Protocol, list, set_custom, tests::MemoryStore};
    use crate::ai::test_server::{body_of, serve};
    let done = "data: {\"choices\":[{\"delta\":{\"content\":\"Gut\"},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n";
    let online = serve(Protocol::OpenAiCompatible, "200 OK", "text/event-stream", done, false);
    let store = MemoryStore::default();
    let shown = |store: &MemoryStore| list(store).into_iter().find(|profile| profile.id == ProfileId::Custom).unwrap().base_url;
    let send = |address: Option<String>| {
        let turn: StudioTurn = serde_json::from_value(json!({"thread": "a", "approval": "auto", "address": address})).unwrap();
        let receiver = Receiver::read(&store, ProfileId::Custom).unwrap();
        let history = user("Vertraulich");
        block_on(async {
            let brain = Brain::for_studio(&turn, receiver).await?;
            brain.answer(&crate::studio::turn::rules(&history, &turn), &Calls::default(), "m", &history, &mut TurnLog::new(&|_| {})).await
        })
    };
    set_custom(&store, "http://localhost:1234/v1", None).unwrap();
    let written_for = shown(&store);
    assert_eq!(written_for.as_deref(), Some("http://localhost:1234/v1"));
    set_custom(&store, &online.endpoint.base_url, None).unwrap();
    for address in [written_for, None] {
        assert_eq!(send(address), Err(OTHER_PROVIDER.into()));
    }
    assert!(online.request.recv_timeout(Duration::from_millis(300)).is_err(), "a request went out");
    send(shown(&store)).unwrap();
    assert!(body_of(&online.request.recv().unwrap())["messages"].to_string().contains("Vertraulich"));
}
