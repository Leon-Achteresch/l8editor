use l8engine_text::{TextLayout, layout_doc};
use l8engine_time::{FrameRate, Tick};
use std::ops::Range;

use super::stage::{Area, Lettering};

const SHRINK: f64 = 0.92;
const LINE: f64 = 1.25;
const ASCENT: f64 = 0.93;
const DESCENT: f64 = 0.27;
const EARLIEST_BREAK: f64 = 0.55;
const SMALLEST: f64 = 6.0;

#[derive(Clone, Debug, PartialEq)]
pub struct Word {
    pub text: String,
    pub area: Area,
    pub line: usize,
}

#[derive(Clone, Debug)]
pub struct Page {
    pub text: String,
    pub size: f64,
    pub box_size: [f64; 2],
    pub words: Vec<Word>,
    pub bounds: Area,
    pub first: usize,
}

pub fn split(text: &str) -> Vec<Range<usize>> {
    let mut words = Vec::new();
    let mut start = None;
    for (index, c) in text.char_indices() {
        match (c.is_whitespace(), start) {
            (true, Some(from)) => {
                words.push(from..index);
                start = None;
            }
            (false, None) => start = Some(index),
            _ => {}
        }
    }
    words.extend(start.map(|from| from..text.len()));
    words
}

pub fn tidy(text: &str) -> String {
    let lines: Vec<String> = text.lines().map(|line| line.split_whitespace().collect::<Vec<_>>().join(" ")).filter(|line| !line.is_empty()).collect();
    lines.join("\n")
}

fn laid(style: &Lettering, text: &str, size: f64, width: f64, height: f64) -> TextLayout {
    layout_doc(&Lettering { size, ..*style }.boxed(text, width, height))
}

fn lines_that_fit(height: f64, size: f64) -> usize {
    ((height / (size * LINE)).floor() as usize).max(1)
}

fn widest_word(style: &Lettering, text: &str, size: f64) -> f64 {
    split(text).into_iter().filter_map(|range| text.get(range)).map(|word| width_of(style, word, size)).fold(0.0, f64::max)
}

pub fn width_of(style: &Lettering, text: &str, size: f64) -> f64 {
    let layout = layout_doc(&Lettering { size, ..*style }.doc(text));
    layout.line_boxes.iter().map(|line| line[2]).fold(0.0, f64::max)
}

fn largest(style: &Lettering, text: &str, area: [f64; 2], sizes: [f64; 2]) -> Option<f64> {
    let [low, high] = sizes;
    let mut size = high;
    while size >= low * 0.999 {
        if widest_word(style, text, size) <= area[0] && laid(style, text, size, area[0], area[1]).lines <= lines_that_fit(area[1], size) {
            return Some(size);
        }
        size *= SHRINK;
    }
    None
}

fn squeezed(style: &Lettering, text: &str, size: f64, width: f64) -> f64 {
    let widest = widest_word(style, text, size);
    if widest <= width { size } else { (size * width / widest * 0.99).max(SMALLEST) }
}

fn ends_sentence(word: &str) -> bool {
    word.trim_end_matches(['"', '“', '”', '»', '«', ')', '\'']).ends_with(['.', '!', '?', '…', ':', '。', '！', '？', '؟'])
}

fn page_break(words: &[&str], fits: usize) -> usize {
    if fits >= words.len() {
        return words.len();
    }
    let earliest = ((fits as f64 * EARLIEST_BREAK) as usize).max(1);
    (earliest..=fits).rev().find(|count| words.get(count - 1).is_some_and(|word| ends_sentence(word))).unwrap_or(fits)
}

