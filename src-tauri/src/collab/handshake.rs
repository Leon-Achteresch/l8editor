use super::code::Secret;
use snow::{Builder, HandshakeState, StatelessTransportState};
use spake2::{Ed25519Group, Identity, Password, Spake2};
use std::io::{Read, Write};
use std::net::{IpAddr, Shutdown, TcpStream};
use std::time::{Duration, Instant};

const MAGIC: &[u8; 8] = b"L8COLLAB";
const WIRE_VERSION: u8 = 1;
const PATTERN: &str = "Noise_NNpsk0_25519_ChaChaPoly_SHA256";
const HOST: &[u8] = b"l8editor collab host";
const GUEST: &[u8] = b"l8editor collab guest";
const BY_CODE: u8 = 1;
const BY_TICKET: u8 = 2;
const WELCOME: u8 = 0;
const CLOSED: u8 = 1;
const OTHER_VERSION: u8 = 2;
const PAKE_BYTES: usize = 33;
const MAX_GREETING: usize = 256;
pub const TICKET_ID_BYTES: usize = 16;
pub const TICKET_KEY_BYTES: usize = 32;
pub const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(8);

#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Ticket {
    pub id: [u8; TICKET_ID_BYTES],
    pub key: [u8; TICKET_KEY_BYTES],
}

impl Ticket {
    pub fn new() -> Result<Self, String> {
        let mut ticket = Self { id: [0; TICKET_ID_BYTES], key: [0; TICKET_KEY_BYTES] };
        getrandom::fill(&mut ticket.id).and_then(|()| getrandom::fill(&mut ticket.key)).map_err(|_| "Zufallswerte nicht verfügbar")?;
        Ok(ticket)
    }
}

