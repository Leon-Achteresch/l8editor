use super::handshake::{HANDSHAKE_TIMEOUT, Tunnel, fill_until};
use snow::StatelessTransportState;
use std::io::{self, Read, Write};
use std::net::{Shutdown, TcpStream};
use std::sync::Arc;
use std::time::{Duration, Instant};

const MAX_SEALED: usize = 65535;
const TAG_BYTES: usize = 16;
const MAX_PART: usize = MAX_SEALED - TAG_BYTES - 1;
const PART: u8 = 0;
const LAST: u8 = 1;
const BULK: u8 = 2;
pub const MAX_BULK: usize = MAX_PART;
pub const SILENCE_LIMIT: Duration = Duration::from_secs(12);
pub const PING_INTERVAL: Duration = Duration::from_secs(3);

pub enum Incoming {
    Message(Vec<u8>),
    Bulk(Vec<u8>),
}

pub struct Sender {
    stream: TcpStream,
    noise: Arc<StatelessTransportState>,
    nonce: u64,
    plain: Vec<u8>,
    sealed: Vec<u8>,
}

pub struct Receiver {
    stream: TcpStream,
    noise: Arc<StatelessTransportState>,
    nonce: u64,
    limit: usize,
    deadline: Option<Instant>,
    message: Vec<u8>,
    sealed: Vec<u8>,
}

#[derive(Clone)]
pub struct Hangup(Arc<TcpStream>);

impl Hangup {
    pub fn same(&self, other: &Self) -> bool {
        Arc::ptr_eq(&self.0, &other.0)
    }

    pub fn close(&self) {
        let _ = self.0.shutdown(Shutdown::Both);
    }

    pub fn finish(&self) {
        let _ = self.0.shutdown(Shutdown::Write);
    }
}

pub fn open(tunnel: Tunnel, limit: usize) -> io::Result<(Sender, Receiver, Hangup)> {
    let Tunnel { stream, noise } = tunnel;
    stream.set_read_timeout(Some(SILENCE_LIMIT))?;
    stream.set_write_timeout(Some(SILENCE_LIMIT))?;
    let noise = Arc::new(noise);
    let sender = Sender { stream: stream.try_clone()?, noise: noise.clone(), nonce: 0, plain: Vec::new(), sealed: vec![0; MAX_SEALED + 2] };
    let receiver = Receiver { stream: stream.try_clone()?, noise, nonce: 0, limit, deadline: None, message: Vec::new(), sealed: vec![0; MAX_SEALED] };
    Ok((sender, receiver, Hangup(Arc::new(stream))))
}

impl Sender {
    pub fn message(&mut self, message: &[u8]) -> io::Result<()> {
        let mut parts = message.chunks(MAX_PART).peekable();
        if parts.peek().is_none() {
            return self.part(LAST, &[]);
        }
        while let Some(part) = parts.next() {
            self.part(if parts.peek().is_some() { PART } else { LAST }, part)?;
        }
        Ok(())
    }

    pub fn bulk(&mut self, bytes: &[u8]) -> io::Result<()> {
        self.part(BULK, bytes)
    }

    fn part(&mut self, kind: u8, bytes: &[u8]) -> io::Result<()> {
        self.plain.clear();
        self.plain.push(kind);
        self.plain.extend_from_slice(bytes);
        let length = self.noise.write_message(self.nonce, &self.plain, &mut self.sealed[2..]).map_err(io::Error::other)?;
        self.nonce += 1;
        self.sealed[..2].copy_from_slice(&(length as u16).to_be_bytes());
        self.stream.write_all(&self.sealed[..length + 2])
    }
}

impl Receiver {
    pub fn first(&mut self) -> io::Result<Incoming> {
        self.deadline = Some(Instant::now() + HANDSHAKE_TIMEOUT);
        let first = self.next();
        self.deadline = None;
        self.stream.set_read_timeout(Some(SILENCE_LIMIT))?;
        first
    }

    pub fn drain(&mut self, limit: Duration) {
        self.deadline = Some(Instant::now() + limit);
        while self.next().is_ok() {}
    }

    pub fn next(&mut self) -> io::Result<Incoming> {
        loop {
            let mut length = [0; 2];
            read(&mut self.stream, &mut length, self.deadline)?;
            let sealed = &mut self.sealed[..usize::from(u16::from_be_bytes(length))];
            read(&mut self.stream, sealed, self.deadline)?;
            let mut plain = vec![0; sealed.len()];
            let length = self.noise.read_message(self.nonce, sealed, &mut plain).map_err(io::Error::other)?;
            self.nonce += 1;
            plain.truncate(length);
            let kind = *plain.first().ok_or(io::ErrorKind::InvalidData)?;
            if kind == BULK {
                plain.remove(0);
                return Ok(Incoming::Bulk(plain));
            }
            if !matches!(kind, PART | LAST) || self.message.len() + length > self.limit {
                return Err(io::ErrorKind::InvalidData.into());
            }
            self.message.extend_from_slice(&plain[1..]);
            if kind == LAST {
                return Ok(Incoming::Message(std::mem::take(&mut self.message)));
            }
        }
    }
}

fn read(stream: &mut TcpStream, bytes: &mut [u8], deadline: Option<Instant>) -> io::Result<()> {
    match deadline {
        Some(deadline) => fill_until(stream, bytes, deadline),
        None => stream.read_exact(bytes),
    }
}
