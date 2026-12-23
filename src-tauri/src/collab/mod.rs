mod backup;
mod channel;
mod code;
pub mod commands;
mod delta;
mod desk;
pub mod guest;
mod handshake;
mod host;
mod media;
mod overlay;
mod own_path;
mod policy;
mod projection;
mod protocol;
pub mod route;
mod splice;
mod view;

#[cfg(test)]
pub mod tests;

use protocol::Seen;
use serde::Serialize;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

pub const GUEST_ONLY_LOOKS: &str = "In einer gemeinsamen Sitzung ändert die KI nur beim Gastgeber etwas.";

pub const PREVIEW_LIMIT: std::time::Duration = std::time::Duration::from_secs(5);

pub enum Notice {
    Status,
    Seen(Vec<Seen>),
    Changed,
}

pub type Report = Arc<dyn Fn(Notice) + Send + Sync>;

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn spawn(name: &str, work: impl FnOnce() + Send + 'static) -> Result<(), String> {
    std::thread::Builder::new()
        .name(name.into())
        .spawn(work)
        .map(drop)
        .map_err(|error| format!("Die gemeinsame Sitzung konnte nicht gestartet werden: {error}"))
}

fn encode<T: Serialize>(message: &T) -> Vec<u8> {
    serde_json::to_vec(message).unwrap_or_default()
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn unhex<const N: usize>(text: &str) -> Option<[u8; N]> {
    let digits: Vec<u8> = text.chars().map(|digit| digit.to_digit(16).map(|digit| digit as u8)).collect::<Option<_>>()?;
    let bytes: Vec<u8> = digits.chunks_exact(2).map(|pair| (pair[0] << 4) | pair[1]).collect();
    if digits.len() == N * 2 { bytes.try_into().ok() } else { None }
}