fn measured(style: &Lettering, text: String, size: f64, width: f64, first: usize) -> Page {
    let height = size * LINE;
    let probe = laid(style, &text, size, width, height);
    let height = height * probe.lines.max(1) as f64;
    let layout = laid(style, &text, size, width, height);
    let shift = [-width / 2.0, -height / 2.0];
    let words: Vec<Word> = split(&text)
        .into_iter()
        .filter_map(|range| {
            let name = text.get(range.clone())?.to_string();
            let line = layout.layout.line_of(range.start);
            let baseline = f64::from(layout.layout.lines.get(line)?.baseline);
            let [left, _, right, _] = *layout.layout.selection_rects(range.start, range.end).first()?;
            let (left, right) = (f64::from(left), f64::from(right));
            Some(Word { text: name, line, area: Area::new(left + shift[0], baseline - size * ASCENT + shift[1], right - left, size * (ASCENT + DESCENT)) })
        })
        .collect();
    let bounds = words.iter().map(|word| word.area).reduce(joined).unwrap_or(Area::new(0.0, 0.0, 0.0, 0.0));
    Page { text, size, box_size: [width, height], words, bounds, first }
}

pub fn joined(a: Area, b: Area) -> Area {
    let (x, y) = (a.x.min(b.x), a.y.min(b.y));
    Area::new(x, y, a.right().max(b.right()) - x, a.bottom().max(b.bottom()) - y)
}

pub fn pages(style: &Lettering, text: &str, area: [f64; 2], sizes: [f64; 2]) -> Vec<Page> {
    let text = tidy(text);
    if text.is_empty() {
        return vec![];
    }
    if let Some(size) = largest(style, &text, area, sizes) {
        return vec![measured(style, text, size, area[0], 0)];
    }
    let size = sizes[0];
    let lines = lines_that_fit(area[1], size);
    let mut pages = Vec::new();
    let mut rest = text.as_str();
    let mut first = 0;
    while !rest.is_empty() {
        let ranges = split(rest);
        let words: Vec<&str> = ranges.iter().filter_map(|range| rest.get(range.clone())).collect();
        let layout = laid(style, rest, size, area[0], area[1]);
        let end = layout.layout.lines.get(lines).map_or(rest.len(), |line| line.range.start);
        let fits = ranges.iter().filter(|range| range.end <= end).count().max(1);
        let count = page_break(&words, fits);
        let cut = ranges.get(count).map_or(rest.len(), |range| range.start);
        let part = rest.get(..cut).unwrap_or(rest).trim_end().to_string();
        let size = squeezed(style, &part, size, area[0]);
        pages.push(measured(style, part, size, area[0], first));
        first += count;
        rest = rest.get(cut..).unwrap_or_default();
    }
    pages
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pace {
    Late,
    Steady,
    Early,
}

impl Pace {
    pub fn named(name: &str) -> Pace {
        match name {
            "steady" => Pace::Steady,
            "early" => Pace::Early,
            _ => Pace::Late,
        }
    }

    pub fn speed(self, start: f64, end: f64, progress: f64) -> f64 {
        match self {
            Pace::Steady => start + (end - start) * progress,
            Pace::Early => start + (end - start) * (1.0 - (1.0 - progress).powi(2)),
            Pace::Late => start * (end / start).powf(progress),
        }
    }
}

pub fn paced(count: usize, start: f64, end: f64, pace: Pace) -> Vec<f64> {
    let last = count.saturating_sub(1).max(1) as f64;
    let mut at = 0.0;
    let mut times = vec![0.0];
    for index in 0..count {
        at += 1.0 / pace.speed(start, end, index as f64 / last).max(0.01);
        times.push(at);
    }
    times
}

pub fn on_frames(times: &[f64], rate: FrameRate) -> Vec<f64> {
    let mut last = -1;
    times
        .iter()
        .map(|time| {
            let frame = rate.frame_at(rate.snap_nearest(Tick::from_seconds_f64(*time))).max(last + 1);
            last = frame;
            rate.tick_of(frame).seconds()
        })
        .collect()
}

pub fn weight(word: &str) -> f64 {
    let letters = word.chars().filter(|c| c.is_alphanumeric()).count() as f64;
    let pause = if ends_sentence(word) {
        5.0
    } else if word.ends_with([',', ';', '،', '、']) {
        2.0
    } else {
        0.0
    };
    letters.max(1.0) + 1.5 + pause
}
