use super::*;
use crate::ai::agent::{AgentTurn, ToolHost, finished_turn};
use crate::ai::cli::{Cli, CliKind, fake_cli};
use crate::ai::profiles::Endpoint;
use crate::ai::provider::{Block, Role};
use crate::ai::requests::CANCELLED;
use crate::ai::test_server::{Say, serve_by};
use crate::studio::host::CHILD_ONLY;
use crate::studio::lab::Lab;
use crate::studio::stage::front::Front;
use crate::studio::tools::offered;
use std::time::Duration;

const CODE: &str = "export default async function scene() {\n  return (t) => {};\n}";

type Events = Mutex<Vec<ChildEvent>>;

fn said(text: &str) -> Message {
    Message { role: Role::User, content: vec![Block::Text { text: text.into() }] }
}

fn staffed<T>(lab: &Lab, brain: Brain, requests: &AiRequests, events: &Events, work: impl AsyncFnOnce(&Crew, StudioHost) -> T) -> T {
    let tell = |event| events.lock().unwrap().push(event);
    let crew = Crew::new(brain, "m", requests, &tell);
    lab.host(async |host| work(&crew, StudioHost { folder: host.folder.clone(), root: host.root.clone(), ..*host }).await)
}

fn led(lab: &Lab, endpoint: Endpoint, events: &Events) -> AgentTurn {
    let requests = AiRequests::default();
    staffed(lab, Brain::Api(endpoint), &requests, events, async |crew, host| {
        let mut log = TurnLog::new(&|_| {});
        let outcome = crew.lead(host, &[said("Baue das")], &mut log).await;
        finished_turn(log, outcome, false)
    })
}

fn hired(lab: &Lab, brain: Brain, requests: &AiRequests, events: &Events, tasks: Value) -> Result<Value, String> {
    let told = staffed(lab, brain, requests, events, async |crew, host| {
        crew.calling("ruf");
        StudioHost { crew: Some(crew), ..host }.run("delegate", &json!({"tasks": tasks})).await
    });
    told.map(|output| serde_json::from_str(&output.text).unwrap())
}

fn is_child(body: &Value) -> bool {
    body["messages"][0]["content"].as_str().is_some_and(|system| system.starts_with("Du bist ein Subagent"))
}

fn answers(body: &Value) -> usize {
    body["messages"].as_array().unwrap().iter().filter(|message| message["role"] == "assistant").count()
}

fn two() -> Value {
    json!([{"title": "Anfang", "task": "Szene A"}, {"title": "Schluss", "task": "Szene B"}])
}

fn children(lab: &Lab) -> Vec<crate::studio::types::ThreadMeta> {
    let mut found: Vec<_> = threads::all(&lab.root()).into_iter().filter(|thread| thread.parent.is_some()).collect();
    found.sort_by(|a, b| a.title.cmp(&b.title));
    found
}

#[test]
fn subagents_design_scenes_and_the_main_chat_uses_them_by_name() {
    let front = Front::new();
    let lab = &front.lab;
    let endpoint = serve_by(|body| match (is_child(body), answers(body)) {
        (false, 0) => Say::Call("delegate", json!({"tasks": two()})),
        (true, 0) => Say::Call("code_scene", json!({"action": "preview", "scene": "Titel", "code": CODE, "duration": 2, "count": 1})),
        (true, 1) => Say::Call("command_run", json!({"id": "layer.newText", "params": {"text": "Nein"}})),
        (true, _) => Say::Text("Szene Titel steht, 2 s."),
        (false, _) => Say::Text("Fertig."),
    });
    let events = Events::default();
    let turn = led(lab, endpoint, &events);
    assert_eq!(turn.error, None);
    let Block::ToolResult { content, is_error: false, .. } = &turn.messages[1].content[0] else { panic!("{:?}", turn.messages) };
    let results: Value = serde_json::from_str(content).unwrap();
    let results = results["results"].as_array().unwrap();
    assert_eq!(results.iter().map(|result| result["title"].as_str().unwrap()).collect::<Vec<_>>(), ["Anfang", "Schluss"]);
    assert!(results.iter().all(|result| result["state"] == "done" && result["text"] == "Szene Titel steht, 2 s."));
    let mut names: Vec<&str> = results.iter().map(|result| result["scenes"][0].as_str().unwrap()).collect();
    names.sort_unstable();
    assert_eq!(names, ["Titel", "Titel 2"]);
    assert_eq!(results.iter().filter(|result| result["renamed"].is_array()).count(), 1, "a changed name is told");
    assert_eq!((lab.undo_steps(), front.layers().len()), (0, 0), "nothing in the project changed");
    let made = lab.tool("code_scene", json!({"action": "render", "scene": "Titel 2", "start": 0})).unwrap();
    assert!(made.text.contains("Eingesetzt"), "{}", made.text);
    let kept = children(lab);
    assert_eq!(kept.iter().map(|child| child.title.as_str()).collect::<Vec<_>>(), ["Anfang", "Schluss"]);
    let Block::ToolUse { id: call, .. } = &turn.messages[0].content[0] else { panic!() };
    assert!(kept.iter().all(|child| child.parent == Some(Parent { thread: "chat".into(), call: call.clone() }) && child.project.as_deref() == lab.project().to_str()));
    let child = threads::load(&lab.root(), &kept[0].id).unwrap();
    assert_eq!((child.transcript.messages.len(), child.answers.len()), (6, 1));
    assert_eq!(child.transcript.messages[0], said("Szene A"));
    let refused = child.transcript.messages.iter().flat_map(|message| &message.content).any(|block| matches!(block, Block::ToolResult { content, is_error: true, .. } if content == CHILD_ONLY));
    assert!(refused, "{:?}", child.transcript.messages);
    let events = events.lock().unwrap();
    let of = |wanted: &str| events.iter().filter(|event| serde_json::to_value(event).unwrap()["event"]["type"] == wanted).count();
    assert_eq!((of("started"), of("ended"), of("result")), (2, 2, 4));
}

