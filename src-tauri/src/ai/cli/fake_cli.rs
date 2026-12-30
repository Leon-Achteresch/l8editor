use serde_json::{Value, json};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};

const SCENARIO: &str = "L8_FAKE_CLI";

pub fn program(scenario: &str) -> Vec<String> {
    let test = |name: &str| format!("ai::cli::fake_cli::{name}");
    [std::env::current_exe().unwrap().to_string_lossy().into_owned()]
        .into_iter()
        .chain(["--exact", "--ignored", "--nocapture"].map(String::from))
        .chain([test("fake_cli"), "--".into(), format!("{SCENARIO}={scenario}")])
        .collect()
}

pub fn relay() -> Vec<String> {
    [std::env::current_exe().unwrap().to_string_lossy().into_owned()]
        .into_iter()
        .chain(["--exact", "--ignored", "--nocapture", "ai::cli::fake_cli::fake_relay", "--"].map(String::from))
        .collect()
}

struct Tools {
    child: Child,
    input: ChildStdin,
    output: BufReader<ChildStdout>,
    next: u64,
}

impl Tools {
    fn open(command: &str, args: &[String]) -> Self {
        let mut child = Command::new(command).args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        let (input, output) = (child.stdin.take().unwrap(), BufReader::new(child.stdout.take().unwrap()));
        let mut tools = Self { child, input, output, next: 0 };
        tools.request("initialize", json!({"protocolVersion": "2025-06-18"}));
        tools
    }

    fn send(&mut self, method: &str, params: Value) -> u64 {
        self.next += 1;
        writeln!(self.input, "{}", json!({"jsonrpc": "2.0", "id": self.next, "method": method, "params": params})).unwrap();
        self.input.flush().unwrap();
        self.next
    }

    fn request(&mut self, method: &str, params: Value) -> Value {
        let id = self.send(method, params);
        self.wait(id)
    }

    fn wait(&mut self, id: u64) -> Value {
        loop {
            let mut line = String::new();
            assert!(self.output.read_line(&mut line).unwrap() > 0, "relay closed");
            let Ok(reply) = serde_json::from_str::<Value>(line.trim()) else { continue };
            if reply["id"] == id {
                return reply["result"].clone();
            }
        }
    }

    fn call(&mut self, name: &str, args: Value) -> Value {
        self.request("tools/call", json!({"name": name, "arguments": args}))
    }
}

impl Drop for Tools {
    fn drop(&mut self) {
        let _ = self.child.kill();
    }
}

fn tools_of(args: &[String]) -> Tools {
    if let Some(index) = args.iter().position(|arg| arg == "--mcp-config") {
        let servers: Value = serde_json::from_slice(&std::fs::read(&args[index + 1]).unwrap()).unwrap();
        let server = &servers["mcpServers"]["l8editor"];
        let list: Vec<String> = serde_json::from_value(server["args"].clone()).unwrap();
        return Tools::open(server["command"].as_str().unwrap(), &list);
    }
    let setting = |key: &str| args.iter().find_map(|arg| arg.strip_prefix(&format!("mcp_servers.l8editor.{key}="))).unwrap().to_string();
    let list = setting("args");
    let list: Vec<String> = list.trim_matches(['[', ']']).split(',').map(|arg| arg.trim_matches('\'').to_string()).collect();
    Tools::open(setting("command").trim_matches('\''), &list)
}

struct Voice {
    claude: bool,
}

impl Voice {
    fn emit(&self, event: Value) {
        println!("{event}");
        let _ = std::io::stdout().flush();
    }

