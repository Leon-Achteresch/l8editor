use std::ops::Range;

use crate::Px;

const RESTART_LINES: usize = 256;

struct Stage {
    radius: usize,
    height: usize,
    line: usize,
    repeat: bool,
    next: usize,
    history: Vec<f32>,
    blank: Vec<f32>,
    sum: Vec<f32>,
    out: Vec<f32>,
}

impl Stage {
    fn new(radius: usize, height: usize, line: usize, repeat: bool) -> Stage {
        let kept = (2 * radius + 2).min(height);
        Stage { radius, height, line, repeat, next: 0, history: vec![0.0; kept * line], blank: vec![0.0; line], sum: vec![0.0; line], out: vec![0.0; line] }
    }

    fn kept(&self, index: isize) -> Option<Range<usize>> {
        let last = self.height as isize - 1;
        let index = if self.repeat { index.clamp(0, last) } else { index };
        let start = (0..=last).contains(&index).then(|| index as usize * self.line % self.history.len())?;
        Some(start..start + self.line)
    }

    fn line(&self, index: isize) -> &[f32] {
        self.kept(index).map_or(&self.blank, |kept| &self.history[kept])
    }

    fn push(&mut self, line: Option<&[f32]>) -> Option<&[f32]> {
        let index = self.next as isize;
        self.next += 1;
        if let (Some(line), Some(kept)) = (line, self.kept(index)) {
            self.history[kept].copy_from_slice(line);
        }
        let radius = self.radius as isize;
        if index < radius {
            return None;
        }
        let mut sum = std::mem::take(&mut self.sum);
        let mut out = std::mem::take(&mut self.out);
        let leaving = if index == radius || (index as usize).is_multiple_of(RESTART_LINES) {
            sum.fill(0.0);
            for index in index - 2 * radius..index {
                sum.iter_mut().zip(self.line(index)).for_each(|(sum, v)| *sum += v);
            }
            &self.blank
        } else {
            self.line(index - 2 * radius - 1)
        };
        let norm = 1.0 / (2 * radius + 1) as f32;
        for (((o, sum), entering), leaving) in out.iter_mut().zip(&mut sum).zip(self.line(index)).zip(leaving) {
            *sum += entering - leaving;
            *o = *sum * norm;
        }
        (self.sum, self.out) = (sum, out);
        Some(&self.out)
    }
}

fn feed(stages: &mut [Stage], line: Option<&[f32]>, emit: &mut impl FnMut(&[f32])) {
    if let Some((stage, rest)) = stages.split_first_mut() {
        if let Some(out) = stage.push(line) {
            feed(rest, Some(out), emit);
        }
    } else if let Some(line) = line {
        emit(line);
    }
}

pub(crate) fn box_columns(strip: &mut [&mut [Px]], radii: &[usize], repeat: bool) {
    let Some(line) = strip.first().map(|first| first.len() * 4) else { return };
    let height = strip.len();
    let mut stages: Vec<Stage> = radii.iter().map(|&radius| Stage::new(radius, height, line, repeat)).collect();
    let mut input = vec![0.0; line];
    let mut finished = 0;
    for y in 0..height {
        input.copy_from_slice(strip[y].as_flattened());
        feed(&mut stages, Some(&input), &mut |out| {
            strip[finished].as_flattened_mut().copy_from_slice(out);
            finished += 1;
        });
    }
    for stage in 0..stages.len() {
        for _ in 0..stages[stage].radius {
            feed(&mut stages[stage..], None, &mut |out| {
                strip[finished].as_flattened_mut().copy_from_slice(out);
                finished += 1;
            });
        }
    }
}