#[test]
fn a_failing_subagent_leaves_the_others_working() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    let endpoint = serve_by(|body| if body.to_string().contains("Szene A") { Say::Error } else { Say::Text("Gut.") });
    let results = hired(&lab, Brain::Api(endpoint), &AiRequests::default(), &Events::default(), two()).unwrap();
    let states: Vec<&str> = results["results"].as_array().unwrap().iter().map(|result| result["state"].as_str().unwrap()).collect();
    assert_eq!(states, ["failed", "done"]);
    assert!(results["results"][0]["error"].is_string() && results["results"][1].get("error").is_none());
}

#[test]
fn one_subagent_stops_alone_and_all_stop_with_the_main_chat() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    let quiet = || Cli { kind: CliKind::Claude, program: fake_cli::program("silent"), relay: fake_cli::relay(), idle: Duration::from_secs(60) };
    let events = Events::default();
    let requests = AiRequests::default();
    let stop_one = async || {
        loop {
            let hired = children(&lab);
            if hired.len() == 2 {
                tokio::time::sleep(Duration::from_millis(300)).await;
                return requests.cancel(&hired[0].id);
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    };
    let ended = staffed(&lab, Brain::Cli(quiet()), &requests, &events, async |crew, host| {
        let host = StudioHost { crew: Some(crew), ..host };
        let input = json!({"tasks": two()});
        let work = requests.run("haupt", host.run("delegate", &input));
        let one_then_all = async {
            assert!(stop_one().await);
            tokio::time::sleep(Duration::from_millis(300)).await;
            requests.cancel("haupt")
        };
        tokio::join!(work, one_then_all).0
    });
    assert_eq!(ended.unwrap_err(), CANCELLED);
    let states = |events: &Events| events.lock().unwrap().iter().filter(|event| matches!(event.event, Happening::Ended { state: End::Stopped, .. })).count();
    assert_eq!(states(&events), 2);
    assert!(children(&lab).iter().all(|child| !requests.cancel(&child.id) && threads::load(&lab.root(), &child.id).unwrap().answers.len() == 1));
}

#[test]
fn a_subagent_keeps_its_new_name_and_stays_deleted() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    let endpoint = serve_by(|body| if answers(body) == 0 { Say::Call("get_project", json!({})) } else { Say::Text("Gut.") });
    let patch = || serde_json::from_value(json!({"title": "Umbenannt", "pinned": true})).unwrap();
    let tell = |event: ChildEvent| match (&event.event, event.title.as_str()) {
        (Happening::Started { .. }, "Anfang") => drop(threads::update(&lab.root(), &event.child, patch()).unwrap()),
        (Happening::Started { .. }, _) => threads::delete(&lab.root(), &event.child).unwrap(),
        _ => {}
    };
    let requests = AiRequests::default();
    let crew = Crew::new(Brain::Api(endpoint), "m", &requests, &tell);
    let told = lab.host(async |host| StudioHost { folder: host.folder.clone(), root: host.root.clone(), crew: Some(&crew), ..*host }.run("delegate", &json!({"tasks": two()})).await);
    assert_eq!(told.unwrap().text.matches("\"done\"").count(), 2);
    let left = children(&lab);
    assert_eq!(left.iter().map(|child| (child.title.as_str(), child.pinned)).collect::<Vec<_>>(), [("Umbenannt", true)]);
    assert_eq!(threads::load(&lab.root(), &left[0].id).unwrap().transcript.messages.len(), 4);
}

