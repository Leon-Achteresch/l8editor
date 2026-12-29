use l8engine_keyframe::{Ease, Interp, Keyframe, Value as KV};
use l8engine_project::Property;
use l8engine_time::{FrameRate, Tick};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Curve {
    Linear,
    Hold,
    Bezier([f64; 4]),
}

pub const SOFT: Curve = Curve::Bezier([0.4, 0.0, 0.2, 1.0]);
pub const OUT: Curve = Curve::Bezier([0.16, 1.0, 0.3, 1.0]);
pub const BACK: Curve = Curve::Bezier([0.34, 1.56, 0.64, 1.0]);

#[derive(Clone, Debug, PartialEq)]
pub struct Key {
    pub at: f64,
    pub value: Vec<f64>,
    pub next: Curve,
}

pub fn key(at: f64, value: &[f64], next: Curve) -> Key {
    Key { at, value: value.to_vec(), next }
}

fn sides(curve: Curve, from: &[f64], to: &[f64], seconds: f64, spatial: bool) -> (Interp, Vec<Ease>, Vec<Ease>) {
    let Curve::Bezier([x1, y1, x2, y2]) = curve else {
        return (if curve == Curve::Hold { Interp::Hold } else { Interp::Linear }, vec![], vec![]);
    };
    let deltas: Vec<f64> = from.iter().zip(to).map(|(a, b)| b - a).collect();
    let deltas = if spatial { vec![deltas.iter().map(|d| d * d).sum::<f64>().sqrt()] } else { deltas };
    let ease = |delta: f64, run: f64, rise: f64| Ease { speed: if run > 1e-6 { rise / run * delta / seconds } else { 0.0 }, influence: run.clamp(0.0, 1.0) };
    let leave = deltas.iter().map(|d| ease(*d, x1, y1)).collect();
    let arrive = deltas.iter().map(|d| ease(*d, 1.0 - x2, 1.0 - y2)).collect();
    (Interp::Bezier, leave, arrive)
}

fn frames(keys: &[Key], rate: FrameRate) -> Vec<(Tick, &Key)> {
    let mut out: Vec<(Tick, &Key)> = Vec::with_capacity(keys.len());
    for key in keys {
        let time = rate.snap_nearest(Tick::from_seconds_f64(key.at));
        match out.last_mut() {
            Some(last) if last.0 >= time => last.1 = key,
            _ => out.push((time, key)),
        }
    }
    out
}

pub fn animate(property: &mut Property, keys: &[Key], rate: FrameRate) {
    let placed = frames(keys, rate);
    let like = property.value.clone();
    let spatial = property.spatial && like.dims() > 1;
    let mut made: Vec<Keyframe> = placed.iter().map(|(time, key)| Keyframe { spatial_auto: false, ..Keyframe::new(*time, sized(&like, &key.value)) }).collect();
    for (index, pair) in placed.windows(2).enumerate() {
        let [(start, from), (end, to)] = pair else { continue };
        let seconds = (*end - *start).seconds().max(1e-9);
        let (interp, leave, arrive) = sides(from.next, &from.value, &to.value, seconds, spatial);
        if let Some(key) = made.get_mut(index) {
            (key.out_interp, key.out_ease) = (interp, leave);
        }
        if let Some(key) = made.get_mut(index + 1) {
            (key.in_interp, key.in_ease) = (if interp == Interp::Hold { Interp::Linear } else { interp }, arrive);
        }
    }
    if let Some(first) = made.first() {
        property.value = first.value.clone();
    }
    property.keys = if made.len() > 1 { made } else { vec![] };
}

pub fn sized(like: &KV, value: &[f64]) -> KV {
    let mut full = like.components();
    for (slot, given) in full.iter_mut().zip(value) {
        *slot = *given;
    }
    like.with_components(&full)
}
