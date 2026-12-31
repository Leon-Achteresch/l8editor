use super::profiles::{Endpoint, Protocol};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::mpsc;

pub struct Served {
    pub endpoint: Endpoint,
    pub request: mpsc::Receiver<String>,
}

pub fn serve(protocol: Protocol, status: &'static str, content_type: &'static str, body: &'static str, hang: bool) -> Served {
    serve_each(protocol, vec![(status, content_type, body)], hang)
}

pub fn serve_each(protocol: Protocol, replies: Vec<(&'static str, &'static str, &'static str)>, hang: bool) -> Served {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base_url = format!("http://{}/v1", listener.local_addr().unwrap());
    let (sent, request) = mpsc::channel();
    std::thread::spawn(move || {
        for (status, content_type, body) in replies {
            let (stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut head = String::new();
            let mut length = 0;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                    length = value.trim().parse().unwrap();
                }
                head.push_str(&line);
                if line == "\r\n" {
                    break;
                }
            }
            let mut payload = vec![0; length];
            reader.read_exact(&mut payload).unwrap();
            let _ = sent.send(head + &String::from_utf8(payload).unwrap());
            let mut stream = stream;
            if hang {
                write!(stream, "HTTP/1.1 {status}\r\ncontent-type: {content_type}\r\ntransfer-encoding: chunked\r\n\r\n").unwrap();
                let _ = stream.flush();
                std::thread::sleep(std::time::Duration::from_secs(30));
                return;
            }
            write!(stream, "HTTP/1.1 {status}\r\ncontent-type: {content_type}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len()).unwrap();
        }
    });
    let endpoint = Endpoint { label: "Test".into(), base_url, key: Some("sk-test-key-1234".into()), protocol };
    Served { endpoint, request }
}

pub enum Say {
    Text(&'static str),
    Call(&'static str, serde_json::Value),
    Error,
    Nothing,
}

impl Say {
    fn body(self) -> Option<(&'static str, String)> {
        let delta = match self {
            Self::Text(text) => serde_json::json!({"choices": [{"delta": {"content": text}, "finish_reason": "stop"}]}),
            Self::Call(name, input) => serde_json::json!({"choices": [{"delta": {"tool_calls": [{"index": 0, "id": super::provider::new_call_id(), "function": {"name": name, "arguments": input.to_string()}}]}, "finish_reason": "tool_calls"}]}),
            Self::Error => return Some(("500 Internal Server Error", "{\"error\":{\"message\":\"kaputt\"}}".into())),
            Self::Nothing => return None,
        };
        Some(("200 OK", format!("data: {delta}\n\ndata: [DONE]\n\n")))
    }
}

pub fn serve_by(answer: impl Fn(&serde_json::Value) -> Say + Send + Sync + 'static) -> Endpoint {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base_url = format!("http://{}/v1", listener.local_addr().unwrap());
    let answer = std::sync::Arc::new(answer);
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let answer = answer.clone();
            std::thread::spawn(move || {
                let mut stream = stream;
                let Some(request) = request_of(&stream) else { return };
                match answer(&body_of(&request)).body() {
                    Some((status, body)) => {
                        let _ = write!(stream, "HTTP/1.1 {status}\r\ncontent-type: text/event-stream\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len());
                    }
                    None => std::thread::sleep(std::time::Duration::from_secs(20)),
                }
            });
        }
    });
    Endpoint { label: "Test".into(), base_url, key: None, protocol: Protocol::OpenAiCompatible }
}

pub struct Page {
    pub status: u16,
    pub location: Option<String>,
    pub body: Vec<u8>,
}

pub fn serve_pages(answer: impl Fn(&str) -> Page + Send + Sync + 'static) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    let answer = std::sync::Arc::new(answer);
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            let answer = answer.clone();
            std::thread::spawn(move || {
                let Some(request) = request_of(&stream) else { return };
                let Page { status, location, body } = answer(request.split(' ').nth(1).unwrap_or_default());
                let moved = location.map(|place| format!("location: {place}\r\n")).unwrap_or_default();
                let _ = write!(stream, "HTTP/1.1 {status} Test\r\n{moved}content-length: {}\r\nconnection: close\r\n\r\n", body.len());
                let _ = stream.write_all(&body);
            });
        }
    });
    base
}

fn request_of(stream: &std::net::TcpStream) -> Option<String> {
    let mut reader = BufReader::new(stream.try_clone().ok()?);
    let (mut head, mut length) = (String::new(), 0);
    while !head.ends_with("\r\n\r\n") {
        let mut line = String::new();
        if reader.read_line(&mut line).ok()? == 0 {
            return None;
        }
        if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
            length = value.trim().parse().ok()?;
        }
        head.push_str(&line);
    }
    let mut payload = vec![0; length];
    reader.read_exact(&mut payload).ok()?;
    Some(head + &String::from_utf8(payload).ok()?)
}

pub fn body_of(request: &str) -> serde_json::Value {
    let start = request.find("\r\n\r\n").unwrap() + 4;
    serde_json::from_str(&request[start..]).unwrap()
}
