use std::borrow::Cow;
use std::collections::VecDeque;
use std::ops::Range;
use std::sync::{Arc, Mutex, PoisonError};

use l8engine_project::ItemId;
use l8engine_time::Tick;

use super::{AudioSources, db_to_gain, mix_sources, sample_tick};

pub const CEILING_DB: f64 = -1.0;
const RELEASE_DB_PER_SECOND: f64 = 40.0;
const LONGEST_RELEASE_DB: f64 = 12.0;
const LARGEST_REDUCTION_DB: f32 = 90.0;
const LOOKAHEAD_SECONDS: f64 = 0.005;
const CHUNKS_PER_SECOND: u32 = 2;
const KEPT_CHUNKS: usize = 32;

#[derive(Clone)]
struct Chunk {
    place: (ItemId, u32, i64),
    needed: Option<Arc<[f32]>>,
}

#[derive(Default)]
pub struct MasterMix {
    chunks: Mutex<VecDeque<Chunk>>,
}

struct Mixed<'a> {
    sources: &'a AudioSources<'a>,
    comp: ItemId,
    first: i64,
    samples: &'a [f32],
}

impl Mixed<'_> {
    fn end(&self) -> i64 {
        self.first + (self.samples.len() / 2) as i64
    }

    fn at(&self, begin: i64, frames: usize) -> Cow<'_, [f32]> {
        if begin >= self.first && begin + frames as i64 <= self.end() {
            let offset = (begin - self.first) as usize * 2;
            return Cow::Borrowed(&self.samples[offset..offset + frames * 2]);
        }
        Cow::Owned(mix_sources(self.sources, self.comp, sample_tick(begin, self.sources.rate), frames))
    }
}

impl MasterMix {
    pub fn mix(&self, sources: &AudioSources<'_>, comp: ItemId, start: Tick, frames: usize) -> Vec<f32> {
        let mut out = mix_sources(sources, comp, start, frames);
        let rate = i64::from(sources.rate);
        if rate == 0 || frames == 0 {
            return out;
        }
        let first = start.to_units_floor(rate);
        if let Some(reduction) = self.reduction(&Mixed { sources, comp, first, samples: &out }) {
            for (frame, db) in out.as_chunks_mut::<2>().0.iter_mut().zip(reduction) {
                if db > 0.0 {
                    let gain = db_to_gain(-f64::from(db));
                    *frame = frame.map(|sample| sample * gain);
                }
            }
        }
        let ceiling = db_to_gain(CEILING_DB);
        for sample in &mut out {
            *sample = sample.clamp(-ceiling, ceiling);
        }
        out
    }

    fn reduction(&self, mixed: &Mixed<'_>) -> Option<Vec<f32>> {
        let rate = f64::from(mixed.sources.rate);
        let ahead = (LOOKAHEAD_SECONDS * rate).ceil() as usize;
        let fall = RELEASE_DB_PER_SECOND / rate;
        let history = (LONGEST_RELEASE_DB / fall).ceil() as usize + 1;
        let from = mixed.first - (ahead + history) as i64;
        let mut held = self.needed(mixed, from..mixed.end() + ahead as i64)?;
        let mut level = 0.0f64;
        for need in &mut held {
            level = (level.min(LONGEST_RELEASE_DB) - fall).max(f64::from(*need));
            *need = level as f32;
        }
        let held = &held[history..];
        let peaks = highest_ahead(held, ahead + 1);
        let ramp = attack_ramp(ahead + 1);
        Some(peaks.windows(ahead + 1).map(|window| window.iter().zip(&ramp).map(|(db, weight)| db * weight).sum()).collect())
    }

    fn needed(&self, mixed: &Mixed<'_>, span: Range<i64>) -> Option<Vec<f32>> {
        let length = i64::from((mixed.sources.rate / CHUNKS_PER_SECOND).max(1));
        let mut needed: Option<Vec<f32>> = None;
        for index in span.start.div_euclid(length).max(0)..=(span.end - 1).div_euclid(length) {
            let Some(chunk) = self.chunk(mixed, index, length) else { continue };
            let needed = needed.get_or_insert_with(|| vec![0.0; (span.end - span.start) as usize]);
            let begin = index * length;
            let (a, b) = (span.start.max(begin), span.end.min(begin + length));
            needed[(a - span.start) as usize..(b - span.start) as usize].copy_from_slice(&chunk[(a - begin) as usize..(b - begin) as usize]);
        }
        if let Some(own) = needed_reduction(mixed.samples) {
            let offset = (mixed.first - span.start) as usize;
            needed.get_or_insert_with(|| vec![0.0; (span.end - span.start) as usize])[offset..offset + own.len()].copy_from_slice(&own);
        }
        needed
    }

    fn chunk(&self, mixed: &Mixed<'_>, index: i64, length: i64) -> Option<Arc<[f32]>> {
        let place = (mixed.comp, mixed.sources.rate, index);
        let known = self.chunks.lock().unwrap_or_else(PoisonError::into_inner).iter().find(|chunk| chunk.place == place).cloned();
        if let Some(chunk) = known {
            return chunk.needed;
        }
        let needed = needed_reduction(&mixed.at(index * length, length as usize));
        let mut chunks = self.chunks.lock().unwrap_or_else(PoisonError::into_inner);
        chunks.push_back(Chunk { place, needed: needed.clone() });
        if chunks.len() > KEPT_CHUNKS {
            chunks.pop_front();
        }
        needed
    }
}

fn needed_reduction(samples: &[f32]) -> Option<Arc<[f32]>> {
    let ceiling = db_to_gain(CEILING_DB);
    if samples.iter().all(|sample| sample.abs() <= ceiling) {
        return None;
    }
    let over = |peak: f32| if peak > ceiling { (20.0 * (peak / ceiling).log10()).min(LARGEST_REDUCTION_DB) } else { 0.0 };
    Some(samples.as_chunks::<2>().0.iter().map(|[left, right]| over(left.abs().max(right.abs()))).collect())
}

fn highest_ahead(values: &[f32], length: usize) -> Vec<f32> {
    let mut rising: VecDeque<usize> = VecDeque::new();
    let mut highest = Vec::with_capacity(values.len());
    for (index, &value) in values.iter().enumerate() {
        while rising.back().is_some_and(|&last| values[last] <= value) {
            rising.pop_back();
        }
        rising.push_back(index);
        if index + 1 >= length {
            highest.push(values[rising[0]]);
            if rising[0] + length == index + 1 {
                rising.pop_front();
            }
        }
    }
    highest
}

fn attack_ramp(length: usize) -> Vec<f32> {
    let weight = |index: usize| (std::f64::consts::PI * (index as f64 + 1.0) / (length as f64 + 1.0)).sin().powi(2);
    let total: f64 = (0..length).map(weight).sum();
    (0..length).map(|index| (weight(index) / total) as f32).collect()
}
