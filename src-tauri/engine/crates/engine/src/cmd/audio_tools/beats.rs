use l8engine_color::Label;
use l8engine_project::Marker;
use serde_json::{Value, json};

use super::super::bad;
use super::activity::tick;
use super::mix::{one_layer, render};
use crate::{EngineError, Result, Session};

const RATE: u32 = 16_000;
const HOP: usize = 160;
const SLOWEST_BPM: f64 = 60.0;
const FASTEST_BPM: f64 = 180.0;
const PREFERRED_BPM: f64 = 120.0;
const SPLIT_HZ: [f64; 3] = [150.0, 800.0, 3000.0];
const MIN_SECONDS: f64 = 4.0;
const MIN_STRENGTH: f64 = 0.12;
const BEAT_COMMENT: &str = "Takt";

pub(super) struct Onsets {
    low: [f64; 3],
    energy: [f64; 4],
    before: [f64; 4],
    filled: usize,
    pub values: Vec<f64>,
}

impl Onsets {
    pub(super) fn new() -> Onsets {
        Onsets { low: [0.0; 3], energy: [0.0; 4], before: [0.0; 4], filled: 0, values: vec![] }
    }

    pub(super) fn feed(&mut self, stereo: &[f32]) {
        let mix = SPLIT_HZ.map(|hz| 1.0 - (-std::f64::consts::TAU * hz / f64::from(RATE)).exp());
        for frame in stereo.as_chunks::<2>().0 {
            let mono = f64::from(frame[0] + frame[1]) * 0.5;
            let mut below = 0.0;
            for band in 0..3 {
                self.low[band] += (mono - self.low[band]) * mix[band];
                let part = self.low[band] - below;
                self.energy[band] += part * part;
                below = self.low[band];
            }
            let rest = mono - below;
            self.energy[3] += rest * rest;
            self.filled += 1;
            if self.filled == HOP {
                let level = self.energy.map(|sum| (1.0 + 1e4 * (sum / HOP as f64)).ln());
                let rise = level.iter().zip(self.before).map(|(now, before)| (now - before).max(0.0)).sum();
                self.values.push(rise);
                self.before = level;
                self.energy = [0.0; 4];
                self.filled = 0;
            }
        }
    }
}

pub(super) fn grid(onsets: &[f64]) -> Option<(f64, Vec<f64>)> {
    let step = HOP as f64 / f64::from(RATE);
    if (onsets.len() as f64) * step < MIN_SECONDS {
        return None;
    }
    let mean = onsets.iter().sum::<f64>() / onsets.len() as f64;
    let flat: Vec<f64> = onsets.iter().map(|value| value - mean).collect();
    let power: f64 = flat.iter().map(|value| value * value).sum();
    if power <= 1e-9 {
        return None;
    }
    let at = |position: f64| {
        let index = position.floor();
        let part = position - index;
        let value = |i: f64| flat.get(i as usize).copied().unwrap_or(0.0);
        value(index) * (1.0 - part) + value(index + 1.0) * part
    };
    let similarity = |lag: f64| (0..flat.len().saturating_sub(lag.ceil() as usize + 1)).map(|i| flat[i] * at(i as f64 + lag)).sum::<f64>() / power;
    let mut best = (0.0, f64::MIN);
    let mut bpm = SLOWEST_BPM;
    while bpm <= FASTEST_BPM {
        let lag = 60.0 / bpm / step;
        let octaves = (bpm / PREFERRED_BPM).log2();
        let score = (similarity(lag) + 0.5 * similarity(lag * 2.0) + 0.25 * similarity(lag * 4.0)) * (-0.5 * (octaves / 0.9).powi(2)).exp();
        if score > best.1 {
            best = (bpm, score);
        }
        bpm += 0.25;
    }
    if best.1 < MIN_STRENGTH {
        return None;
    }
    let fit = |bpm: f64| {
        let lag = 60.0 / bpm / step;
        let mut top = (0.0, f64::MIN);
        let mut phase = 0.0;
        while phase < lag {
            let count = ((flat.len() as f64 - phase) / lag).floor().max(1.0);
            let sum: f64 = (0..count as usize).map(|beat| at(phase + beat as f64 * lag)).sum::<f64>() / count;
            if sum > top.1 {
                top = (phase, sum);
            }
            phase += 0.5;
        }
        top
    };
    let mut tuned = (best.0, fit(best.0));
    for offset in -40..=40 {
        let bpm = best.0 + f64::from(offset) * 0.02;
        let candidate = fit(bpm);
        if candidate.1 > tuned.1.1 {
            tuned = (bpm, candidate);
        }
    }
    let lag = 60.0 / tuned.0 / step;
    let mut beats = vec![];
    let mut position = tuned.1.0;
    while position < flat.len() as f64 {
        beats.push(position * step);
        position += lag;
    }
    Some((tuned.0, beats))
}

fn detect(s: &Session, p: &Value, cmd: &str) -> Result<(l8engine_project::ItemId, f64, Vec<f64>)> {
    let (cid, id) = one_layer(s, p, cmd)?;
    let mut onsets = Onsets::new();
    let span = render(s, cid, Some(&[id]), RATE, cmd, &mut |samples| onsets.feed(samples))?;
    let (bpm, beats) = grid(&onsets.values).ok_or_else(|| bad(cmd, "no steady beat found"))?;
    let start = span.start.seconds();
    Ok((cid, bpm, beats.into_iter().map(|beat| start + beat).collect()))
}

pub(in crate::cmd) fn is_beat(marker: &Marker) -> bool {
    marker.comment == BEAT_COMMENT && marker.label == Label::Aqua
}

pub(super) fn find(s: &mut Session, p: &Value) -> Result<Value> {
    let (_, bpm, beats) = detect(s, p, "audio.beats")?;
    Ok(json!({"bpm": bpm, "beats": beats}))
}

pub(super) fn mark(s: &mut Session, p: &Value) -> Result<Value> {
    const CMD: &str = "audio.markBeats";
    let every = p.get("every").and_then(Value::as_u64).unwrap_or(1);
    if !(1..=16).contains(&every) {
        return Err(bad(CMD, "every: 1 to 16 beats"));
    }
    let (cid, bpm, beats) = detect(s, p, CMD)?;
    let count = s.edit("Mark Beats", None, |project, _| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        let rate = comp.frame_rate;
        comp.markers.retain(|marker| !is_beat(marker));
        let mut count = 0;
        for beat in beats.iter().step_by(every as usize) {
            let time = rate.snap_nearest(tick(*beat));
            if time < comp.duration && !comp.markers.iter().any(|marker| marker.time == time) {
                comp.markers.push(Marker { time, comment: BEAT_COMMENT.into(), label: Label::Aqua, ..Default::default() });
                count += 1;
            }
        }
        comp.markers.sort_by_key(|marker| marker.time);
        Ok(count)
    })?;
    Ok(json!({"bpm": bpm, "markers": count}))
}
