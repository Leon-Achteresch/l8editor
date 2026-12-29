use super::config;
use serde_json::{Value, json};
use std::collections::HashSet;
use std::io::{BufRead, BufReader, Write};
use std::net::{Ipv4Addr, Shutdown, TcpStream};
use std::path::Path;
use std::sync::{Arc, Mutex};

pub const FLAG: &str = "--mcp";
pub const DISABLED: &str = "l8editor MCP ist deaktiviert. In l8editor unter Einstellungen aktivieren.";
const DISABLED_CODE: i64 = -32002;

type Output<W> = Arc<Mutex<W>>;

struct Upstream {
    open: bool,
    pending: HashSet<String>,
}

pub fn run(dir: &Path) -> i32 {
    let stdin = std::io::stdin();
    match relay(dir, stdin.lock(), std::io::stdout()) {
        Ok(()) => 0,
        Err(error) => {
            eprintln!("l8editor MCP: {error}");
            1
        }
    }
}

pub fn relay<W: Write + Send + 'static>(dir: &Path, input: impl BufRead, output: W) -> std::io::Result<()> {
    let output = Arc::new(Mutex::new(output));
    let Some(stream) = connect(dir) else {
        return answer_disabled(input, &output);
    };
    let upstream = Arc::new(Mutex::new(Upstream { open: true, pending: HashSet::new() }));
    let replies = std::thread::spawn({
        let (stream, output, upstream) = (stream.try_clone()?, output.clone(), upstream.clone());
        move || forward_replies(stream, &output, &upstream)
    });
    let forwarded = forward_requests(&stream, input, &upstream, &output);
    let _ = stream.shutdown(Shutdown::Write);
    let replied = replies.join().map_err(|_| std::io::Error::other("Antwort-Thread abgebrochen"))?;
    forwarded.and(replied)
}

fn forward_requests<W: Write>(stream: &TcpStream, mut input: impl BufRead, upstream: &Mutex<Upstream>, output: &Output<W>) -> std::io::Result<()> {
    let mut writer = stream;
    let mut line = String::new();
    while input.read_line(&mut line)? > 0 {
        if track(upstream, &line)? {
            let _ = writer.write_all(line.as_bytes());
        } else {
            reply_disabled(&request_ids(&line), output)?;
        }
        line.clear();
    }
    Ok(())
}

fn connect(dir: &Path) -> Option<TcpStream> {
    let endpoint = config::read_endpoint(dir)?;
    let mut stream = TcpStream::connect((Ipv4Addr::LOCALHOST, endpoint.port)).ok()?;
    writeln!(stream, "{}", endpoint.token).ok()?;
    Some(stream)
}

fn track(upstream: &Mutex<Upstream>, line: &str) -> std::io::Result<bool> {
    let mut upstream = upstream.lock().map_err(|_| std::io::Error::other("Weiterleitung blockiert"))?;
    if upstream.open {
        upstream.pending.extend(request_ids(line));
    }
    Ok(upstream.open)
}

fn forward_replies<W: Write>(stream: TcpStream, output: &Output<W>, upstream: &Mutex<Upstream>) -> std::io::Result<()> {
    let result = relay_replies(&stream, output, upstream);
    if result.is_err() {
        let _ = stream.shutdown(Shutdown::Both);
    }
    result
}

fn relay_replies<W: Write>(stream: &TcpStream, output: &Output<W>, upstream: &Mutex<Upstream>) -> std::io::Result<()> {
    for line in BufReader::new(stream).lines() {
        let Ok(line) = line else { break };
        if let Ok(mut upstream) = upstream.lock() {
            for id in reply_ids(&line) {
                upstream.pending.remove(&id);
            }
        }
        write_line(output, &line)?;
    }
    let unanswered = match upstream.lock() {
        Ok(mut upstream) => {
            upstream.open = false;
            std::mem::take(&mut upstream.pending)
        }
        Err(_) => HashSet::new(),
    };
    reply_disabled(&unanswered, output)
}

fn messages(line: &str) -> Vec<Value> {
    match serde_json::from_str::<Value>(line.trim()) {
        Ok(Value::Array(batch)) => batch,
        Ok(single) => vec![single],
        Err(_) => Vec::new(),
    }
}

pub(super) fn request_ids(line: &str) -> HashSet<String> {
    messages(line)
        .iter()
        .filter(|message| message.get("method").is_some())
        .filter_map(|message| message.get("id").map(Value::to_string))
        .collect()
}

fn reply_ids(line: &str) -> Vec<String> {
    messages(line).iter().filter_map(|message| message.get("id").map(Value::to_string)).collect()
}

fn answer_disabled<W: Write>(mut input: impl BufRead, output: &Output<W>) -> std::io::Result<()> {
    let mut line = String::new();
    while input.read_line(&mut line)? > 0 {
        reply_disabled(&request_ids(&line), output)?;
        line.clear();
    }
    Ok(())
}

fn reply_disabled<W: Write>(ids: &HashSet<String>, output: &Output<W>) -> std::io::Result<()> {
    for id in ids {
        let id: Value = serde_json::from_str(id).unwrap_or(Value::Null);
        let error = json!({"jsonrpc": "2.0", "id": id, "error": {"code": DISABLED_CODE, "message": DISABLED}});
        write_line(output, &error.to_string())?;
    }
    Ok(())
}

fn write_line<W: Write>(output: &Output<W>, line: &str) -> std::io::Result<()> {
    let mut output = output.lock().map_err(|_| std::io::Error::other("Ausgabe blockiert"))?;
    writeln!(output, "{line}")?;
    output.flush()
}

#[cfg(test)]
#[path = "relay_tests.rs"]
mod tests;
