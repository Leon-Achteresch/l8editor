use super::events::{self, Event};
use super::footage::{CANCELLED, Clip, NO_VIDEO};
use super::key_images::{self, KeyImages};
use super::music::{self, Beat};
use super::palette::{Histogram, Swatch};
use super::sample::{ANALYSIS_SIDE, Look, Sample};
use l8engine_engine::raster::Image;
use l8engine_engine::raster::cuts::{CutOpts, detect};
use rayon::prelude::*;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

pub const MAX_SECONDS: f64 = 60.0;
pub const MIN_SECONDS: f64 = 0.2;
const TIME_BUDGET: Duration = Duration::from_secs(45);
const BATCH: usize = 16;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Range {
    pub start: f64,
    pub end: f64,
}

impl Range {
    pub fn within(self, duration: f64) -> Self {
        let start = self.start.clamp(0.0, (duration - MIN_SECONDS).max(0.0));
        let end = self.end.clamp(start, duration).min(start + MAX_SECONDS).max((start + MIN_SECONDS).min(duration));
        Self { start, end }
    }

    pub fn seconds(self) -> f64 {
        self.end - self.start
    }
}

pub struct Analysis {
    pub size: (u32, u32),
    pub frame_rate: f64,
    pub duration: f64,
    pub range: Range,
    pub rate: f64,
    pub still: bool,
    pub complete: bool,
    pub samples: Vec<Sample>,
    pub activity: Vec<f32>,
    pub limit: f32,
    pub cuts: Vec<f64>,
    pub events: Vec<Event>,
    pub swatches: Vec<Swatch>,
    pub tones: usize,
    pub silent: bool,
    pub beat: Option<Beat>,
}

pub struct Job<'a> {
    pub cancel: &'a Arc<AtomicBool>,
    pub progress: &'a (dyn Fn(f64) + Sync),
    pub budget: Duration,
}

impl<'a> Job<'a> {
    pub fn new(cancel: &'a Arc<AtomicBool>, progress: &'a (dyn Fn(f64) + Sync)) -> Self {
        Self { cancel, progress, budget: TIME_BUDGET }
    }
}

pub fn run(clip: &Clip, range: Range, job: &Job) -> Result<Analysis, String> {
    let mut range = range.within(clip.duration());
    let rate = clip.sample_rate();
    let count = ((range.seconds() * rate).floor() as usize).max(1);
    let Read { samples, colors, complete } = read(clip, range.start, rate, count, job)?;
    if samples.len() < count {
        range.end = range.start + samples.len() as f64 / rate;
    }
    let scores: Vec<f32> = samples.iter().map(|sample| sample.break_score).collect();
    let cuts = detect(&scores, &CutOpts::default());
    let activity = events::activity(&samples, &cuts, rate);
    let audio = clip.audio(range.start, range.seconds(), music::RATE);
    if job.cancel.load(Ordering::Relaxed) {
        return Err(CANCELLED.into());
    }
    Ok(Analysis {
        size: clip.size(),
        frame_rate: clip.frame_rate(),
        duration: clip.duration(),
        range,
        rate,
        still: clip.is_still(),
        complete,
        limit: events::threshold(&activity),
        cuts: cuts.iter().map(|index| samples[*index].time).collect(),
        events: events::find(&samples, &activity, &cuts, rate),
        swatches: colors.swatches(),
        tones: colors.tones(),
        silent: music::is_silent(&audio),
        beat: music::beat(&audio),
        samples,
        activity,
    })
}

struct Read {
    samples: Vec<Sample>,
    colors: Histogram,
    complete: bool,
}

fn read(clip: &Clip, start: f64, rate: f64, count: usize, job: &Job) -> Result<Read, String> {
    let began = Instant::now();
    let mut samples = Vec::with_capacity(count);
    let mut colors = Histogram::default();
    let mut last: Option<Look> = None;
    let mut complete = true;
    for first in (0..count).step_by(BATCH) {
        if first > 0 && began.elapsed() > job.budget {
            complete = false;
            break;
        }
        let mut frames: Vec<(f64, Arc<Image>)> = Vec::with_capacity(BATCH);
        for index in first..(first + BATCH).min(count) {
            let time = start + (index as f64 + 0.5) / rate;
            match clip.frame(time, ANALYSIS_SIDE, job.cancel) {
                Ok(frame) => frames.push((time, frame)),
                Err(error) if error == CANCELLED || samples.is_empty() && frames.is_empty() => return Err(error),
                Err(_) => {
                    clip.reopen();
                    break;
                }
            }
        }
        let ended = frames.len() < BATCH.min(count - first);
        let looks: Vec<Look> = frames.par_iter().map(|(time, frame)| Look::of(*time, frame)).collect();
        for (_, frame) in &frames {
            colors.add(frame);
        }
        let linked: Vec<Sample> = (0..looks.len())
            .into_par_iter()
            .map(|index| match index.checked_sub(1).map(|before| &looks[before]).or(last.as_ref()) {
                Some(previous) => looks[index].after(previous),
                None => looks[index].sample.clone(),
            })
            .collect();
        samples.extend(linked);
        last = looks.into_iter().next_back().or(last);
        (job.progress)(samples.len() as f64 / count as f64);
        if ended {
            break;
        }
    }
    Ok(Read { samples, colors, complete })
}

pub fn key_images(analysis: &Analysis, count: usize) -> KeyImages {
    key_images::choose(&analysis.samples, &analysis.activity, analysis.limit, &analysis.events, count)
}

pub fn images(clip: &Clip, keys: &KeyImages, side: u32, cancel: &Arc<AtomicBool>) -> Result<(KeyImages, Vec<Arc<Image>>), String> {
    let mut times = keys.times();
    times.sort_by(f64::total_cmp);
    let mut images: Vec<(f64, Arc<Image>)> = Vec::with_capacity(times.len());
    let mut problem = NO_VIDEO.to_string();
    for time in times {
        match clip.frame(time, side, cancel) {
            Ok(image) => images.push((time, image)),
            Err(error) if error == CANCELLED => return Err(error),
            Err(error) => {
                problem = error;
                clip.reopen();
            }
        }
    }
    let find = |time: f64| images.iter().find(|(read, _)| *read == time).map(|(_, image)| image.clone());
    let readable = keys.only(|time| find(time).is_some());
    let ordered: Vec<Arc<Image>> = readable.times().into_iter().filter_map(find).collect();
    if ordered.is_empty() { Err(problem) } else { Ok((readable, ordered)) }
}

#[cfg(test)]
#[path = "analysis_tests.rs"]
mod tests;
