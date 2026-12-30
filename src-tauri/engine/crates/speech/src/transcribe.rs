//! A whole recording: 30 s windows that move on to the last word heard, words fitted to the pauses.

use std::path::Path;

use rayon::{ThreadPool, ThreadPoolBuilder};
use serde::{Deserialize, Serialize};

use crate::activity::Activity;
use crate::decode::{Window, language_probabilities};
use crate::generation::Generation;
use crate::mel::{FRAMES, HOP, Mel};
use crate::model::{Cache, Network};
use crate::timing::Timed;
use crate::tokenizer::Tokenizer;
use crate::weights::Weights;
use crate::{Error, RATE, Result};

const STEPS_PER_SECOND: f64 = RATE as f64 / HOP as f64;
const LEAD: usize = 20;
const SHORTEST_SOUND: usize = 6;
const SHORTEST_REST: usize = 30;
const LONGEST_UNHEARD: usize = 100;
const SHORTEST_STEP: usize = 1_500;
const QUIET_REST: usize = 1_500;
const SHORT_PAUSE: usize = 8;
const PAUSE: usize = 20;
const LONG_PAUSE: usize = 50;
const SHORTEST_WORD: usize = 2;
const LANGUAGE_WINDOWS: usize = 3;
const SURE: f32 = 0.8;
const POSITIONS_TO_STEPS: usize = 2;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Word {
    pub start: f64,
    pub end: f64,
    pub text: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Segment {
    pub start: f64,
    pub end: f64,
    pub text: String,
    pub words: Vec<Word>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Transcript {
    pub language: Option<String>,
    pub duration: f64,
    pub segments: Vec<Segment>,
}

pub type Progress<'a> = dyn Fn(f64) -> bool + Sync + 'a;

pub struct Whisper {
    pool: ThreadPool,
    network: Network,
    generation: Generation,
    tokenizer: Tokenizer,
    mel: Mel,
}

struct Recording<'a> {
    pcm: &'a [i16],
    activity: Activity,
    loudest: f32,
}

type Encoded = Option<(usize, Cache)>;

struct Parts {
    texts: Vec<Vec<u32>>,
    next: usize,
    finished: bool,
}

fn split(tokens: &[u32], first_timestamp: u32, seek: usize, frames: usize) -> Parts {
    let time = |t: u32| t >= first_timestamp;
    let mut texts = vec![];
    let mut last = 0;
    for at in (1..tokens.len()).filter(|i| time(tokens[i - 1]) && time(tokens[*i])) {
        texts.push(tokens[last..at].to_vec());
        last = at;
    }
    let closed = matches!(tokens, [.., text, end] if !time(*text) && time(*end));
    if texts.is_empty() || closed {
        texts.push(tokens[last..].to_vec());
        last = 0;
    }
    let next = match last.checked_sub(1).and_then(|i| tokens.get(i)) {
        Some(end) => seek + (end - first_timestamp) as usize * POSITIONS_TO_STEPS,
        None => seek + frames,
    };
    texts.iter_mut().for_each(|t| t.retain(|t| !time(*t)));
    Parts { texts, next, finished: closed }
}

fn fit_to_pauses(words: &mut [Timed], activity: &Activity) {
    let (Some(from), Some(to)) = (words.first().map(|w| w.start), words.last().map(|w| w.end)) else { return };
    let mut pauses = activity.pauses(from.saturating_sub(PAUSE), to + PAUSE, SHORT_PAUSE);
    pauses.sort_by_key(|(start, end)| start.abs_diff(*end));
    for (start, end) in pauses {
        let gap = |at: usize| start.saturating_sub(at).max(at.saturating_sub(end));
        let reach = match end - start {
            LONG_PAUSE.. => usize::MAX,
            PAUSE.. => PAUSE * 2,
            _ => SHORT_PAUSE,
        };
        let edges = (0..=words.len()).map(|i| (i, words.get(i).map_or(to, |w| w.start)));
        let Some((edge, at)) = edges.min_by_key(|(_, at)| gap(*at)) else { continue };
        if gap(at) > reach {
            continue;
        }
        if let Some(word) = words.get_mut(edge) {
            word.start = end.min(word.end);
        }
        if let Some(word) = edge.checked_sub(1).and_then(|i| words.get_mut(i)) {
            word.end = start.max(word.start);
        }
    }
}

fn separate(words: &mut [Timed], from: usize, to: usize) {
    let mut before = from;
    for word in words.iter_mut() {
        word.start = word.start.clamp(before, to.max(before));
        word.end = word.end.clamp(word.start, to.max(word.start));
        before = word.end;
    }
    let mut first = 0;
    while first < words.len() {
        let mut last = first;
        while last + 1 < words.len() && words[last].end - words[first].start < SHORTEST_WORD * (last + 1 - first) {
            last += 1;
        }
        while first > 0 && words[last].end - words[first].start < SHORTEST_WORD * (last + 1 - first) {
            first -= 1;
        }
        let group = &mut words[first..=last];
        if group.len() > 1 {
            let start = group[0].start;
            let (span, count) = (group[group.len() - 1].end - start, group.len());
            for (i, word) in group.iter_mut().enumerate() {
                (word.start, word.end) = (start + span * i / count, start + span * (i + 1) / count);
            }
        }
        first = last + 1;
    }
}

fn heard_with_rest(total: usize, seek: usize) -> usize {
    if total + QUIET_REST >= FRAMES { FRAMES } else { (total.saturating_sub(seek) + QUIET_REST).next_multiple_of(POSITIONS_TO_STEPS) }
}

fn seconds(step: usize, duration: f64) -> f64 {
    (step as f64 / STEPS_PER_SECOND).min(duration)
}

fn segment(words: &[Timed], duration: f64) -> Option<Segment> {
    let words: Vec<Word> = words
        .iter()
        .map(|w| Word { start: seconds(w.start, duration), end: seconds(w.end, duration), text: w.text.trim().to_string() })
        .filter(|w| !w.text.is_empty())
        .collect();
    Some(Segment { start: words.first()?.start, end: words.last()?.end, text: String::new(), words })
}

impl Whisper {
    pub fn load(weights: &Path, vocabulary: &[u8], generation: Generation) -> Result<Whisper> {
        let mut weights = Weights::open(weights)?;
        let network = Network::load(&mut weights, &generation.alignment_heads)?;
        let mel = Mel::new(network.bands)?;
        let threads = std::thread::available_parallelism().map_or(1, |n| n.get().div_ceil(2));
        let pool = ThreadPoolBuilder::new().num_threads(threads).thread_name(|i| format!("speech-{i}")).build().map_err(|e| Error::Compute(e.to_string()))?;
        Ok(Whisper { pool, tokenizer: Tokenizer::parse(vocabulary, generation.end)?, network, generation, mel })
    }

    fn encode(&self, recording: &Recording<'_>, (seek, frames): (usize, usize), count: usize, keep_going: &dyn Fn() -> bool) -> Result<Cache> {
        let heard = recording.pcm.get(..(seek + frames) * HOP).unwrap_or(recording.pcm);
        self.network.encode(&self.mel.normalized(heard, seek, count, recording.loudest)?, keep_going)
    }

    fn detect(&self, recording: &Recording<'_>, keep_going: &dyn Fn() -> bool) -> Result<(String, Encoded)> {
        let total = recording.activity.len();
        let mut starts: Vec<usize> = vec![];
        for part in 0..LANGUAGE_WINDOWS {
            let Some(audible) = recording.activity.next_audible(total * part / LANGUAGE_WINDOWS) else { break };
            if starts.last().is_none_or(|last| audible >= last + FRAMES) {
                starts.push(audible.saturating_sub(LEAD));
            }
        }
        let mut sum = vec![0.0f32; self.generation.languages().count()];
        let mut first = None;
        for (count, start) in starts.into_iter().enumerate() {
            let mut cache = self.encode(recording, (start, FRAMES), heard_with_rest(recording.activity.len(), start), keep_going)?;
            let found = language_probabilities(&self.network, &self.generation, &mut cache)?;
            sum.iter_mut().zip(found).for_each(|(a, b)| *a += b);
            first.get_or_insert((start, cache));
            if sum.iter().copied().fold(0.0, f32::max) > SURE * (count + 1) as f32 {
                break;
            }
        }
        let best = self.generation.languages().zip(sum).max_by(|a, b| a.1.total_cmp(&b.1));
        Ok((best.map(|((code, _), _)| code.to_string()).ok_or_else(|| Error::Weights("no languages".into()))?, first))
    }

    pub fn transcribe(&self, pcm: &[i16], language: Option<&str>, progress: &Progress<'_>) -> Result<Transcript> {
        self.pool.install(|| self.listen(pcm, language, progress))
    }

    fn listen(&self, pcm: &[i16], language: Option<&str>, progress: &Progress<'_>) -> Result<Transcript> {
        let duration = pcm.len() as f64 / f64::from(RATE);
        let mut out = Transcript { language: None, duration, segments: vec![] };
        if language.is_some_and(|code| self.generation.language(code).is_none()) {
            return Err(Error::Input(format!("unknown language `{}`", language.unwrap_or_default())));
        }
        let activity = Activity::of(pcm);
        let total = activity.len();
        if activity.audible_steps(0, total) < SHORTEST_SOUND {
            return Ok(out);
        }
        let recording = Recording { pcm, activity, loudest: self.mel.loudest(pcm)? };
        let (code, mut ready) = match language {
            Some(code) => (code.to_string(), None),
            None => self.detect(&recording, &|| progress(0.0))?,
        };
        let token = self.generation.language(&code).ok_or_else(|| Error::Input(format!("unknown language `{code}`")))?;
        let window = Window {
            network: &self.network,
            generation: &self.generation,
            tokenizer: &self.tokenizer,
            prompt: [self.generation.start, token, self.generation.transcribe()],
            language: &code,
        };
        let mut seek = 0;
        let mut crept = false;
        while let Some(audible) = recording.activity.next_audible(seek) {
            seek = seek.max(audible.saturating_sub(LEAD));
            let keep_going = || progress(seconds(seek, duration));
            if !keep_going() {
                return Err(Error::Cancelled);
            }
            let most = if crept { SHORTEST_STEP } else { FRAMES };
            let (found, next) = self.window(&window, &recording, (seek, most), ready.take(), &keep_going)?;
            for words in found {
                if let Some(mut segment) = segment(&words, duration) {
                    segment.text = words.iter().map(|w| w.text.as_str()).collect::<String>().trim().to_string();
                    out.segments.push(segment);
                }
            }
            (seek, crept) = advance((seek, most), next, total);
        }
        if !out.segments.is_empty() {
            out.language = Some(code);
        }
        Ok(out)
    }

    fn window(
        &self,
        window: &Window<'_>,
        recording: &Recording<'_>,
        (seek, most): (usize, usize),
        ready: Encoded,
        keep_going: &dyn Fn() -> bool,
    ) -> Result<(Vec<Vec<Timed>>, usize)> {
        let frames = most.min(recording.activity.len() - seek);
        let nothing = (vec![], seek + frames);
        let remainder = seek > 0 && frames < SHORTEST_REST;
        if remainder || recording.activity.audible_steps(seek, seek + frames) < SHORTEST_SOUND {
            return Ok(nothing);
        }
        let mut cache = match ready {
            Some((at, cache)) if at == seek => cache,
            _ => self.encode(recording, (seek, frames), heard_with_rest(recording.activity.len(), seek), keep_going)?,
        };
        let mut decoded = window.greedy(&mut cache, keep_going)?;
        if decoded.failed() && !cache.is_whole() {
            cache = self.encode(recording, (seek, frames), FRAMES, keep_going)?;
            decoded = window.greedy(&mut cache, keep_going)?;
        }
        let decoded = window.warmer(decoded, &mut cache, keep_going)?;
        if decoded.silent() {
            return Ok(nothing);
        }
        let parts = split(&decoded.tokens, self.generation.first_timestamp(), seek, frames);
        let text: Vec<u32> = parts.texts.concat();
        let mut words = window.align(&mut cache, &text, frames)?;
        for word in &mut words {
            word.start += seek;
            word.end += seek;
        }
        fit_to_pauses(&mut words, &recording.activity);
        separate(&mut words, seek, seek + frames);
        let mut words = words.into_iter();
        let mut segments = vec![];
        let mut wanted = 0;
        let mut taken = 0;
        for text in &parts.texts {
            wanted += text.len();
            let mut segment = vec![];
            while taken < wanted {
                let Some(word) = words.next() else { break };
                taken += word.tokens;
                segment.push(word);
            }
            let probability = segment.iter().map(|w: &Timed| w.probability).sum::<f32>() / segment.len().max(1) as f32;
            segments.push(if decoded.believable(probability) { segment } else { vec![] });
        }
        let last = segments.iter().flatten().last().map_or(0, |w| w.end);
        let unheard = !parts.finished || recording.activity.audible_steps(last, seek + frames) > LONGEST_UNHEARD;
        let next = if last > seek && unheard { last } else { parts.next };
        Ok((segments, if next > seek { next } else { seek + frames }))
    }
}

fn advance((seek, heard): (usize, usize), next: usize, total: usize) -> (usize, bool) {
    let end = (seek + heard).min(total);
    if heard >= FRAMES {
        (next, next < (seek + SHORTEST_STEP).min(total))
    } else {
        (if next >= seek + heard / 2 { next } else { end }, false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const T: u32 = 50364;

    fn word(start: usize, end: usize) -> Timed {
        Timed { text: " wort".into(), tokens: 1, start, end, probability: 1.0 }
    }

    fn spans(words: &[Timed]) -> Vec<(usize, usize)> {
        words.iter().map(|w| (w.start, w.end)).collect()
    }

    fn sound(parts: &[(usize, bool)]) -> Activity {
        let pcm: Vec<i16> = parts.iter().flat_map(|(steps, loud)| (0..steps * HOP).map(|i| if *loud && i % 2 == 0 { 9000 } else { 0 })).collect();
        Activity::of(&pcm)
    }

    #[test]
    fn a_window_moves_on_to_the_last_closed_segment() {
        let open = split(&[T, 5, 6, T + 100, T + 110, 7, T + 1200, T + 1200, 8, 9], T, 6000, 3000);
        assert_eq!((open.texts, open.next, open.finished), (vec![vec![5, 6], vec![7]], 6000 + 2400, false));
        let closed = split(&[T, 5, T + 100, T + 110, 7, T + 1200], T, 6000, 2500);
        assert_eq!((closed.texts, closed.next, closed.finished), (vec![vec![5], vec![7]], 8500, true));
        let plain = split(&[T, 5, 6], T, 0, 3000);
        assert_eq!((plain.texts, plain.next, plain.finished), (vec![vec![5, 6]], 3000, false));
        assert_eq!(split(&[], T, 300, 200).next, 500);
    }

    #[test]
    fn stray_words_in_music_neither_slow_the_search_nor_hide_speech() {
        let total = 18_000;
        let (mut seek, mut crept, mut windows) = (0, false, 0);
        while seek < total {
            let most = if crept { SHORTEST_STEP } else { FRAMES };
            let heard = seek + 4;
            let (next, short) = advance((seek, most), heard, total);
            assert!(next == heard || next == (seek + most).min(total), "{seek}: the sound up to {next} was not listened to on its own");
            (seek, crept, windows) = (next, short, windows + 1);
        }
        assert!(windows <= 26, "{windows} windows for three minutes");
        assert_eq!(advance((3_000, FRAMES), 3_200, total), (3_200, true));
        assert_eq!(advance((3_200, SHORTEST_STEP), 4_600, total), (4_600, false), "a cut word is heard again");
        assert_eq!(advance((17_000, FRAMES), 18_000, total), (18_000, false));
    }

    #[test]
    fn word_edges_move_to_the_pause_beside_them() {
        let activity = sound(&[(20, false), (80, true), (60, false), (100, true), (10, false), (30, true), (40, false)]);
        let mut words = vec![word(0, 60), word(60, 130), word(130, 205), word(205, 255), word(255, 340)];
        fit_to_pauses(&mut words, &activity);
        assert_eq!(spans(&words), [(20, 60), (60, 100), (160, 205), (205, 260), (270, 300)]);
        fit_to_pauses(&mut [], &activity);
    }

    #[test]
    fn words_never_overlap_or_vanish_or_leave_the_recording() {
        let mut words = vec![word(5, 9), word(9, 9), word(9, 9), word(7, 30), word(29, 60), word(60, 60)];
        separate(&mut words, 0, 50);
        let mut before = 0;
        for (start, end) in spans(&words) {
            assert!(start >= before && end >= start + SHORTEST_WORD && end <= 50, "{:?}", spans(&words));
            before = end;
        }
        let mut crowded = vec![word(50, 50); 4];
        separate(&mut crowded, 0, 50);
        assert!(spans(&crowded).iter().all(|(a, b)| a <= b && *b <= 50));
    }

    #[test]
    fn only_short_recordings_get_a_shorter_window() {
        assert_eq!((heard_with_rest(501, 0), heard_with_rest(501, 200)), (2_002, 1_802));
        assert_eq!((heard_with_rest(1_498, 0), heard_with_rest(1_499, 0)), (2_998, FRAMES));
        assert_eq!((heard_with_rest(1_500, 1_400), heard_with_rest(90_000, 89_900)), (FRAMES, FRAMES));
    }

    #[test]
    fn seconds_stay_inside_the_recording() {
        assert_eq!((seconds(1234, 60.0), seconds(1234, 12.3)), (12.34, 12.3));
        let part = segment(&[word(100, 150), Timed { text: "  ".into(), ..word(150, 160) }], 1.4).unwrap();
        assert_eq!((part.start, part.end, part.words.len()), (1.0, 1.4, 1));
        assert!(segment(&[], 1.0).is_none());
    }
}