    fn say(&self, text: &str) {
        if !self.claude {
            return self.emit(json!({"type": "item.completed", "item": {"type": "agent_message", "text": text}}));
        }
        let (first, second) = text.split_at(text.len() / 2);
        for part in [first, second] {
            self.emit(json!({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": part}}}));
        }
        self.emit(json!({"type": "assistant", "message": {"model": "fake", "content": [{"type": "text", "text": text}]}}));
    }

    fn announce(&self, tool: &str) {
        self.emit(if self.claude {
            json!({"type": "assistant", "message": {"model": "fake", "content": [{"type": "tool_use", "id": "t", "name": format!("mcp__l8editor__{tool}"), "input": {}}]}})
        } else {
            json!({"type": "item.started", "item": {"type": "mcp_tool_call", "server": "l8editor", "tool": tool}})
        });
    }

    fn call(&self, tools: &mut Tools, name: &str, args: Value) -> Value {
        self.announce(name);
        tools.call(name, args)
    }

    fn finish(&self) {
        self.emit(if self.claude { json!({"type": "result", "subtype": "success", "is_error": false}) } else { json!({"type": "turn.completed"}) });
    }

    fn fail(&self, message: &str) {
        self.emit(if self.claude {
            json!({"type": "result", "subtype": "success", "is_error": true, "result": message})
        } else {
            json!({"type": "turn.failed", "error": {"message": message}})
        });
    }
}

fn new_comp() -> Value {
    json!({"id": "comp.new", "params": {"name": "Titel", "width": 1280, "height": 720, "frameRate": 30, "duration": 4}})
}

#[test]
#[ignore = "wird von den Tests als CLI gestartet"]
fn fake_cli() {
    let args: Vec<String> = std::env::args().collect();
    let Some(scenario) = args.iter().find_map(|arg| arg.strip_prefix(&format!("{SCENARIO}="))) else { return };
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).unwrap();
    let voice = Voice { claude: args.iter().any(|arg| arg == "--print") };
    println!();
    match scenario {
        "success" => {
            let mut tools = tools_of(&args);
            voice.say("Ich lege los.");
            let made = voice.call(&mut tools, "command_run", new_comp());
            assert_eq!(made["isError"], false, "{made}");
            voice.say("Komposition angelegt.");
            voice.finish();
            std::thread::sleep(std::time::Duration::from_secs(60));
        }
        "echo" => {
            voice.say(&input);
            voice.finish();
        }
        "tools" => {
            let mut tools = tools_of(&args);
            let list = tools.request("tools/list", json!({}));
            let names: Vec<&str> = list["tools"].as_array().unwrap().iter().filter_map(|tool| tool["name"].as_str()).collect();
            let blocked = tools.call("run_script", json!({"code": "1"}));
            let unknown = tools.request("resources/list", json!({}));
            voice.say(&json!({"names": names, "blocked": blocked["isError"], "resources": unknown}).to_string());
            voice.finish();
        }
        "card" => {
            let mut tools = tools_of(&args);
            voice.call(&mut tools, "draft_issue", json!({"kind": "bug", "title": "Zoom", "area": "Timeline", "description": "Springt."}));
            voice.say("Das darf nicht mehr ankommen.");
            voice.finish();
        }
        "studio" => {
            let mut tools = tools_of(&args);
            voice.call(&mut tools, "tasks", json!({"tasks": [{"title": "Bauen", "state": "active"}]}));
            let made = voice.call(&mut tools, "command_run", new_comp());
            assert_eq!(made["isError"], false, "{made}");
            let seen = voice.call(&mut tools, "look", json!({"count": 2}));
            assert_eq!(seen["content"][0]["type"], "image", "{seen}");
            let refused = voice.call(&mut tools, "ask_user", json!({"questions": []}));
            assert_eq!(refused["isError"], true, "{refused}");
            voice.call(&mut tools, "ask_user", json!({"questions": [{"question": "Welche Farbe?", "options": ["Rot", "Blau"]}]}));
            voice.say("Das darf nicht mehr ankommen.");
            voice.finish();
        }
        "guide" => {
            let mut tools = tools_of(&args);
            let steps = |anchor: &str| json!({"title": "Text", "steps": [{"text": "Klick auf Text.", "anchor": anchor, "done": {"kind": "addLayer", "layer": "text"}}]});
            let refused = voice.call(&mut tools, "show_steps", steps("timeline.newText"));
            assert_eq!(refused["isError"], true, "{refused}");
            voice.call(&mut tools, "show_steps", steps("timeline.add.text"));
            voice.say("Das darf nicht mehr ankommen.");
            voice.finish();
        }
        "crash" => {
            let mut tools = tools_of(&args);
            voice.call(&mut tools, "command_run", new_comp());
            eprintln!("panicked at irgendwo");
            std::process::exit(101);
        }
        "crash-in-call" => {
            let mut tools = tools_of(&args);
            voice.announce("command_run");
            tools.send("tools/call", json!({"name": "command_run", "arguments": new_comp()}));
            std::thread::sleep(std::time::Duration::from_millis(300));
            std::process::exit(3);
        }
        "late-text" => {
            let mut tools = tools_of(&args);
            let id = tools.send("tools/call", json!({"name": "command_run", "arguments": new_comp()}));
            std::thread::sleep(std::time::Duration::from_millis(200));
            voice.say("Ich lege los.");
            voice.announce("command_run");
            tools.wait(id);
            voice.say("Komposition angelegt.");
            voice.finish();
        }
        "unannounced" => {
            let mut tools = tools_of(&args);
            tools.call("command_run", new_comp());
            voice.say("Komposition angelegt.");
            voice.finish();
        }
        "endless" => {
            let mut tools = tools_of(&args);
            loop {
                voice.call(&mut tools, "get_project", json!({}));
            }
        }
        "garbage" => {
            voice.emit(json!({"type": "unbekannt", "item": 7}));
            println!("<<<kein json>>>\n{{\"type\":\"item.completed\",");
            std::io::stdout().write_all(&[0xff, 0xfe, b'\n']).unwrap();
            voice.say("Trotzdem da.");
            voice.finish();
        }
        meeting if meeting.starts_with("meet:") => {
            let mut tools = tools_of(&args);
            let folder = Path::new(&meeting["meet:".len()..]);
            std::fs::write(folder.join(std::process::id().to_string()), "").unwrap();
            let here = || std::fs::read_dir(folder).unwrap().count();
            for _ in 0..300 {
                if here() == 4 {
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(50));
            }
            let seen = voice.call(&mut tools, "get_project", json!({}));
            assert_eq!(seen["isError"], false, "{seen}");
            voice.say(&format!("Alle {} da.", here()));
            voice.finish();
        }
        "garbage-only" => println!("<html>502 Bad Gateway</html>"),
        "silent" => std::thread::sleep(std::time::Duration::from_secs(60)),
        "signed-out" => voice.fail("Not logged in · Please run /login"),
        "signed-out-early" => {
            eprintln!("Error: Not logged in. Run `codex login` or set CODEX_API_KEY.");
            std::process::exit(1);
        }
        "limit" => voice.fail("You've hit your usage limit."),
        other => panic!("{other}"),
    }
}

#[test]
#[ignore = "wird von den Tests als Weiterleitung gestartet"]
fn fake_relay() {
    let Some(folder) = std::env::args().next_back().filter(|arg| Path::new(arg).is_dir()) else { return };
    println!();
    std::process::exit(crate::mcp::relay::run(Path::new(&folder)));
}
