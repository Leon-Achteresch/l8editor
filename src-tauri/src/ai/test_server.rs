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

pub fn body_of(request: &str) -> serde_json::Value {
    let start = request.find("\r\n\r\n").unwrap() + 4;
    serde_json::from_str(&request[start..]).unwrap()
}
