use super::events::Event;
use super::sample::Sample;

const MAX_CANDIDATES: usize = 240;
const SAME_IMAGE: f32 = 0.008;
const CLOSING_SECONDS: f64 = 0.3;
const SEQUENCE: [f64; 3] = [0.2, 0.5, 0.9];
const MIN_SEQUENCE_SECONDS: f64 = 0.15;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct KeyImages {
    pub overview: Vec<f64>,
    pub sequence: Vec<f64>,
}

impl KeyImages {
    pub fn times(&self) -> Vec<f64> {
        self.overview.iter().chain(&self.sequence).copied().collect()
    }

    pub fn only(&self, keep: impl Fn(f64) -> bool) -> Self {
        let kept = |times: &[f64]| times.iter().copied().filter(|time| keep(*time)).collect();
        Self { overview: kept(&self.overview), sequence: kept(&self.sequence) }
    }
}

pub fn choose(samples: &[Sample], activity: &[f32], limit: f32, events: &[Event], count: usize) -> KeyImages {
    let sequence = sequence(events, samples.last().map_or(0.0, |sample| sample.time)).filter(|_| count > SEQUENCE.len()).unwrap_or_default();
    KeyImages { overview: overview(samples, activity, limit, count - sequence.len()), sequence }
}

fn sequence(events: &[Event], end: f64) -> Option<Vec<f64>> {
    let clear = events.iter().filter(|event| !event.is_long() && event.seconds() >= MIN_SEQUENCE_SECONDS);
    let closes = |event: &Event| event.end + CLOSING_SECONDS >= end;
    let event = clear.max_by(|a, b| closes(b).cmp(&closes(a)).then(a.strength.total_cmp(&b.strength)))?;
    Some(SEQUENCE.iter().map(|share| event.start + event.seconds() * share).collect())
}

fn overview(samples: &[Sample], activity: &[f32], limit: f32, count: usize) -> Vec<f64> {
    let calm: Vec<&Sample> = samples.iter().zip(activity).filter(|(_, activity)| **activity < limit).map(|(sample, _)| sample).collect();
    let pool: Vec<&Sample> = if calm.len() >= count { calm } else { samples.iter().collect() };
    let step = pool.len().div_ceil(MAX_CANDIDATES).max(1);
    let pool: Vec<&Sample> = pool.into_iter().step_by(step).collect();
    let Some(first) = pool.iter().max_by(|a, b| a.content.total_cmp(&b.content)) else { return Vec::new() };
    let mut chosen = vec![*first];
    let mut distances: Vec<f32> = pool.iter().map(|sample| difference(sample, first)).collect();
    while chosen.len() < count {
        let Some((index, far)) = distances.iter().copied().enumerate().max_by(|a, b| a.1.total_cmp(&b.1)) else { break };
        if far < SAME_IMAGE {
            break;
        }
        let next = pool[index];
        chosen.push(next);
        for (distance, sample) in distances.iter_mut().zip(&pool) {
            *distance = distance.min(difference(sample, next));
        }
    }
    let mut times: Vec<f64> = chosen.iter().map(|sample| sample.time).collect();
    times.sort_by(f64::total_cmp);
    times
}

fn difference(a: &Sample, b: &Sample) -> f32 {
    let total: f32 = a.tiny.iter().zip(&b.tiny).map(|(a, b)| a.iter().zip(b).map(|(a, b)| (a - b).abs()).sum::<f32>()).sum();
    total / (a.tiny.len().max(1) * 3) as f32
}

#[cfg(test)]
#[path = "key_images_tests.rs"]
mod tests;
