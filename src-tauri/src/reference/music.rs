pub const RATE: u32 = 11_025;
const HOP: usize = 128;
const BANDS: [f32; 3] = [150.0, 1_200.0, 5_000.0];
const MIN_BPM: f32 = 70.0;
const MAX_BPM: f32 = 180.0;
const MIN_SECONDS: f32 = 4.0;
const COMMON_BPM: f32 = 120.0;
const MIN_CONFIDENCE: f32 = 0.3;
const AUDIBLE_RISE: f32 = 0.1;
const SILENCE: f32 = 0.002;
const ON_BEAT_SECONDS: f64 = 0.07;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Beat {
    pub bpm: f32,
    pub offset: f64,
}

pub fn is_silent(mono: &[f32]) -> bool {
    (mono.iter().map(|value| value * value).sum::<f32>() / mono.len().max(1) as f32).sqrt() < SILENCE
}

pub fn beat(mono: &[f32]) -> Option<Beat> {
    if mono.len() < (MIN_SECONDS * RATE as f32) as usize || is_silent(mono) {
        return None;
    }
    let onsets = onsets(mono);
    let per_second = RATE as f32 / HOP as f32;
    let energy: f32 = onsets.iter().map(|value| value * value).sum();
    let correlation = |lag: usize| onsets.iter().zip(&onsets[lag..]).map(|(a, b)| a * b).sum::<f32>() / energy.max(f32::EPSILON);
    let lags = (per_second * 60.0 / MAX_BPM) as usize..=(per_second * 60.0 / MIN_BPM) as usize;
    let likelihood = |lag: usize| (-0.5 * (per_second * 60.0 / lag as f32 / COMMON_BPM).log2().powi(2)).exp();
    let score = |lag: usize| (correlation(lag) + 0.5 * correlation((lag * 2).min(onsets.len() - 1))) * likelihood(lag);
    let lag = lags.max_by(|a, b| score(*a).total_cmp(&score(*b)))?;
    if correlation(lag) < MIN_CONFIDENCE {
        return None;
    }
    let period = refine(lag, &score);
    Some(Beat { bpm: per_second * 60.0 / period, offset: f64::from(phase(&onsets, period) / per_second) })
}

pub fn on_beat(beat: Beat, times: &[f64]) -> f32 {
    let period = 60.0 / f64::from(beat.bpm);
    let hits = times.iter().filter(|time| {
        let position = (**time - beat.offset).rem_euclid(period);
        position.min(period - position) <= ON_BEAT_SECONDS
    });
    hits.count() as f32 / times.len().max(1) as f32
}

fn onsets(mono: &[f32]) -> Vec<f32> {
    let mut envelope = vec![0.0f32; mono.len() / HOP];
    let mut low = [0.0f32; BANDS.len()];
    let factors = BANDS.map(|cutoff| 1.0 - (-std::f32::consts::TAU * cutoff / RATE as f32).exp());
    let mut before = [0.0f32; BANDS.len()];
    for (hop, chunk) in mono.chunks_exact(HOP).enumerate() {
        let mut energy = [0.0f32; BANDS.len()];
        for sample in chunk {
            let mut under = 0.0;
            for band in 0..BANDS.len() {
                low[band] += (sample - low[band]) * factors[band];
                energy[band] += (low[band] - under).powi(2);
                under = low[band];
            }
        }
        for band in 0..BANDS.len() {
            let loud = (1.0 + 1_000.0 * (energy[band] / HOP as f32).sqrt()).ln();
            if hop > 0 {
                envelope[hop] += (loud - before[band] - AUDIBLE_RISE).max(0.0);
            }
            before[band] = loud;
        }
    }
    let envelope = widen(&envelope);
    let mean = envelope.iter().sum::<f32>() / envelope.len().max(1) as f32;
    envelope.iter().map(|value| value - mean).collect()
}

fn widen(envelope: &[f32]) -> Vec<f32> {
    let at = |index: Option<usize>| index.and_then(|index| envelope.get(index)).copied().unwrap_or(0.0);
    (0..envelope.len()).map(|index| at(index.checked_sub(1)) * 0.25 + envelope[index] * 0.5 + at(Some(index + 1)) * 0.25).collect()
}

fn refine(lag: usize, score: &dyn Fn(usize) -> f32) -> f32 {
    let (before, at, after) = (score(lag - 1), score(lag), score(lag + 1));
    let bend = before - 2.0 * at + after;
    if bend.abs() < f32::EPSILON { lag as f32 } else { lag as f32 + (0.5 * (before - after) / bend).clamp(-0.5, 0.5) }
}

fn phase(onsets: &[f32], period: f32) -> f32 {
    let strength = |start: usize| -> f32 {
        let beats = (0..).map(|beat| (start as f32 + beat as f32 * period).round() as usize).take_while(|index| *index < onsets.len());
        beats.map(|index| onsets[index]).sum()
    };
    (0..period as usize).max_by(|a, b| strength(*a).total_cmp(&strength(*b))).unwrap_or(0) as f32
}

#[cfg(test)]
#[path = "music_tests.rs"]
mod tests;
