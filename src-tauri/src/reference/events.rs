use super::sample::Sample;
use serde::{Deserialize, Serialize};

pub const SMOOTHING_SECONDS: f64 = 0.1;
const ACTIVE_SHARE: f32 = 0.12;
const MIN_ACTIVITY: f32 = 0.012;
const GAP_SECONDS: f64 = 0.1;
const MIN_EVENT_SECONDS: f64 = 0.08;
const LONG_EVENT_SECONDS: f64 = 2.5;
const EARLY: f32 = 0.42;
const LATE: f32 = 0.58;
const FLATNESS: f32 = 0.72;
const DIRECTIONAL: f32 = 0.55;
const RADIAL: f32 = 0.55;
const CONTENT_STEP: f32 = 0.03;
const REBOUND: f32 = 0.08;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Easing {
    Out,
    In,
    InOut,
    Linear,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Direction {
    Left,
    Right,
    Up,
    Down,
    ZoomIn,
    ZoomOut,
    Spin,
    Local,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum Effect {
    Builds,
    Clears,
    Transforms,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Event {
    pub start: f64,
    pub end: f64,
    pub peak: f64,
    pub strength: f32,
    pub easing: Easing,
    pub direction: Direction,
    pub effect: Effect,
    pub rebounds: bool,
    pub pulses: usize,
}

impl Event {
    pub fn seconds(&self) -> f64 {
        self.end - self.start
    }

    pub fn is_long(&self) -> bool {
        self.seconds() > LONG_EVENT_SECONDS
    }
}

pub fn activity(samples: &[Sample], cuts: &[usize], rate: f64) -> Vec<f32> {
    let raw: Vec<f32> = samples
        .iter()
        .enumerate()
        .map(|(index, sample)| if cuts.contains(&index) { neighbor(samples, cuts, index) } else { sample.change } * rate as f32)
        .collect();
    smooth(&raw, ((SMOOTHING_SECONDS * rate / 2.0).round() as usize).max(1))
}

fn neighbor(samples: &[Sample], cuts: &[usize], index: usize) -> f32 {
    samples.get(index + 1).filter(|_| !cuts.contains(&(index + 1))).map_or(0.0, |sample| sample.change)
}

fn smooth(values: &[f32], radius: usize) -> Vec<f32> {
    (0..values.len())
        .map(|index| {
            let window = &values[index.saturating_sub(radius)..(index + radius + 1).min(values.len())];
            window.iter().sum::<f32>() / window.len() as f32
        })
        .collect()
}

pub fn quantile(values: &[f32], share: f32) -> f32 {
    let mut sorted = values.to_vec();
    sorted.sort_by(f32::total_cmp);
    let index = ((sorted.len().saturating_sub(1)) as f32 * share).round() as usize;
    sorted.get(index).copied().unwrap_or(0.0)
}

pub fn threshold(activity: &[f32]) -> f32 {
    (quantile(activity, 0.95) * ACTIVE_SHARE).max(MIN_ACTIVITY)
}

pub fn find(samples: &[Sample], activity: &[f32], cuts: &[usize], rate: f64) -> Vec<Event> {
    let limit = threshold(activity);
    let gap = (GAP_SECONDS * rate).round() as usize;
    let mut runs: Vec<(usize, usize)> = Vec::new();
    for (index, value) in activity.iter().enumerate() {
        if *value < limit {
            continue;
        }
        match runs.last_mut() {
            Some((_, end)) if index - *end <= gap.max(1) && !cuts.iter().any(|cut| (*end + 1..=index).contains(cut)) => *end = index,
            _ => runs.push((index, index)),
        }
    }
    runs.into_iter()
        .map(|(start, end)| describe(samples, activity, cuts, start, end))
        .filter(|event| event.seconds() >= MIN_EVENT_SECONDS)
        .collect()
}

fn describe(samples: &[Sample], activity: &[f32], cuts: &[usize], start: usize, end: usize) -> Event {
    let shot_start = cuts.iter().copied().filter(|cut| *cut <= start).max().unwrap_or(0);
    let shot_end = cuts.iter().copied().filter(|cut| *cut > end).min().unwrap_or(samples.len()) - 1;
    let start = start + usize::from(cuts.contains(&start) && end > start);
    let curve = &activity[start..=end];
    let moving = &samples[start..=end];
    let peak = curve.iter().enumerate().max_by(|a, b| a.1.total_cmp(b.1)).map_or(0, |(index, _)| index);
    let first = &samples[start.saturating_sub(1).max(shot_start)];
    let last = &samples[(end + 1).min(shot_end)];
    Event {
        start: first.time,
        end: samples[end].time,
        peak: moving[peak].time,
        strength: curve[peak],
        easing: easing(curve),
        direction: direction(moving),
        effect: match last.content - first.content {
            step if step > CONTENT_STEP => Effect::Builds,
            step if step < -CONTENT_STEP => Effect::Clears,
            _ => Effect::Transforms,
        },
        rebounds: rebounds(moving, peak),
        pulses: pulses(curve),
    }
}

fn easing(curve: &[f32]) -> Easing {
    let total: f32 = curve.iter().sum();
    let span = (curve.len().max(2) - 1) as f32;
    let center = curve.iter().enumerate().map(|(index, value)| index as f32 * value).sum::<f32>() / total.max(f32::EPSILON) / span;
    let high = curve.iter().copied().fold(0.0, f32::max);
    if center < EARLY {
        Easing::Out
    } else if center > LATE {
        Easing::In
    } else if total / curve.len() as f32 > high * FLATNESS {
        Easing::Linear
    } else {
        Easing::InOut
    }
}

fn direction(moving: &[Sample]) -> Direction {
    let weight: f32 = moving.iter().map(|sample| sample.change).sum::<f32>().max(f32::EPSILON);
    let mean = |value: &dyn Fn(&Sample) -> f32| moving.iter().map(|sample| value(sample) * sample.change).sum::<f32>() / weight;
    let (x, y) = (mean(&|sample| sample.shift[0]), mean(&|sample| sample.shift[1]));
    let speed = mean(&|sample| sample.shift[0].hypot(sample.shift[1]));
    let (zoom, spin) = (mean(&|sample| sample.zoom), mean(&|sample| sample.spin));
    if zoom.abs() > RADIAL && zoom.abs() > spin.abs() {
        return if zoom > 0.0 { Direction::ZoomIn } else { Direction::ZoomOut };
    }
    if spin.abs() > RADIAL {
        return Direction::Spin;
    }
    if speed <= f32::EPSILON || x.hypot(y) < speed * DIRECTIONAL {
        return Direction::Local;
    }
    match (x.abs() > y.abs(), x > 0.0, y > 0.0) {
        (true, true, _) => Direction::Right,
        (true, false, _) => Direction::Left,
        (false, _, true) => Direction::Down,
        (false, _, false) => Direction::Up,
    }
}

fn rebounds(moving: &[Sample], peak: usize) -> bool {
    let along = moving[peak].shift;
    let speed = along[0].hypot(along[1]);
    if speed <= f32::EPSILON {
        return false;
    }
    let backwards = moving[peak..].iter().map(|sample| -(sample.shift[0] * along[0] + sample.shift[1] * along[1]) / speed);
    backwards.filter(|back| *back > speed * REBOUND).count() >= 2
}

fn pulses(curve: &[f32]) -> usize {
    let high = curve.iter().copied().fold(0.0, f32::max);
    let (mut count, mut valley, mut crest) = (0, 0.0f32, 0.0f32);
    let mut rising = true;
    for value in curve {
        if rising {
            crest = crest.max(*value);
            if *value < crest - high * 0.25 {
                count += 1;
                rising = false;
                valley = *value;
            }
        } else {
            valley = valley.min(*value);
            if *value > valley + high * 0.25 {
                rising = true;
                crest = *value;
            }
        }
    }
    (count + usize::from(rising)).max(1)
}

#[cfg(test)]
#[path = "events_tests.rs"]
mod tests;
