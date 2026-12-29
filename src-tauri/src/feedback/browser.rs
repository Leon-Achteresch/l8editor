use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::time::{Duration, Instant};

pub const MAX_SHELL_URL: usize = 2_000;
const LIFETIME: Duration = Duration::from_secs(60);
const POLL: Duration = Duration::from_millis(50);
const READ_TIMEOUT: Duration = Duration::from_secs(2);
const MAX_REQUEST: u64 = 64 * 1_024;
const FAILED: &str = "Browser konnte nicht geöffnet werden.";

pub fn open(url: &str) -> Result<(), String> {
    if cfg!(windows) && url.len() > MAX_SHELL_URL {
        return open_through_redirect(url.to_string(), crate::desktop::open_in_browser);
    }
    crate::desktop::open_in_browser(url)
}

fn open_through_redirect(url: String, open: impl FnOnce(&str) -> Result<(), String>) -> Result<(), String> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|_| FAILED)?;
    listener.set_nonblocking(true).map_err(|_| FAILED)?;
    let address = listener.local_addr().map_err(|_| FAILED)?;
    let path = format!("/{}", crate::mcp::endpoint::new_token().map_err(|_| FAILED)?);
    let short = format!("http://{address}{path}");
    std::thread::spawn(move || serve(&listener, &path, &url, Instant::now() + LIFETIME));
    open(&short)
}

fn serve(listener: &TcpListener, path: &str, url: &str, deadline: Instant) {
    while Instant::now() < deadline {
        match listener.accept() {
            Ok((stream, _)) => {
                if redirect(stream, path, url).unwrap_or(false) {
                    return;
                }
            }
            Err(error) if error.kind() == ErrorKind::WouldBlock => std::thread::sleep(POLL),
            Err(_) => return,
        }
    }
}

fn redirect(mut stream: TcpStream, path: &str, url: &str) -> std::io::Result<bool> {
    stream.set_nonblocking(false)?;
    stream.set_read_timeout(Some(READ_TIMEOUT))?;
    let mut reader = BufReader::new(stream.try_clone()?.take(MAX_REQUEST));
    let mut line = String::new();
    reader.read_line(&mut line)?;
    let mut header = String::new();
    while reader.read_line(&mut header)? > 0 && !header.trim().is_empty() {
        header.clear();
    }
    let wanted = line.split(' ').nth(1) == Some(path) && line.starts_with("GET ");
    let head = if wanted { format!("302 Found\r\nLocation: {url}") } else { "404 Not Found".into() };
    write!(stream, "HTTP/1.1 {head}\r\nReferrer-Policy: no-referrer\r\nCache-Control: no-store\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")?;
    Ok(wanted)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;

    fn get(address: &str, path: &str) -> String {
        let mut stream = TcpStream::connect(address).unwrap();
        write!(stream, "GET {path} HTTP/1.1\r\nHost: {address}\r\nCookie: {}\r\n\r\n", "a".repeat(8_000)).unwrap();
        let mut answer = String::new();
        let _ = stream.read_to_string(&mut answer);
        answer
    }

    #[test]
    fn a_long_address_reaches_the_browser_through_a_short_one() {
        let long = format!("https://github.com/x?body={}", "a%C3%A4".repeat(900));
        let (sender, opened) = mpsc::channel();
        open_through_redirect(long.clone(), move |short| sender.send(short.to_string()).map_err(|error| error.to_string())).unwrap();
        let short = opened.recv().unwrap();
        assert!(short.len() < 120 && short.starts_with("http://127.0.0.1:"));
        let (address, path) = short.strip_prefix("http://").unwrap().split_once('/').unwrap();
        assert!(get(address, "/falsch").starts_with("HTTP/1.1 404"));
        let answer = get(address, &format!("/{path}"));
        assert!(answer.starts_with("HTTP/1.1 302") && answer.contains(&format!("Location: {long}\r\n")));
    }

    #[test]
    fn a_browser_that_does_not_start_is_reported() {
        assert_eq!(open_through_redirect("https://github.com".into(), |_| Err(FAILED.into())), Err(FAILED.into()));
    }
}