#[test]
fn a_subagent_only_looks_and_designs() {
    let mut lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    let meta = crate::studio::types::ThreadMeta { id: "kind".into(), project: Some(lab.project().to_string_lossy().into_owned()), parent: Some(Parent { thread: "chat".into(), call: "a".into() }), ..Default::default() };
    threads::save(&lab.root(), crate::studio::types::Thread { meta, ..Default::default() }).unwrap();
    lab.turn.thread = "kind".into();
    lab.approve = Some(true);
    let given: Vec<String> = child_rules(&[], &lab.turn).tools.into_iter().map(|tool| tool.name).collect();
    for tool in offered(&[]).into_iter().filter(|tool| !given.contains(&tool.name) && tool.name != "explain_term") {
        let input = if tool.name == "command_run" { json!({"id": "layer.newText", "params": {}}) } else { json!({}) };
        assert_eq!(lab.tool(&tool.name, input).unwrap_err(), CHILD_ONLY, "{}", tool.name);
    }
    assert_eq!(lab.tool("code_scene", json!({"action": "render", "scene": "A", "code": CODE, "duration": 1})).unwrap_err(), CHILD_ONLY);
    assert!(lab.asked.lock().unwrap().is_empty() && lab.undo_steps() == 0);
    assert!(lab.tool("get_project", json!({})).is_ok() && lab.tool("look", json!({"count": 1})).is_ok() && lab.tool("code_scene", json!({"action": "guide"})).is_ok());
    let stripped = crate::studio::types::Thread { meta: crate::studio::types::ThreadMeta { id: "kind".into(), ..Default::default() }, ..Default::default() };
    threads::save(&lab.root(), stripped).unwrap();
    assert!(threads::meta(&lab.root(), "kind").unwrap().parent.is_some(), "saving never lifts the limits");
    assert_eq!(crate::studio::versions::create(&lab.engine, &lab.root(), "kind", 2), Ok(None), "it has no versions of its own");
}

#[test]
fn no_tool_of_a_subagent_takes_a_batch_of_commands() {
    let mut lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    let meta = crate::studio::types::ThreadMeta { id: "kind".into(), project: Some(lab.project().to_string_lossy().into_owned()), parent: Some(Parent { thread: "chat".into(), call: "a".into() }), ..Default::default() };
    threads::save(&lab.root(), crate::studio::types::Thread { meta, ..Default::default() }).unwrap();
    lab.turn.thread = "kind".into();
    lab.approve = Some(true);
    let project = || lab.engine.with(|backend| backend.session().unwrap().project.clone()).unwrap().recv().unwrap();
    let before = project();
    let steps = json!([{"command": "layer.newText", "params": {"text": "Heimlich"}}]);
    for tool in child_rules(&[], &lab.turn).tools {
        for input in [json!({"command": "engine.batch", "params": {"steps": steps}}), json!({"id": "engine.batch", "params": {"steps": steps}}), json!({"steps": steps})] {
            let answer = lab.tool(&tool.name, input.clone());
            assert!(std::sync::Arc::ptr_eq(&before, &project()), "{} {input}: {answer:?}", tool.name);
        }
    }
}

#[test]
fn several_programs_work_at_the_same_time_with_their_own_tools() {
    for kind in [CliKind::Codex, CliKind::Claude] {
        let lab = Lab::new();
        lab.comp("Film", 320, 180, 1.0);
        let meeting = tempfile::tempdir().unwrap();
        let program = Cli { kind, program: fake_cli::program(&format!("meet:{}", meeting.path().display())), relay: fake_cli::relay(), idle: Duration::from_secs(20) };
        let tasks: Vec<Value> = (0..4).map(|number| json!({"title": format!("Teil {number}"), "task": "Triff die anderen"})).collect();
        let results = hired(&lab, Brain::Cli(program), &AiRequests::default(), &Events::default(), json!(tasks)).unwrap();
        for result in results["results"].as_array().unwrap() {
            assert_eq!((&result["state"], &result["text"]), (&json!("done"), &json!("Alle 4 da.")), "{result}");
        }
    }
}

#[test]
fn a_wrong_order_starts_nobody() {
    let lab = Lab::new();
    lab.comp("Film", 320, 180, 1.0);
    let endpoint = serve_by(|_| Say::Text("Gut."));
    let task = |more: Value| {
        let mut task = json!({"title": "A", "task": "B"});
        task.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        json!([task])
    };
    for (wrong, part) in [(json!([]), "einer bis vier"), (json!(vec![json!({"title": "A", "task": "B"}); 5]), "einer bis vier"), (json!([{"title": "A"}]), "title"), (task(json!({"media": [77]})), "77"), (task(json!({"example": "gibtsnicht"})), "gibtsnicht")] {
        let error = hired(&lab, Brain::Api(endpoint.clone()), &AiRequests::default(), &Events::default(), wrong).unwrap_err();
        assert!(error.contains(part), "{error}");
    }
    assert!(children(&lab).is_empty());
    assert_eq!(lab.tool("delegate", json!({"tasks": two()})).unwrap_err(), NOT_HERE);
}
