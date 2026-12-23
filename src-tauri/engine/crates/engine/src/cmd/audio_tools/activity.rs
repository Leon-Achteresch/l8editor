use l8engine_project::{ItemId, LayerId};
use l8engine_time::Tick;

use super::mix::render;
use crate::{Result, Session};

const RATE: u32 = 16_000;
const WINDOW: usize = 320;
const SILENCE_DB: f64 = -96.0;
const QUIETEST_THRESHOLD: f64 = -60.0;
const LOUDEST_THRESHOLD: f64 = -30.0;
const BELOW_SPEECH: f64 = 22.0;

pub(super) struct Levels {
    pub start: f64,
    pub end: f64,
    pub step: f64,
    pub db: Vec<f64>,
}

pub(super) fn levels(s: &Session, cid: ItemId, layers: &[LayerId], cmd: &str) -> Result<Levels> {
    let mut db = vec![];
    let mut sum = 0.0;
    let mut filled = 0;
    let span = render(s, cid, Some(layers), RATE, cmd, &mut |samples| {
        for frame in samples.as_chunks::<2>().0 {
            let mono = f64::from(frame[0] + frame[1]) * 0.5;
            sum += mono * mono;
            filled += 1;
            if filled == WINDOW {
                db.push((10.0 * (sum / WINDOW as f64).max(1e-12).log10()).max(SILENCE_DB));
                sum = 0.0;
                filled = 0;
            }
        }
    })?;
    Ok(Levels { start: span.start.seconds(), end: span.end.seconds(), step: WINDOW as f64 / f64::from(RATE), db })
}

impl Levels {
    pub(super) fn threshold(&self) -> f64 {
        let mut sorted = self.db.clone();
        sorted.sort_by(f64::total_cmp);
        let loud = sorted.get(sorted.len().saturating_mul(9) / 10).copied().unwrap_or(SILENCE_DB);
        (loud - BELOW_SPEECH).clamp(QUIETEST_THRESHOLD, LOUDEST_THRESHOLD)
    }

    pub(super) fn active(&self, threshold: f64, hold: f64, shortest: f64) -> Vec<(f64, f64)> {
        let mut out: Vec<(f64, f64)> = vec![];
        for (index, _) in self.db.iter().enumerate().filter(|(_, db)| **db > threshold) {
            let start = self.start + index as f64 * self.step;
            match out.last_mut() {
                Some(last) if start - last.1 <= hold + self.step * 0.5 => last.1 = start + self.step,
                _ => out.push((start, start + self.step)),
            }
        }
        out.retain(|(start, end)| end - start >= shortest);
        out
    }
}

pub(super) fn tick(seconds: f64) -> Tick {
    Tick::from_seconds_f64(seconds)
}
