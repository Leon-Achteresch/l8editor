use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use crate::Px;

const MIN_PIXELS: usize = 1 << 16;
const MAX_PIXELS: usize = (256 << 20) / size_of::<Px>();
const MAX_SLACK: usize = 8;
const IDLE: Duration = Duration::from_secs(2);

struct Spare {
    buffers: Vec<Vec<Px>>,
    pixels: usize,
    uses: u64,
    cleaning: bool,
}

static SPARE: Mutex<Spare> = Mutex::new(Spare::new());

impl Spare {
    const fn new() -> Spare {
        Spare { buffers: Vec::new(), pixels: 0, uses: 0, cleaning: false }
    }

    fn take(&mut self, len: usize) -> Option<Vec<Px>> {
        let fits = |b: &&Vec<Px>| b.capacity() >= len && b.capacity() - len <= len / MAX_SLACK;
        let size = self.buffers.iter().filter(fits).map(Vec::capacity).min()?;
        let index = self.buffers.iter().rposition(|b| b.capacity() == size)?;
        self.pixels -= size;
        self.uses += 1;
        Some(self.buffers.remove(index))
    }

    fn give(&mut self, buffer: Vec<Px>, limit: usize) -> Vec<Vec<Px>> {
        self.uses += 1;
        if buffer.capacity() > limit {
            return vec![buffer];
        }
        self.pixels += buffer.capacity();
        self.buffers.push(buffer);
        let mut dropped = vec![];
        while self.pixels > limit {
            let oldest = self.buffers.remove(0);
            self.pixels -= oldest.capacity();
            dropped.push(oldest);
        }
        dropped
    }
}

fn spare() -> MutexGuard<'static, Spare> {
    SPARE.lock().unwrap_or_else(PoisonError::into_inner)
}

fn reuse(len: usize) -> Option<Vec<Px>> {
    if len < MIN_PIXELS { None } else { spare().take(len) }
}

pub(crate) fn transparent(len: usize) -> Vec<Px> {
    let Some(mut buffer) = reuse(len) else { return vec![[0.0; 4]; len] };
    buffer.clear();
    buffer.resize(len, [0.0; 4]);
    buffer
}

pub(crate) fn unspecified(len: usize) -> Vec<Px> {
    let Some(mut buffer) = reuse(len) else { return vec![[0.0; 4]; len] };
    buffer.resize(len, [0.0; 4]);
    buffer
}

pub(crate) fn give_back(buffer: Vec<Px>) {
    if cfg!(target_arch = "wasm32") || buffer.capacity() < MIN_PIXELS {
        return;
    }
    let (dropped, clean) = {
        let mut spare = spare();
        let dropped = spare.give(buffer, MAX_PIXELS);
        (dropped, !std::mem::replace(&mut spare.cleaning, true))
    };
    drop(dropped);
    if clean && std::thread::Builder::new().name("pixel-buffers".into()).spawn(release_when_idle).is_err() {
        spare().cleaning = false;
    }
}

fn release_when_idle() {
    let mut seen = spare().uses;
    loop {
        std::thread::sleep(IDLE);
        let mut spare = spare();
        if spare.uses != seen {
            seen = spare.uses;
            continue;
        }
        let idle = std::mem::take(&mut spare.buffers);
        spare.pixels = 0;
        spare.cleaning = false;
        drop(spare);
        drop(idle);
        return;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_the_smallest_buffer_that_fits() {
        let mut spare = Spare::new();
        for len in [400, 100, 160, 150] {
            assert!(spare.give(Vec::with_capacity(len), 1000).is_empty());
        }
        assert_eq!(spare.take(145).map(|b| b.capacity()), Some(150));
        assert_eq!(spare.take(145).map(|b| b.capacity()), Some(160));
        assert_eq!(spare.take(145), None, "a much larger buffer stays for larger images");
        assert_eq!(spare.pixels, 500);
    }

    #[test]
    fn drops_the_oldest_buffers_over_the_limit() {
        let mut spare = Spare::new();
        for len in [300, 400, 500] {
            spare.give(Vec::with_capacity(len), 1000);
        }
        assert_eq!(spare.buffers.iter().map(Vec::capacity).collect::<Vec<_>>(), [400, 500]);
        assert_eq!(spare.pixels, 900);
        assert_eq!(spare.give(Vec::with_capacity(5000), 1000).len(), 1, "an oversized buffer is not kept and displaces nothing");
        assert_eq!(spare.pixels, 900);
    }
}
