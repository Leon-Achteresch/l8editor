use l8engine_project::Layer;

use super::{MixEnv, param_step, sample_tick};

const POINTS_PER_FETCH: usize = 64;
const SECONDS_PER_FETCH: f64 = 4.0;

impl MixEnv<'_> {
    fn source_position(&self, l: &Layer, i: i64) -> f64 {
        self.ctx(sample_tick(i, self.rate)).source_time(l).seconds() * f64::from(self.rate)
    }

    pub(super) fn remapped_raw(&self, l: &Layer, first: i64, out: &mut [f32]) {
        let step = param_step(self.rate);
        let end = first + (out.len() / 2) as i64;
        let span = SECONDS_PER_FETCH * f64::from(self.rate);
        let mut start = first.div_euclid(step) * step;
        let mut position = self.source_position(l, start);
        while start < end {
            let mut points = vec![position];
            let (mut low, mut high) = (position, position);
            while points.len() <= POINTS_PER_FETCH && start + (points.len() as i64 - 1) * step < end {
                let next = self.source_position(l, start + points.len() as i64 * step);
                if points.len() > 1 && high.max(next) - low.min(next) > span {
                    break;
                }
                (low, high) = (low.min(next), high.max(next));
                points.push(next);
            }
            if high > low && high - low <= span {
                self.play_points(l, &points, (low, high), start - first, out);
            }
            start += (points.len() as i64 - 1) * step;
            position = points.last().copied().unwrap_or(position);
        }
    }

    fn play_points(&self, l: &Layer, points: &[f64], (low, high): (f64, f64), offset: i64, out: &mut [f32]) {
        let step = param_step(self.rate);
        let base = low.floor();
        let count = (high.ceil() - base) as usize + 2;
        let Some(source) = self.source_audio(l, sample_tick(base as i64, self.rate), count) else { return };
        let frames = source.as_chunks::<2>().0;
        for (index, pair) in points.windows(2).enumerate() {
            let [from, to] = [pair[0], pair[1]];
            if from == to {
                continue;
            }
            for i in 0..step {
                let Some(target) = usize::try_from(offset + index as i64 * step + i).ok().and_then(|k| out.get_mut(k * 2..k * 2 + 2)) else { continue };
                let x = from + (to - from) * i as f64 / step as f64 - base;
                let at = x.floor().max(0.0);
                let blend = (x - at) as f32;
                let (Some(a), Some(b)) = (frames.get(at as usize), frames.get(at as usize + 1)) else { continue };
                target[0] = a[0] + (b[0] - a[0]) * blend;
                target[1] = a[1] + (b[1] - a[1]) * blend;
            }
        }
    }
}
