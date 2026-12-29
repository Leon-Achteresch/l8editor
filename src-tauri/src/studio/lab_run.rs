use super::Studio;
use super::host::StudioHost;
use super::turn::{Approval, StudioTurn, rules};
use super::types::{Thread, ThreadMeta};
use super::{files, threads, versions};
use crate::ai::agent::{EngineTools, finished_turn};
use crate::ai::cli::{Cli, CliKind, fake_cli, program, run_turn_by};
use crate::ai::provider::{Block, Message, Role};
use crate::ai::turn_log::{TurnEvent, TurnLog};
use crate::confirm::{ConfirmRequest, Confirmations};
use crate::l8engine::Engine;
use crate::undo_run::{ANSWER_LABEL, UndoRun};
use serde_json::json;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

const REQUEST: &str = "Mach ein 12-Sekunden-Werbevideo in 9:16 für ein Café namens Morgenrot";
const CONTEXT: &str = "Studio-Kontext:\n{\"media\":[],\"notes\":[],\"styles\":[],\"layers\":[]}";
const LONGEST_NOTE: usize = 3_000;

fn decline(_: &ConfirmRequest) -> Result<(), String> {
    Err("Kein Fenster".into())
}

fn setting(name: &str, otherwise: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| otherwise.to_string())
}

fn note(started: Instant, event: &TurnEvent) -> Option<String> {
    let at = started.elapsed().as_secs();
    let block = |block: &Block| match block {
        Block::Text { text } => format!("[{at} s] TEXT {text}"),
        Block::ToolUse { name, input, .. } => format!("[{at} s] RUFT {name} {input}"),
        Block::ToolResult { content, is_error, .. } => format!("[{at} s] {} {}", if *is_error { "FEHLSCHLAG" } else { "ERGEBNIS" }, content.chars().take(LONGEST_NOTE).collect::<String>()),
        Block::Image { .. } => "BILD".into(),
    };
    match event {
        TurnEvent::Message { message } => Some(message.content.iter().map(block).collect::<Vec<_>>().join("\n")),
        TurnEvent::Result { result } => Some(block(result)),
        TurnEvent::Text { .. } | TurnEvent::Progress { .. } => None,
    }
}

fn write(folder: &Path, name: &str, lines: &[String]) {
    std::fs::write(folder.join(name), lines.join("\n\n")).unwrap();
}

#[test]
#[ignore = "braucht L8_STUDIO_LAB als leeren Ordner und ein angemeldetes Claude Code, kostet Kontingent"]
fn makes_a_video_with_a_real_model() {
    let folder = PathBuf::from(std::env::var("L8_STUDIO_LAB").unwrap());
    let project = folder.join("Morgenrot.ecproj").to_string_lossy().into_owned();
    let engine = Engine::start().unwrap();
    engine.call("file.saveAs".into(), json!({"path": project})).unwrap();
    let config = folder.join("daten");
    let root = files::root(&config);
    let meta = ThreadMeta { id: "lab".into(), project: Some(project), title: "Lab".into(), ..ThreadMeta::default() };
    threads::save(&root, Thread { meta, ..Thread::default() }).unwrap();
    let effort = serde_json::from_value(json!(setting("L8_STUDIO_EFFORT", "medium"))).unwrap();
    let turn = StudioTurn { thread: "lab".into(), approval: Approval::Auto, effort: Some(effort), plan: false };
    let text = |text: String| Block::Text { text };
    let history = [Message { role: Role::User, content: vec![text(CONTEXT.into()), text(setting("L8_STUDIO_REQUEST", REQUEST))] }];
    let (confirmations, studio) = (Confirmations::default(), Studio::default());
    let tools = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: Some(UndoRun::labelled(ANSWER_LABEL)) };
    let (started, lines) = (Instant::now(), Mutex::new(Vec::new()));
    let emit = |event: TurnEvent| {
        let mut lines = lines.lock().unwrap();
        lines.extend(note(started, &event));
        write(&folder, "verlauf.md", &lines);
    };
    let mut log = TurnLog::new(&emit);
    let outcome = tauri::async_runtime::block_on(async {
        let host = StudioHost::open(&tools, &config, &studio, &turn, &emit).await.unwrap();
        let program = program::locate(CliKind::Claude).await.unwrap().to_string_lossy().into_owned();
        let cli = Cli { kind: CliKind::Claude, program: vec![program], relay: fake_cli::relay(), idle: Duration::from_secs(900) };
        run_turn_by(&rules(&history, &turn), &cli, &host, &setting("L8_STUDIO_MODEL", "sonnet"), &history, &mut log).await
    });
    let answer = finished_turn(log, outcome, true);
    let calls = answer.messages.iter().flat_map(|message| &message.content).filter(|block| matches!(block, Block::ToolUse { .. })).count();
    let version = versions::create(&engine, &root, "lab", answer.messages.len() as u64 + 1).unwrap();
    lines.lock().unwrap().push(format!("ENDE nach {} s, {calls} Aufrufe, Fehler: {:?}, Version: {:?}", started.elapsed().as_secs(), answer.error, version.map(|version| version.number)));
    write(&folder, "verlauf.md", &lines.lock().unwrap());
    assert_eq!(answer.error, None);
}