#[derive(Clone, Copy)]
pub enum Key {
    Code(Secret),
    Ticket(Ticket),
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Entry {
    Code(Secret),
    Ticket([u8; TICKET_ID_BYTES]),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refusal {
    Unreachable,
    Closed,
    WrongKey,
    OtherVersion,
}

pub trait Gate {
    fn attempt(&self, from: IpAddr) -> Option<Secret>;
    fn succeeded(&self, from: IpAddr);
    fn ticket_key(&self, id: &[u8; TICKET_ID_BYTES]) -> Option<[u8; TICKET_KEY_BYTES]>;
}

pub struct Tunnel {
    pub stream: TcpStream,
    pub noise: StatelessTransportState,
}

struct Timed {
    stream: TcpStream,
    deadline: Instant,
}

impl Timed {
    fn new(stream: TcpStream) -> std::io::Result<Self> {
        stream.set_write_timeout(Some(HANDSHAKE_TIMEOUT))?;
        Ok(Self { stream, deadline: Instant::now() + HANDSHAKE_TIMEOUT })
    }

    fn take<const N: usize>(&mut self) -> std::io::Result<[u8; N]> {
        let mut bytes = [0; N];
        self.fill(&mut bytes)?;
        Ok(bytes)
    }

    fn fill(&mut self, bytes: &mut [u8]) -> std::io::Result<()> {
        fill_until(&mut self.stream, bytes, self.deadline)
    }

    fn send(&mut self, bytes: &[u8]) -> std::io::Result<()> {
        self.stream.write_all(bytes)
    }

    fn refuse<T>(mut self, answer: u8, refusal: Refusal) -> Result<T, Refusal> {
        let _ = self.send(&[answer]);
        let _ = self.stream.shutdown(Shutdown::Write);
        Err(refusal)
    }

    fn greet(&mut self, noise: &mut HandshakeState) -> Result<(), Refusal> {
        let mut message = [0; MAX_GREETING];
        let length = noise.write_message(&[], &mut message)?;
        self.send(&[length as u8])?;
        self.send(&message[..length])?;
        Ok(())
    }

    fn hear(&mut self, noise: &mut HandshakeState) -> Result<(), Refusal> {
        let [length] = self.take::<1>()?;
        let mut message = [0; MAX_GREETING];
        let message = &mut message[..usize::from(length)];
        self.fill(message)?;
        noise.read_message(message, &mut [0; MAX_GREETING])?;
        Ok(())
    }

    fn finish(self, noise: HandshakeState) -> Result<Tunnel, Refusal> {
        self.stream.set_read_timeout(None)?;
        self.stream.set_nodelay(true)?;
        Ok(Tunnel { stream: self.stream, noise: noise.into_stateless_transport_mode()? })
    }
}

pub fn fill_until(stream: &mut TcpStream, mut bytes: &mut [u8], deadline: Instant) -> std::io::Result<()> {
    while !bytes.is_empty() {
        let left = deadline.checked_duration_since(Instant::now()).filter(|left| !left.is_zero()).ok_or(std::io::ErrorKind::TimedOut)?;
        stream.set_read_timeout(Some(left))?;
        match stream.read(bytes)? {
            0 => return Err(std::io::ErrorKind::UnexpectedEof.into()),
            count => bytes = &mut bytes[count..],
        }
    }
    Ok(())
}

impl From<std::io::Error> for Refusal {
    fn from(_: std::io::Error) -> Self {
        Self::Unreachable
    }
}

impl From<snow::Error> for Refusal {
    fn from(_: snow::Error) -> Self {
        Self::WrongKey
    }
}

pub fn knock(stream: TcpStream, key: &Key) -> Result<Tunnel, Refusal> {
    let mut line = Timed::new(stream)?;
    let mut preface = MAGIC.to_vec();
    preface.push(WIRE_VERSION);
    match key {
        Key::Code(_) => preface.push(BY_CODE),
        Key::Ticket(ticket) => {
            preface.push(BY_TICKET);
            preface.extend(ticket.id);
        }
    }
    line.send(&preface)?;
    match line.take::<1>()? {
        [WELCOME] => {}
        [OTHER_VERSION] => return Err(Refusal::OtherVersion),
        _ => return Err(Refusal::Closed),
    }
    let (secret, transcript) = match key {
        Key::Ticket(ticket) => (ticket.key, preface),
        Key::Code(code) => {
            let (exchange, sent) = Spake2::<Ed25519Group>::start_a(&Password::new(code), &Identity::new(GUEST), &Identity::new(HOST));
            line.send(&sent)?;
            let received = line.take::<PAKE_BYTES>()?;
            (agree(exchange, &received)?, [preface, sent, received.to_vec()].concat())
        }
    };
    let mut noise = builder(&secret, &transcript)?.build_initiator()?;
    line.greet(&mut noise)?;
    line.hear(&mut noise).map_err(|refusal| match (key, refusal) {
        (Key::Code(_), Refusal::Unreachable) => Refusal::WrongKey,
        (_, refusal) => refusal,
    })?;
    line.finish(noise)
}

pub fn answer(stream: TcpStream, gate: &dyn Gate) -> Result<(Tunnel, Entry), Refusal> {
    let from = stream.peer_addr()?.ip();
    let mut line = Timed::new(stream)?;
    let head = line.take::<{ MAGIC.len() + 2 }>()?;
    let (magic, version, mode) = (&head[..MAGIC.len()], head[MAGIC.len()], head[MAGIC.len() + 1]);
    if magic != MAGIC {
        return Err(Refusal::Closed);
    }
    if version != WIRE_VERSION {
        return line.refuse(OTHER_VERSION, Refusal::OtherVersion);
    }
    let (secret, transcript, entry) = match mode {
        BY_CODE => {
            let Some(code) = gate.attempt(from) else { return line.refuse(CLOSED, Refusal::Closed) };
            line.send(&[WELCOME])?;
            let received = line.take::<PAKE_BYTES>()?;
            let (exchange, sent) = Spake2::<Ed25519Group>::start_b(&Password::new(code), &Identity::new(GUEST), &Identity::new(HOST));
            line.send(&sent)?;
            (agree(exchange, &received)?, [head.to_vec(), received.to_vec(), sent].concat(), Entry::Code(code))
        }
        BY_TICKET => {
            let id = line.take::<TICKET_ID_BYTES>()?;
            let Some(key) = gate.ticket_key(&id) else { return line.refuse(CLOSED, Refusal::Closed) };
            line.send(&[WELCOME])?;
            (key, [head.to_vec(), id.to_vec()].concat(), Entry::Ticket(id))
        }
        _ => return Err(Refusal::Closed),
    };
    let mut noise = builder(&secret, &transcript)?.build_responder()?;
    line.hear(&mut noise)?;
    if matches!(entry, Entry::Code(_)) {
        gate.succeeded(from);
    }
    line.greet(&mut noise)?;
    Ok((line.finish(noise)?, entry))
}

fn agree(exchange: Spake2<Ed25519Group>, received: &[u8]) -> Result<[u8; TICKET_KEY_BYTES], Refusal> {
    exchange.finish(received).ok().and_then(|key| key.try_into().ok()).ok_or(Refusal::WrongKey)
}

fn builder<'a>(secret: &'a [u8; TICKET_KEY_BYTES], transcript: &'a [u8]) -> Result<Builder<'a>, Refusal> {
    let pattern = PATTERN.parse().map_err(|_| Refusal::Closed)?;
    Ok(Builder::new(pattern).psk(0, secret)?.prologue(transcript)?)
}
