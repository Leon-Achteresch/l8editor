use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::mpsc;
use std::time::Duration;

pub enum Answer {
    Json(&'static str, String),
    Silence,
}

pub struct Github {
    pub base: String,
    pub requests: mpsc::Receiver<String>,
}

pub fn github(answers: Vec<Answer>) -> Github {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    let (sender, requests) = mpsc::channel();
    std::thread::spawn(move || {
        for answer in answers {
            let (mut stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut head = String::new();
            while !head.ends_with("\r\n\r\n") {
                if reader.read_line(&mut head).unwrap_or(0) == 0 {
                    break;
                }
            }
            let _ = sender.send(head);
            match answer {
                Answer::Json(status, body) => {
                    let _ = write!(stream, "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len());
                }
                Answer::Silence => std::thread::sleep(Duration::from_secs(5)),
            }
        }
    });
    Github { base, requests }
}
