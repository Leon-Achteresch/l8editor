use super::palette::{distance, oklab};
use super::sample::Sample;
use l8engine_engine::raster::cuts::{CutOpts, detect};

const WIDE_CHANGE: f32 = 0.25;
const GROUND_STEP: f32 = 0.12;
const PEAK: f32 = 3.0;
const CLOSING_FRAMES: usize = 2;

pub fn cuts(samples: &[Sample]) -> Vec<usize> {
    let scores: Vec<f32> = samples.iter().map(|sample| sample.break_score).collect();
    let mut cuts = detect(&scores, &CutOpts::default());
    cuts.extend((1..samples.len()).filter(|index| ground_jumps(samples, *index)));
    cuts.sort_unstable();
    cuts.dedup();
    cuts.retain(|cut| cut + CLOSING_FRAMES < samples.len());
    cuts
}

fn ground_jumps(samples: &[Sample], index: usize) -> bool {
    let change = samples[index].change;
    let mut neighbors = [index - 1, index + 1].into_iter().filter_map(|neighbor| samples.get(neighbor));
    change > WIDE_CHANGE
        && neighbors.all(|neighbor| neighbor.change * PEAK < change)
        && ground_changes(&samples[index - 1], &samples[index])
}

pub fn ground_changes(before: &Sample, after: &Sample) -> bool {
    distance(oklab(before.background), oklab(after.background)) > GROUND_STEP
}

#[cfg(test)]
#[path = "shots_tests.rs"]
mod tests;
