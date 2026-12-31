use super::Studio;
use super::host::StudioHost;
use super::memory::Memory;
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

fn used_memory() -> String {
    let ask = format!("Get-Process -Id {} | ForEach-Object {{ '{{0:N0}} MB, Spitze {{1:N0}} MB' -f ($_.PrivateMemorySize64/1MB), ($_.PeakPagedMemorySize64/1MB) }}", std::process::id());
    std::process::Command::new("powershell").args(["-NoProfile", "-Command", &ask]).output().map(|told| String::from_utf8_lossy(&told.stdout).trim().to_string()).unwrap_or_default()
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
    let command = if Path::new(&project).is_file() { "file.open" } else { "file.saveAs" };
    engine.call(command.into(), json!({"path": project})).unwrap();
    let config = folder.join("daten");
    let root = files::root(&config);
    let meta = ThreadMeta { id: "lab".into(), project: Some(project), title: "Lab".into(), ..ThreadMeta::default() };
    threads::save(&root, Thread { meta, ..Thread::default() }).unwrap();
    let effort = serde_json::from_value(json!(setting("L8_STUDIO_EFFORT", "medium"))).unwrap();
    let turn = StudioTurn { thread: "lab".into(), approval: Approval::Auto, effort: Some(effort), plan: false, address: None, ..StudioTurn::default() };
    let text = |text: String| Block::Text { text };
    let history = [Message { role: Role::User, content: vec![text(setting("L8_STUDIO_CONTEXT", CONTEXT)), text(setting("L8_STUDIO_REQUEST", REQUEST))] }];
    let (confirmations, studio, memory) = (Confirmations::default(), Studio::default(), Memory::default());
    let tools = EngineTools { engine: &engine, confirmations: &confirmations, announce: &decline, changed: &|| {}, undo: Some(UndoRun::labelled(ANSWER_LABEL)) };
    let (started, lines) = (Instant::now(), Mutex::new(Vec::new()));
    let emit = |event: TurnEvent| {
        let mut lines = lines.lock().unwrap();
        lines.extend(note(started, &event));
        write(&folder, "verlauf.md", &lines);
    };
    let mut log = TurnLog::new(&emit);
    let outcome = tauri::async_runtime::block_on(async {
        let host = StudioHost::open(&tools, &config, (&studio, &memory), &turn, &emit).await.unwrap();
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

#[test]
#[ignore = "braucht L8_STUDIO_MODELS mit einem Sprachmodell und L8_STUDIO_TALK als Sprechvideo"]
fn cuts_and_captions_a_real_recording() {
    let lab = super::lab::Lab::new();
    let models = PathBuf::from(std::env::var("L8_STUDIO_MODELS").unwrap());
    lab.engine.with(move |backend| backend.session().unwrap().models_dir = Some(models)).unwrap().recv().unwrap();
    let item = lab.call("file.import", json!({"paths": [std::env::var("L8_STUDIO_TALK").unwrap()]}))["items"][0].clone();
    let show = |name: &str, input: serde_json::Value| {
        let started = Instant::now();
        let made = lab.tool(name, input).unwrap_or_else(|error| panic!("{name}: {error}"));
        println!("== {name} nach {} s, {}\n{}\n", started.elapsed().as_secs(), used_memory(), made.text);
        made.text
    };
    let speech = show("transcript", json!({"item": item}));
    show("transcript", json!({"item": item, "words": true, "to": 8}));
    let parts = speech.lines().filter_map(|line| line.strip_prefix('[')?.split_once(']')?.0.split_once('–')).filter_map(|(from, to)| Some((from.parse::<f64>().ok()?, to.parse::<f64>().ok()?)));
    let clips: Vec<serde_json::Value> = parts.take(6).enumerate().map(|(index, (from, to))| json!({"item": item, "from": (from - 0.08).max(0.0), "to": to + 0.12, "zoom": if index % 2 == 0 { 1.0 } else { 1.1 }})).collect();
    show("rough_cut", json!({"name": "Reel", "format": "9:16", "fit": "blur", "clips": clips}));
    lab.call("audio.normalize", json!({}));
    show("captions", json!({"color": "#ff7a1a", "words": 4}));
    let after = show("transcript", json!({"comp": "Reel"}));
    assert!(after.contains("Clips:") && speech.contains("Pausen"));
    show("check_video", json!({}));
    let sheet = lab.tool("look", json!({"count": 9})).unwrap();
    let folder = PathBuf::from(setting("L8_STUDIO_LAB", "."));
    std::fs::write(folder.join("sprechvideo.png"), l8engine_automation::base64::decode(&sheet.image.unwrap()).unwrap()).unwrap();
    let export: serde_json::Value = serde_json::from_str(&show("export_video", json!({}))).unwrap();
    std::fs::copy(export["path"].as_str().unwrap(), folder.join("sprechvideo.mp4")).unwrap();
}

#[test]
#[ignore = "braucht L8_STUDIO_TALK als Sprechvideo, zeigt den Speicher vor und nach einem Export"]
fn shows_the_memory_of_an_export() {
    let lab = super::lab::Lab::new();
    let item = lab.call("file.import", json!({"paths": [std::env::var("L8_STUDIO_TALK").unwrap()]}))["items"][0].clone();
    let clips: Vec<serde_json::Value> = (0..6).map(|index| json!({"item": item, "from": index * 4, "to": index * 4 + 2})).collect();
    lab.tool("rough_cut", json!({"format": "9:16", "fit": "blur", "clips": clips})).unwrap();
    println!("Anfang: {}", used_memory());
    for round in 0..3 {
        lab.tool("export_video", json!({})).unwrap();
        println!("Export {round}: {}", used_memory());
    }
    std::thread::sleep(Duration::from_secs(5));
    println!("Nach 5 s: {}", used_memory());
    lab.call("edit.purge", json!({"what": "all"}));
    std::thread::sleep(Duration::from_secs(5));
    println!("Nach edit.purge: {}", used_memory());
}
