//! Choosing the tokens of one 30 s window: Whisper's timestamp rules, greedy first, sampling when
//! the result repeats itself or is improbable.

use crate::generation::Generation;
use crate::model::{Cache, Network};
use crate::tokenizer::Tokenizer;
use crate::{Error, Result};

const MAX_TOKENS: usize = 224;
const WARMER: [f32; 2] = [0.4, 0.8];
const REPETITIVE: f32 = 2.4;
const IMPROBABLE: f32 = -1.0;
const NO_SPEECH: f32 = 0.6;
const LEAST_PROBABLE: f32 = 0.25;
const NO_SPEECH_DOUBT: f32 = 0.6;
const FAILED_PROBABLE: f32 = 0.7;

#[derive(Clone, Debug)]
pub struct Decoded {
    pub tokens: Vec<u32>,
    pub logprob: f32,
    pub no_speech: f32,
    pub repetition: f32,
}

impl Decoded {
    pub fn silent(&self) -> bool {
        self.no_speech > NO_SPEECH && self.failed()
    }

    pub fn failed(&self) -> bool {
        self.repetition > REPETITIVE || self.logprob < IMPROBABLE
    }

    pub fn believable(&self, probability: f32) -> bool {
        let needed = LEAST_PROBABLE + NO_SPEECH_DOUBT * self.no_speech;
        probability >= if self.failed() { needed.max(FAILED_PROBABLE) } else { needed }
    }
}

pub struct Window<'a> {
    pub network: &'a Network,
    pub generation: &'a Generation,
    pub tokenizer: &'a Tokenizer,
    pub prompt: [u32; 3],
    pub language: &'a str,
}

pub fn log_softmax(logits: &mut [f32]) {
    let max = logits.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    let sum: f32 = logits.iter().map(|v| (v - max).exp()).sum();
    let shift = max + sum.ln();
    logits.iter_mut().for_each(|v| *v -= shift);
}

fn block(logits: &mut [f32], from: u32, to: u32) {
    let to = (to as usize).min(logits.len());
    if let Some(range) = logits.get_mut(from as usize..to) {
        range.fill(f32::NEG_INFINITY);
    }
}

fn rules(logits: &mut [f32], sampled: &[u32], g: &Generation) {
    let first = g.first_timestamp();
    let all = logits.len() as u32;
    for token in g.suppress_tokens.iter().chain([&g.no_timestamps]).chain(if sampled.is_empty() { g.begin_suppress_tokens.as_slice() } else { &[] }) {
        block(logits, *token, token + 1);
    }
    let Some(last) = sampled.last() else {
        block(logits, 0, first);
        block(logits, first + g.latest_start + 1, all);
        return;
    };
    let after_timestamp = *last >= first;
    let paired = sampled.iter().rev().nth(1).is_none_or(|t| *t >= first);
    if after_timestamp && paired {
        block(logits, first, all);
    } else if after_timestamp {
        block(logits, 0, g.end);
    }
    if let Some(latest) = sampled.iter().rev().find(|t| **t >= first) {
        block(logits, first, if after_timestamp && !paired { *latest } else { latest + 1 });
    }
    let (text, times) = logits.split_at(first as usize);
    let max = times.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    let time = max + times.iter().map(|v| (v - max).exp()).sum::<f32>().ln();
    if max.is_finite() && time > text.iter().copied().fold(f32::NEG_INFINITY, f32::max) {
        block(logits, 0, first);
    }
}

struct Dice(u64);

impl Dice {
    fn roll(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 40) as f32 / (1u64 << 24) as f32
    }
}

fn choose(logprobs: &[f32], temperature: f32, dice: &mut Dice) -> usize {
    if temperature > 0.0 {
        let mut heated: Vec<f32> = logprobs.iter().map(|v| v / temperature).collect();
        log_softmax(&mut heated);
        let mut left = dice.roll();
        for (token, value) in heated.iter().enumerate() {
            left -= value.exp();
            if left <= 0.0 && value.is_finite() {
                return token;
            }
        }
    }
    logprobs.iter().enumerate().max_by(|a, b| a.1.total_cmp(b.1)).map_or(0, |(token, _)| token)
}

pub fn repetition(text: &str) -> f32 {
    if text.is_empty() { 0.0 } else { text.len() as f32 / miniz_oxide::deflate::compress_to_vec_zlib(text.as_bytes(), 6).len() as f32 }
}

