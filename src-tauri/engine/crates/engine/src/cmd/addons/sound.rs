use l8engine_project::{ItemId, Project};
use l8engine_time::{FrameRate, Tick};
use std::sync::{Arc, Mutex, PoisonError};

use super::values::Values;
use super::words::{Pace, on_frames, paced, weight};
use crate::Session;

const RATE: u32 = 11_025;
const HOP: usize = 128;
const LONGEST: f64 = 300.0;
const SLOWEST: f64 = 70.0;
const FASTEST: f64 = 180.0;
const PREFERRED: f64 = 115.0;
const SURE: f64 = 0.16;
const LEAD: f64 = 0.3;
const QUIET: f64 = 0.02;
const PAUSE: f64 = 0.22;
const SHORTEST_SOUND: f64 = 0.08;
const DIVISIONS: [f64; 4] = [2.0, 1.0, 0.5, 0.25];

pub const NO_SOUND: &str = "Im Video ist hier kein Ton. Das Add-on nutzt das eigene Tempo.";
pub const NO_BEAT: &str = "In der Musik war kein klarer Takt zu erkennen. Das Add-on nutzt das eigene Tempo.";
pub const NO_SPEECH: &str = "Im Ton war keine Sprache zu erkennen. Das Add-on nutzt das eigene Tempo.";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Sound {
    pub beat: Option<Beat>,
    pub voice: Vec<[f64; 2]>,
    pub note: Option<&'static str>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Beat {
    pub first: f64,
    pub period: f64,
}

struct Heard {
    project: Arc<Project>,
    place: (ItemId, u64, bool),
    sound: Sound,
}

static HEARD: Mutex<Option<Heard>> = Mutex::new(None);

pub fn listen(s: &Session, values: &Values, comp: Option<ItemId>, start: f64) -> Sound {
    let sync = if values.has("sync") { values.text("sync") } else { "off" };
    let (Some(comp), true) = (comp, sync != "off") else {
        return Sound { note: (sync != "off").then_some(NO_SOUND), ..Default::default() };
    };
    let Some(length) = s.project.comp(comp).map(|c| (c.duration.seconds() - start).clamp(0.0, LONGEST)) else { return Sound::default() };
    let samples = (length * f64::from(RATE)) as usize;
    if samples < HOP * 8 || !l8engine_render::audio::comp_has_audio(&s.project, comp) {
        return Sound { note: Some(NO_SOUND), ..Default::default() };
    }
    let music = sync == "beat";
    let place = (comp, start.to_bits(), music);
    let mut heard = HEARD.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(known) = heard.as_ref().filter(|known| known.place == place && Arc::ptr_eq(&known.project, &s.project)) {
        return known.sound.clone();
    }
    let mix = l8engine_render::audio::mix_comp(&s.project, s.footage.as_ref(), s.expr.as_deref(), comp, Tick::from_seconds_f64(start), samples, RATE);
    let mono: Vec<f32> = mix.as_chunks::<2>().0.iter().map(|[left, right]| (left + right) * 0.5).collect();
    let sound = understand(&mono, music);
    *heard = Some(Heard { project: s.project.clone(), place, sound: sound.clone() });
    sound
}

pub fn understand(mono: &[f32], music: bool) -> Sound {
    let loudness = levels(mono);
    if loudness.iter().copied().fold(0.0, f64::max) < 1e-3 {
        return Sound { note: Some(NO_SOUND), ..Default::default() };
    }
    if music {
        let beat = beat_of(&loudness);
        return Sound { beat, note: beat.is_none().then_some(NO_BEAT), ..Default::default() };
    }
    let voice = voiced(&loudness);
    Sound { note: voice.is_empty().then_some(NO_SPEECH), voice, ..Default::default() }
}

fn levels(mono: &[f32]) -> Vec<f64> {
    mono.chunks(HOP).map(|chunk| (chunk.iter().map(|v| f64::from(*v).powi(2)).sum::<f64>() / chunk.len() as f64).sqrt()).collect()
}

fn hop_seconds() -> f64 {
    HOP as f64 / f64::from(RATE)
}

fn rises(loudness: &[f64]) -> Vec<f64> {
    let logged: Vec<f64> = loudness.iter().map(|v| (1.0 + 100.0 * v).ln()).collect();
    let raw: Vec<f64> = std::iter::once(0.0).chain(logged.windows(2).map(|pair| (pair[1] - pair[0]).max(0.0))).collect();
    let reach = (0.4 / hop_seconds()) as usize;
    let mut sum: f64 = raw.iter().take(reach).sum();
    raw.iter()
        .enumerate()
        .map(|(index, value)| {
            sum += raw.get(index + reach).copied().unwrap_or(0.0) - index.checked_sub(reach + 1).and_then(|i| raw.get(i)).copied().unwrap_or(0.0);
            (value - sum / (2 * reach + 1) as f64).max(0.0)
        })
        .collect()
}

fn alike(rises: &[f64], lag: f64) -> f64 {
    let whole = lag.floor() as usize;
    let part = lag - lag.floor();
    let later = |index: usize| {
        let (a, b) = (rises.get(index + whole).copied().unwrap_or(0.0), rises.get(index + whole + 1).copied().unwrap_or(0.0));
        a + (b - a) * part
    };
    rises.iter().take(rises.len().saturating_sub(whole + 1)).enumerate().map(|(index, value)| value * later(index)).sum()
}

