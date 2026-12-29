//! Word timings: dynamic time warping over the cross attention of the alignment heads.

use rayon::prelude::*;

use crate::Result;
use crate::decode::{Window, log_softmax};
use crate::model::Cache;

const MEDIAN: usize = 7;
const FRAMES_PER_POSITION: usize = 2;
const ATTENTION_LEAD: usize = 3;

#[derive(Clone, Debug, PartialEq)]
pub struct Timed {
    pub text: String,
    pub tokens: usize,
    pub start: usize,
    pub end: usize,
    pub probability: f32,
}

fn median_filter(row: &[f32]) -> Vec<f32> {
    let half = (MEDIAN / 2) as isize;
    let last = row.len() as isize - 1;
    let at = |i: isize| {
        let i = if i < 0 {
            -i
        } else if i > last {
            2 * last - i
        } else {
            i
        };
        row.get(i.clamp(0, last.max(0)) as usize).copied().unwrap_or(0.0)
    };
    (0..=last)
        .map(|i| {
            let mut around: Vec<f32> = (i - half..=i + half).map(at).collect();
            around.sort_unstable_by(f32::total_cmp);
            around.get(MEDIAN / 2).copied().unwrap_or(0.0)
        })
        .collect()
}

fn attention_map(head: &mut [Vec<f32>]) {
    for row in head.iter_mut() {
        log_softmax(row);
        row.iter_mut().for_each(|v| *v = v.exp());
        *row = median_filter(row);
    }
    let columns = head.first().map_or(0, Vec::len);
    let mut norms = vec![0.0f32; columns];
    for row in head.iter() {
        norms.iter_mut().zip(row).for_each(|(n, v)| *n += v * v);
    }
    for row in head.iter_mut() {
        row.iter_mut().zip(&norms).for_each(|(v, n)| *v /= n.sqrt().max(1e-12));
    }
}

pub fn first_columns(weights: &[Vec<f32>]) -> Vec<usize> {
    let (rows, columns) = (weights.len(), weights.first().map_or(0, Vec::len));
    if rows == 0 || columns == 0 {
        return vec![0; rows];
    }
    let mut above = vec![f32::INFINITY; columns + 1];
    above[0] = 0.0;
    let mut steps: Vec<Vec<u8>> = Vec::with_capacity(rows);
    for row in weights {
        let mut line = vec![f32::INFINITY; columns + 1];
        let mut step = vec![1u8; columns + 1];
        for (column, weight) in row.iter().enumerate() {
            let (diagonal, up, left) = (above[column], above[column + 1], line[column]);
            let (cost, from) = if diagonal <= up && diagonal <= left {
                (diagonal, 0)
            } else if up <= left {
                (up, 1)
            } else {
                (left, 2)
            };
            line[column + 1] = cost - weight;
            step[column + 1] = from;
        }
        steps.push(step);
        above = line;
    }
    let mut out = vec![0; rows];
    let (mut row, mut column) = (rows, columns);
    while row > 0 && column > 0 {
        out[row - 1] = column - 1;
        match steps[row - 1][column] {
            0 => (row, column) = (row - 1, column - 1),
            1 => row -= 1,
            _ => column -= 1,
        }
    }
    out
}

impl Window<'_> {
    pub fn align(&self, cache: &mut Cache, text: &[u32], frames: usize) -> Result<Vec<Timed>> {
        let words = self.tokenizer.words(text, self.language);
        if words.is_empty() {
            return Ok(vec![]);
        }
        let lead = self.prompt.len();
        let mut tokens = self.prompt.to_vec();
        tokens.push(self.generation.no_timestamps);
        tokens.extend_from_slice(text);
        cache.restart();
        let (hidden, attention) = self.network.decode(&tokens, cache, &self.generation.alignment_heads)?;
        let positions = (frames / FRAMES_PER_POSITION).max(1);
        let rows = tokens.len() - lead;
        let mut heads: Vec<Vec<Vec<f32>>> = attention.iter().map(|scores| Ok(scores.narrow(1, 0, positions)?.to_vec2()?)).collect::<Result<_>>()?;
        heads.par_iter_mut().for_each(|head| attention_map(head));
        let mut mean = vec![vec![0.0f32; positions]; rows];
        for head in &heads {
            for (sum, row) in mean.iter_mut().zip(head.iter().skip(lead)) {
                sum.iter_mut().zip(row).for_each(|(a, b)| *a += b / heads.len() as f32);
            }
        }
        let starts = first_columns(&mean);
        let logits = self.network.all_logits(&hidden.narrow(0, lead, text.len())?)?;
        let probability = |index: usize, token: u32| {
            let mut row: Vec<f32> = logits.get(index).map_or(vec![], |row| row.iter().take(self.generation.end as usize).copied().collect());
            log_softmax(&mut row);
            row.get(token as usize).copied().unwrap_or(f32::NEG_INFINITY).exp()
        };
        let frame = |row: usize| (starts.get(row).copied().unwrap_or(0) + ATTENTION_LEAD).min(positions) * FRAMES_PER_POSITION;
        let mut at = 0;
        Ok(words
            .into_iter()
            .map(|word| {
                let range = at..at + word.tokens;
                at = range.end;
                let sum: f32 = range.clone().zip(text.get(range.clone()).unwrap_or_default()).map(|(i, t)| probability(i, *t)).sum();
                Timed { text: word.text, tokens: word.tokens, start: frame(range.start), end: frame(range.end), probability: sum / word.tokens.max(1) as f32 }
            })
            .collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn warping_finds_where_each_row_begins() {
        let mut weights = vec![vec![0.0f32; 12]; 3];
        for (row, columns) in [(0, 0..3), (1, 3..8), (2, 8..12)] {
            weights[row][columns].fill(1.0);
        }
        assert_eq!(first_columns(&weights), [0, 3, 8]);
        assert_eq!(first_columns(&[vec![1.0; 4]]), [0]);
        assert_eq!(first_columns(&vec![vec![1.0]; 3]), [0, 0, 0]);
        assert!(first_columns(&[]).is_empty());
    }

    #[test]
    fn the_median_removes_spikes_and_mirrors_the_edges() {
        let mut row = vec![0.0; 20];
        row[9] = 5.0;
        assert_eq!(median_filter(&row), vec![0.0; 20]);
        let ramp: Vec<f32> = (0..20).map(|i| i as f32).collect();
        assert_eq!(median_filter(&ramp)[3..17], ramp[3..17]);
        assert_eq!(median_filter(&ramp)[0], 2.0);
        assert_eq!(median_filter(&[4.0]), [4.0]);
        assert!(median_filter(&[]).is_empty());
    }
}
