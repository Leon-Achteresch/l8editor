use l8engine_keyframe::{Ease, Interp, Keyframe, Value as KV, evaluate};
use l8engine_project::{Layer, Property};
use l8engine_time::{FrameRate, Tick};
use std::collections::BTreeMap;

use super::curve::{Knot, Shape};
use super::split::{cut, settled};

pub const MAX_KEYS: usize = 720;
const MAX_SAMPLES: i64 = 600;
const NEUTRAL: f64 = 1e-9;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Blend {
    Add,
    Multiply,
    Replace,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Step {
    pub time: Tick,
    pub value: Vec<f64>,
    pub next: Shape,
}

#[derive(Clone, Copy, Debug)]
pub struct Clock {
    pub rate: FrameRate,
    pub start: Tick,
    pub stretch: f64,
    pub leaving: bool,
}

impl Clock {
    pub fn of(layer: &Layer, rate: FrameRate) -> Clock {
        Clock { rate, start: layer.start_time, stretch: layer.stretch, leaving: false }
    }
    pub fn leaving(self, leaving: bool) -> Clock {
        Clock { leaving, ..self }
    }
    fn factor(&self) -> f64 {
        if self.stretch.abs() < 1e-9 { 1.0 } else { 100.0 / self.stretch }
    }
    fn local(&self, time: Tick) -> Tick {
        let delta = time - self.start;
        let factor = self.factor();
        if (factor - 1.0).abs() < 1e-12 { delta } else { Tick((delta.0 as f64 * factor) as i64) }
    }
    pub fn frame(&self) -> Tick {
        Tick(((self.rate.frame_duration().0 as f64 * self.factor().abs()) as i64).max(1))
    }
    pub fn localize(&self, steps: Vec<Step>) -> Vec<Step> {
        let mut local: Vec<Step> = steps.into_iter().map(|s| Step { time: self.local(s.time), ..s }).collect();
        if self.factor() < 0.0 {
            let shapes: Vec<Shape> = local.iter().map(|s| s.next).collect();
            local.reverse();
            let count = shapes.len();
            for (index, step) in local.iter_mut().enumerate() {
                let before = count.checked_sub(index + 2).and_then(|i| shapes.get(i)).copied().unwrap_or(Shape::Linear);
                step.next = match before {
                    Shape::Bezier([x1, y1, x2, y2]) => Shape::Bezier([1.0 - x2, 1.0 - y2, 1.0 - x1, 1.0 - y1]),
                    other => other,
                };
            }
        }
        local
    }
}

pub fn schedule(knots: &[Knot], from: Tick, to: Tick, rate: FrameRate) -> Vec<Step> {
    let span = to - from;
    let count = knots.len();
    let mut steps: Vec<Step> = Vec::with_capacity(count);
    for (index, knot) in knots.iter().enumerate() {
        let time = rate.snap_nearest(from + Tick((span.0 as f64 * knot.at) as i64));
        let step = Step { time, value: knot.value.clone(), next: knot.next };
        match steps.last_mut() {
            Some(last) if step.time <= last.time => {
                if index + 1 == count && steps.len() > 1 {
                    let kept = steps.len() - 1;
                    if let Some(slot) = steps.get_mut(kept) {
                        *slot = Step { time: slot.time, ..step };
                    }
                }
            }
            _ => steps.push(step),
        }
    }
    steps
}

pub fn repeat(knots: &[Knot], from: Tick, period: Tick, until: Tick, rate: FrameRate, turning: bool) -> (Vec<Step>, bool) {
    let mut steps: Vec<Step> = Vec::new();
    let frame = rate.frame_duration();
    let period = period.max(Tick(frame.0 * 2));
    let mut cycle = 0i64;
    loop {
        let begin = from + Tick(period.0 * cycle);
        if begin >= until {
            return (steps, true);
        }
        if steps.len() + knots.len() > MAX_KEYS {
            return (steps, false);
        }
        let mut next = schedule(knots, begin, begin + period, rate);
        if turning && let (Some(start), Some(end)) = (knots.first(), knots.last()) {
            for step in &mut next {
                for (value, (a, b)) in step.value.iter_mut().zip(start.value.iter().zip(&end.value)) {
                    *value += (b - a) * cycle as f64;
                }
            }
        }
        if let (Some(last), Some(first)) = (steps.last_mut(), next.first())
            && last.time >= first.time
        {
            if last.value.iter().zip(&first.value).all(|(a, b)| (a - b).abs() < NEUTRAL) {
                last.next = first.next;
                next.remove(0);
            } else {
                last.time = first.time - frame;
                last.next = Shape::Hold;
                let end = last.time;
                let kept = steps.len() - 1;
                if kept > 0 && steps.get(kept - 1).is_some_and(|s| s.time >= end) {
                    steps.remove(kept - 1);
                }
            }
        }
        steps.extend(next);
        cycle += 1;
    }
}

fn distance(a: &[f64], b: &[f64]) -> f64 {
    a.iter().zip(b).map(|(x, y)| (y - x).powi(2)).sum::<f64>().sqrt()
}

fn sides(shape: Shape, from: &[f64], to: &[f64], seconds: f64, spatial: bool) -> (Interp, Interp, Vec<Ease>, Vec<Ease>) {
    let Shape::Bezier([x1, y1, x2, y2]) = shape else {
        return match shape {
            Shape::Hold => (Interp::Hold, Interp::Linear, vec![], vec![]),
            _ => (Interp::Linear, Interp::Linear, vec![], vec![]),
        };
    };
    let deltas: Vec<f64> = if spatial { vec![distance(from, to)] } else { from.iter().zip(to).map(|(a, b)| b - a).collect() };
    let rate = |delta: f64, run: f64, rise: f64| Ease { speed: if run > 1e-6 { rise / run * delta / seconds } else { 0.0 }, influence: run.clamp(0.0, 1.0) };
    let leaving = deltas.iter().map(|d| rate(*d, x1, y1)).collect();
    let arriving = deltas.iter().map(|d| rate(*d, 1.0 - x2, 1.0 - y2)).collect();
    (Interp::Bezier, Interp::Bezier, leaving, arriving)
}

pub fn keyframes(like: &KV, steps: &[Step], spatial: bool, curved: bool) -> Vec<Keyframe> {
    let mut keys: Vec<Keyframe> = steps
        .iter()
        .map(|step| {
            let mut key = Keyframe::new(step.time, like.with_components(&step.value));
            key.spatial_auto = curved;
            key
        })
        .collect();
    let spatial = spatial && like.dims() > 1;
    for (index, pair) in steps.windows(2).enumerate() {
        let [from, to] = pair else { continue };
        let seconds = (to.time - from.time).seconds().max(1e-9);
        let (leave, arrive, out_ease, in_ease) = sides(from.next, &from.value, &to.value, seconds, spatial);
        if let Some(key) = keys.get_mut(index) {
            key.out_interp = leave;
            key.out_ease = out_ease;
        }
        if let Some(key) = keys.get_mut(index + 1) {
            key.in_interp = arrive;
            key.in_ease = in_ease;
        }
    }
    keys
}

fn blend_values(base: &[f64], delta: &[f64], blend: Blend) -> Vec<f64> {
    base.iter()
        .enumerate()
        .map(|(index, value)| match (blend, delta.get(index)) {
            (Blend::Add, Some(d)) => value + d,
            (Blend::Multiply, Some(d)) => value * d,
            (Blend::Replace, Some(d)) => *d,
            (_, None) => *value,
        })
        .collect()
}

fn is_neutral(delta: &[f64], blend: Blend) -> bool {
    let rest = if blend == Blend::Multiply { 1.0 } else { 0.0 };
    delta.iter().all(|d| (d - rest).abs() < 1e-6)
}

fn varies(a: &Keyframe, b: &Keyframe) -> bool {
    distance(&a.value.components(), &b.value.components()) > 1e-6
}

fn carry(key: &mut Keyframe, delta: &[f64], blend: Blend) {
    key.value = key.value.with_components(&blend_values(&key.value.components(), delta, blend));
    if blend == Blend::Multiply {
        for ease in [&mut key.in_ease, &mut key.out_ease] {
            for (index, side) in ease.iter_mut().enumerate() {
                side.speed *= delta.get(index).or(delta.first()).copied().unwrap_or(1.0);
            }
        }
    }
}

fn hold(key: Option<&mut Keyframe>) {
    if let Some(key) = key {
        key.out_interp = Interp::Hold;
    }
}

fn prepared(property: &Property, spatial: bool, times: &[Tick], region: (Tick, Tick)) -> Vec<Keyframe> {
    let mut keys: Vec<Keyframe> = property.keys.iter().filter(|k| !k.muted).cloned().collect();
    for time in times {
        cut(&mut keys, spatial, *time);
    }
    let near = keys.iter().filter(|k| k.time < region.0).count().saturating_sub(1)..=keys.iter().filter(|k| k.time <= region.1).count();
    (0..keys.len()).map(|index| if near.contains(&index) { settled(&keys, index, spatial) } else { keys[index].clone() }).collect()
}

fn part_with(keys: &mut [Keyframe], delta: &[f64], blend: Blend, leaving: bool) {
    for key in keys {
        if leaving { key.muted = true } else { carry(key, delta, blend) }
    }
}

fn store(property: &mut Property, mut keys: Vec<Keyframe>, silent: Vec<Keyframe>) {
    keys.extend(silent);
    keys.sort_by_key(|k| k.time);
    keys.dedup_by_key(|k| k.time);
    property.keys = keys;
}

pub fn write(property: &mut Property, steps: &[Step], blend: Blend, clock: &Clock, curved: bool) {
    let (Some(first), Some(last)) = (steps.first(), steps.last()) else { return };
    let like = property.value.clone();
    if property.keys.is_empty() {
        let base = like.components();
        let absolute: Vec<Step> = steps.iter().map(|s| Step { value: blend_values(&base, &s.value, blend), ..s.clone() }).collect();
        property.keys = keyframes(&like, &absolute, property.spatial, curved);
        return;
    }
    let spatial = property.spatial && like.dims() > 1;
    let reversed = clock.stretch < 0.0;
    let frame = clock.frame();
    let region = (first.time, last.time);
    let (opens, closes) = (!is_neutral(&first.value, blend), !is_neutral(&last.value, blend));
    let mut times = vec![first.time, last.time];
    if opens && !reversed && property.keys.iter().any(|k| k.time < first.time) {
        times.push(first.time - frame);
    }
    if closes && reversed && property.keys.iter().any(|k| k.time > last.time) {
        times.push(last.time + frame);
    }
    let old = prepared(property, spatial, &times, region);
    let base_at = |time: Tick| evaluate(&old, time, spatial).unwrap_or_else(|| like.clone()).components();
    let delta_keys = keyframes(&like, steps, property.spatial, curved);
    let delta_at = |time: Tick| evaluate(&delta_keys, time, spatial).map(|v| v.components()).unwrap_or_default();
    let mut plan: BTreeMap<Tick, (Vec<f64>, Shape)> = steps.iter().map(|s| (s.time, (blend_values(&base_at(s.time), &s.value, blend), s.next))).collect();
    let inner: Vec<&Keyframe> = old.iter().filter(|k| k.time >= region.0 && k.time <= region.1).collect();
    for pair in inner.windows(2) {
        let [a, b] = pair else { continue };
        if !varies(a, b) {
            continue;
        }
        let from = steps.iter().rev().map(|s| s.time).find(|t| *t <= a.time).unwrap_or(a.time);
        let to = steps.iter().map(|s| s.time).find(|t| *t >= b.time).unwrap_or(b.time);
        let frames = ((to - from).0 / frame.0).max(1);
        let stride = Tick(frame.0 * (frames / MAX_SAMPLES + 1));
        for (_, slot) in plan.range_mut(from..to) {
            if slot.1 != Shape::Hold {
                slot.1 = Shape::Linear;
            }
        }
        let mut time = from;
        while time < to {
            plan.entry(time).or_insert_with(|| (blend_values(&base_at(time), &delta_at(time), blend), Shape::Linear));
            time = time + stride;
        }
    }
    let entries: Vec<Step> = plan.into_iter().map(|(time, (value, next))| Step { time, value, next }).collect();
    let mut fresh = keyframes(&like, &entries, property.spatial, curved);
    if spatial && let Some(end) = fresh.len().checked_sub(1) {
        (fresh[0], fresh[end]) = (settled(&fresh, 0, true), settled(&fresh, end, true));
    }
    let side = |time: Tick, delta: Option<&[f64]>| {
        let mut key = old.iter().find(|k| k.time == time)?.clone();
        if let Some(delta) = delta {
            carry(&mut key, delta, blend);
        }
        Some(key)
    };
    if let (Some(key), Some(prior)) = (fresh.first_mut(), side(first.time, (opens && reversed).then_some(first.value.as_slice()))) {
        (key.in_interp, key.in_ease, key.spatial_in) = (prior.in_interp, prior.in_ease, prior.spatial_in);
    }
    if let (Some(key), Some(next)) = (fresh.last_mut(), side(last.time, (closes && !reversed).then_some(last.value.as_slice()))) {
        (key.out_interp, key.out_ease, key.spatial_out) = (next.out_interp, next.out_ease, next.spatial_out);
    }
    let mut before: Vec<Keyframe> = old.iter().filter(|k| k.time < region.0).cloned().collect();
    let mut after: Vec<Keyframe> = old.iter().filter(|k| k.time > region.1).cloned().collect();
    let (mut earlier, mut later): (Vec<Keyframe>, Vec<Keyframe>) = property.keys.iter().filter(|k| k.muted).cloned().partition(|k| k.time < region.0);
    if opens && reversed {
        part_with(&mut before, &first.value, blend, clock.leaving);
        part_with(&mut earlier, &first.value, blend, clock.leaving);
    } else if opens {
        hold(before.last_mut());
    }
    if closes && reversed {
        hold(fresh.last_mut());
    } else if closes {
        part_with(&mut after, &last.value, blend, clock.leaving);
        let beyond = later.iter().filter(|k| k.time <= region.1).count();
        part_with(&mut later[beyond..], &last.value, blend, clock.leaving);
    }
    before.extend(fresh);
    before.extend(after);
    earlier.extend(later);
    store(property, before, earlier);
}

pub fn revive(property: &mut Property, rest: &KV, at: Tick, clock: &Clock) {
    let spatial = property.spatial && rest.dims() > 1;
    let hidden = property.value_at(at).components();
    if property.keys.is_empty() || distance(&hidden, &rest.components()) < 1e-6 {
        return;
    }
    let old = prepared(property, spatial, &[at - clock.frame(), at], (at, at));
    let mut keys: Vec<Keyframe> = old.iter().filter(|k| k.time < at).cloned().collect();
    hold(keys.last_mut());
    let mut middle = Keyframe::new(at, rest.clone());
    middle.spatial_auto = false;
    keys.push(middle);
    let (mut silent, mut later): (Vec<Keyframe>, Vec<Keyframe>) = property.keys.iter().filter(|k| k.muted).cloned().partition(|k| k.time <= at);
    let mut own: Vec<Keyframe> = old.into_iter().filter(|k| k.time > at).collect();
    if own.is_empty() {
        later.iter_mut().for_each(|key| key.muted = false);
    }
    for key in own.iter_mut().take_while(|k| distance(&k.value.components(), &hidden) < 1e-3) {
        key.muted = true;
    }
    keys.extend(own);
    silent.extend(later);
    store(property, keys, silent);
}

pub fn silenced(layer: &Layer) -> usize {
    layer.transform().map_or(0, |transform| transform.props().map(|property| property.keys.iter().filter(|k| k.muted).count()).sum())
}