impl Window<'_> {
    fn attempt(&self, cache: &mut Cache, temperature: f32, keep_going: &dyn Fn() -> bool) -> Result<Decoded> {
        cache.restart();
        let (hidden, _) = self.network.decode(&self.prompt, cache, &[])?;
        let mut start = self.network.logits(&hidden.narrow(0, 0, 1)?)?;
        log_softmax(&mut start);
        let no_speech = start.get(self.generation.no_speech() as usize).copied().unwrap_or(f32::NEG_INFINITY).exp();
        let mut logits = self.network.logits(&hidden)?;
        let (mut tokens, mut sum, mut dice) = (vec![], 0.0, Dice(0x9e37_79b9_7f4a_7c15));
        for _ in 0..MAX_TOKENS {
            rules(&mut logits, &tokens, self.generation);
            log_softmax(&mut logits);
            let token = choose(&logits, temperature, &mut dice);
            sum += logits.get(token).copied().unwrap_or(f32::NEG_INFINITY);
            if token as u32 == self.generation.end {
                break;
            }
            if !keep_going() {
                return Err(Error::Cancelled);
            }
            tokens.push(token as u32);
            logits = self.network.logits(&self.network.decode(&[token as u32], cache, &[])?.0)?;
        }
        let repetition = repetition(self.tokenizer.text(&tokens).trim());
        Ok(Decoded { logprob: sum / (tokens.len() + 1) as f32, tokens, no_speech, repetition })
    }

    pub fn greedy(&self, cache: &mut Cache, keep_going: &dyn Fn() -> bool) -> Result<Decoded> {
        self.attempt(cache, 0.0, keep_going)
    }

    pub fn warmer(&self, mut best: Decoded, cache: &mut Cache, keep_going: &dyn Fn() -> bool) -> Result<Decoded> {
        for temperature in WARMER {
            if !best.failed() || best.silent() {
                break;
            }
            best = self.attempt(cache, temperature, keep_going)?;
        }
        Ok(best)
    }
}

pub fn language_probabilities(network: &Network, generation: &Generation, cache: &mut Cache) -> Result<Vec<f32>> {
    cache.restart();
    let logits = network.logits(&network.decode(&[generation.start], cache, &[])?.0)?;
    let mut picked: Vec<f32> = generation.languages().map(|(_, id)| logits.get(id as usize).copied().unwrap_or(f32::NEG_INFINITY)).collect();
    log_softmax(&mut picked);
    Ok(picked.into_iter().map(f32::exp).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::generation::tests::sample;

    const FIRST: u32 = 50364;
    const ALL: usize = 51865;

    fn allowed(sampled: &[u32], logits: impl Fn(u32) -> f32) -> Vec<u32> {
        let mut values: Vec<f32> = (0..ALL as u32).map(logits).collect();
        rules(&mut values, sampled, &sample());
        values.iter().enumerate().filter(|(_, v)| v.is_finite()).map(|(i, _)| i as u32).collect()
    }

    #[test]
    fn a_window_opens_with_an_early_timestamp() {
        assert_eq!(allowed(&[], |_| 0.0), (FIRST..=FIRST + 50).collect::<Vec<_>>());
    }

    #[test]
    fn timestamps_come_in_pairs_and_never_go_back() {
        let text = |t: u32| if t < FIRST { 20.0 } else { 0.0 };
        let after_open = allowed(&[FIRST + 10], text);
        assert!(after_open.iter().all(|t| *t < FIRST) && !after_open.contains(&1) && !after_open.contains(&50363));
        let after_close = allowed(&[FIRST + 10, 300, FIRST + 60], text);
        assert!(after_close.contains(&50257) && after_close.iter().all(|t| *t == 50257 || (50257..FIRST).contains(t) || *t >= FIRST + 60));
        let in_text = allowed(&[FIRST + 10, 300], text);
        assert!(in_text.contains(&300) && in_text.contains(&(FIRST + 11)) && !in_text.contains(&(FIRST + 10)));
    }

    #[test]
    fn likely_timestamps_win_over_text() {
        let kept = allowed(&[FIRST, 300], |t| if t >= FIRST { 1.0 } else { 0.0 });
        assert_eq!(kept.first(), Some(&(FIRST + 1)));
    }

    #[test]
    fn repetition_shows_in_the_compression() {
        assert!(repetition(&"Danke schön. ".repeat(20)) > REPETITIVE);
        assert!(repetition("Heute zeige ich dir, wie du einen Film schneidest und den Ton anpasst.") < REPETITIVE);
        assert_eq!(repetition(""), 0.0);
    }

    #[test]
    fn music_and_noise_are_not_believed() {
        let heard = |logprob, no_speech, repetition| Decoded { tokens: vec![], logprob, no_speech, repetition };
        assert!(heard(-2.0, 0.9, 1.0).silent() && heard(-0.5, 0.8, 4.0).silent());
        assert!(!heard(-0.5, 0.9, 1.0).silent() && !heard(-2.0, 0.1, 1.0).silent());
        assert!(heard(-0.3, 0.05, 1.4).believable(0.4));
        assert!(!heard(-0.8, 0.73, 0.8).believable(0.59));
        assert!(!heard(-1.6, 0.24, 1.6).believable(0.49) && heard(-0.2, 0.0, 3.0).believable(0.9));
    }

    #[test]
    fn choosing_is_greedy_when_cold_and_repeatable_when_warm() {
        let mut logits = vec![0.0, 3.0, f32::NEG_INFINITY, 2.0];
        log_softmax(&mut logits);
        assert!((logits.iter().map(|v| v.exp()).sum::<f32>() - 1.0).abs() < 1e-6);
        assert_eq!(choose(&logits, 0.0, &mut Dice(1)), 1);
        let rolls = |seed| (0..200).scan(Dice(seed), |d, _| Some(choose(&logits, 1.0, d))).collect::<Vec<_>>();
        assert_eq!(rolls(7), rolls(7));
        assert!(rolls(7).contains(&3) && !rolls(7).contains(&2));
    }
}