fn beat_of(loudness: &[f64]) -> Option<Beat> {
    let sharp = rises(loudness);
    let rises: Vec<f64> = (0..sharp.len())
        .map(|i| {
            [-2i64, -1, 0, 1, 2]
                .iter()
                .zip([0.25, 0.7, 1.0, 0.7, 0.25])
                .map(|(d, w)| usize::try_from(i as i64 + d).ok().and_then(|k| sharp.get(k)).copied().unwrap_or(0.0) * w)
                .sum()
        })
        .collect();
    let mean = rises.iter().sum::<f64>() / rises.len().max(1) as f64;
    let rises: Vec<f64> = rises.into_iter().map(|v| v - mean).collect();
    let energy: f64 = rises.iter().map(|v| v * v).sum();
    let hop = hop_seconds();
    if energy <= 0.0 || rises.len() as f64 * hop < 2.0 {
        return None;
    }
    let mut best = (0.0, 0.0, 0.0);
    let mut tempo = SLOWEST;
    while tempo <= FASTEST {
        let lag = 60.0 / tempo / hop;
        let score = (alike(&rises, lag) + 0.5 * alike(&rises, lag * 2.0) + 0.25 * alike(&rises, lag * 4.0)) / energy / 1.75;
        let liked = score * (-0.5 * ((tempo / PREFERRED).log2() / 0.9).powi(2)).exp();
        if liked > best.0 {
            best = (liked, lag, score);
        }
        tempo += 0.25;
    }
    let (_, lag, score) = best;
    if score < SURE {
        return None;
    }
    let steps = lag.round().max(1.0) as usize;
    let strength = |offset: usize| -> f64 {
        let count = (rises.len() as f64 - offset as f64) / lag;
        (0..count.max(0.0) as usize).map(|beat| rises.get((offset as f64 + beat as f64 * lag).round() as usize).copied().unwrap_or(0.0)).sum()
    };
    let offset = (0..steps).max_by(|a, b| strength(*a).total_cmp(&strength(*b)))?;
    Some(Beat { first: offset as f64 * hop, period: lag * hop })
}

fn voiced(loudness: &[f64]) -> Vec<[f64; 2]> {
    let hop = hop_seconds();
    let mut sorted = loudness.to_vec();
    sorted.sort_by(f64::total_cmp);
    let share = |part: f64| sorted.get((sorted.len() as f64 * part) as usize).copied().unwrap_or(0.0);
    let (floor, peak) = (share(0.1), share(0.95));
    let limit = (floor + (peak - floor) * 0.18).max(peak * QUIET);
    let mut found: Vec<[f64; 2]> = Vec::new();
    for (index, value) in loudness.iter().enumerate() {
        if *value <= limit {
            continue;
        }
        let (from, to) = (index as f64 * hop, (index + 1) as f64 * hop);
        match found.last_mut() {
            Some(last) if from - last[1] <= PAUSE => last[1] = to,
            _ => found.push([from, to]),
        }
    }
    found.retain(|[from, to]| to - from >= SHORTEST_SOUND);
    found
}

fn spread(words: &[String], voice: &[[f64; 2]]) -> Vec<f64> {
    let total: f64 = voice.iter().map(|[from, to]| to - from).sum();
    let weights: Vec<f64> = words.iter().map(|word| weight(word)).collect();
    let sum: f64 = weights.iter().sum::<f64>().max(1e-9);
    let place = |share: f64| {
        let mut left = share * total;
        for [from, to] in voice {
            if left < to - from {
                return from + left;
            }
            left -= to - from;
        }
        voice.last().map_or(0.0, |segment| segment[1])
    };
    let mut done = 0.0;
    let mut times = vec![place(0.0)];
    for weight in weights {
        done += weight / sum;
        times.push(place(done.min(1.0)));
    }
    times
}

fn on_beat(count: usize, start: f64, end: f64, pace: Pace, beat: Beat) -> Vec<f64> {
    let last = count.saturating_sub(1).max(1) as f64;
    let mut at = 0.0;
    let mut times = vec![beat.first];
    for index in 0..count {
        let wanted = 1.0 / pace.speed(start, end, index as f64 / last).max(0.01) / beat.period;
        let step = DIVISIONS.into_iter().min_by(|a, b| (a / wanted).ln().abs().total_cmp(&(b / wanted).ln().abs())).unwrap_or(1.0);
        at = ((at / step).ceil() * step).max(at) + step;
        times.push(beat.first + at * beat.period);
    }
    times
}

pub struct Tempo {
    pub start: f64,
    pub end: f64,
    pub pace: Pace,
    pub lead: bool,
}

pub fn word_times(sound: &Sound, tempo: &Tempo, words: &[String], rate: FrameRate) -> Vec<f64> {
    let times = if !sound.voice.is_empty() {
        spread(words, &sound.voice)
    } else if let Some(beat) = sound.beat {
        on_beat(words.len(), tempo.start, tempo.end, tempo.pace, beat)
    } else {
        let lead = if tempo.lead { LEAD } else { 0.0 };
        paced(words.len(), tempo.start, tempo.end, tempo.pace).into_iter().map(|time| time + lead).collect()
    };
    on_frames(&times, rate)
}
