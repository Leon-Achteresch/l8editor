//! Where a recording is audible: loudness per 10 ms against a threshold taken from the recording.

use rayon::prelude::*;

pub const STEP: usize = 160;
const FLOOR_DB: f32 = -96.0;
const QUIETEST_THRESHOLD: f32 = -60.0;
const LOUDEST_THRESHOLD: f32 = -30.0;
const BELOW_SPEECH: f32 = 28.0;

pub struct Activity {
    audible: Vec<bool>,
}

fn level(samples: &[i16]) -> f32 {
    let sum: f32 = samples.iter().map(|s| (f32::from(*s) / 32768.0).powi(2)).sum();
    (10.0 * (sum / samples.len().max(1) as f32).max(1e-12).log10()).max(FLOOR_DB)
}

impl Activity {
    pub fn of(pcm: &[i16]) -> Activity {
        let db: Vec<f32> = pcm.par_chunks(STEP).map(level).collect();
        let mut sorted = db.clone();
        sorted.par_sort_unstable_by(f32::total_cmp);
        let loud = sorted.get(sorted.len() * 19 / 20).copied().unwrap_or(FLOOR_DB);
        let threshold = (loud - BELOW_SPEECH).clamp(QUIETEST_THRESHOLD, LOUDEST_THRESHOLD);
        Activity { audible: db.into_iter().map(|db| db > threshold).collect() }
    }

    pub fn len(&self) -> usize {
        self.audible.len()
    }

    pub fn next_audible(&self, from: usize) -> Option<usize> {
        self.audible.get(from..)?.iter().position(|a| *a).map(|i| from + i)
    }

    pub fn audible_steps(&self, from: usize, to: usize) -> usize {
        let to = to.min(self.audible.len());
        self.audible.get(from.min(to)..to).map_or(0, |steps| steps.iter().filter(|a| **a).count())
    }

    pub fn pauses(&self, from: usize, to: usize, shortest: usize) -> Vec<(usize, usize)> {
        let mut out: Vec<(usize, usize)> = vec![];
        for step in from..to.min(self.audible.len()) {
            if self.audible.get(step).copied().unwrap_or(true) {
                continue;
            }
            match out.last_mut() {
                Some(last) if last.1 == step => last.1 = step + 1,
                _ => out.push((step, step + 1)),
            }
        }
        out.retain(|(start, end)| end - start >= shortest);
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(steps: usize, level: f32) -> Vec<i16> {
        (0..steps * STEP).map(|i| ((i as f32 * 0.3).sin() * level * 32767.0) as i16).collect()
    }

    #[test]
    fn finds_sound_and_pauses() {
        let pcm = [tone(50, 0.0), tone(100, 0.3), tone(30, 0.001), tone(60, 0.2), tone(20, 0.0)].concat();
        let a = Activity::of(&pcm);
        assert_eq!((a.len(), a.next_audible(0), a.next_audible(150), a.next_audible(245)), (260, Some(50), Some(180), None));
        assert_eq!(a.audible_steps(0, 260), 160);
        assert_eq!(a.pauses(0, 900, 8), [(0, 50), (150, 180), (240, 260)]);
        assert_eq!(a.pauses(60, 245, 25), [(150, 180)]);
    }

    #[test]
    fn nothing_is_audible_in_silence_or_faint_noise() {
        for pcm in [vec![], vec![0; 16_000], tone(100, 0.0005)] {
            assert_eq!(Activity::of(&pcm).next_audible(0), None);
        }
    }
}
