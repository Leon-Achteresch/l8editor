use super::catalog::{EaseKind, KeyEase, Mode, TrackKey};

pub type Bezier = [f64; 4];

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Shape {
    Linear,
    Hold,
    Bezier(Bezier),
}

#[derive(Clone, Debug, PartialEq)]
pub struct Knot {
    pub at: f64,
    pub value: Vec<f64>,
    pub next: Shape,
}

const DECELERATE: Bezier = [0.33, 0.9, 0.6, 1.0];
const ACCELERATE: Bezier = [0.4, 0.0, 0.67, 0.1];
const FALL: Bezier = [0.33, 0.0, 0.67, 0.33];
const RISE: Bezier = [0.33, 0.67, 0.67, 1.0];
const SWING: Bezier = [0.4, 0.0, 0.6, 1.0];
const SNAP: Bezier = [0.16, 1.0, 0.3, 1.0];
const SNAP_BOTH: Bezier = [0.83, 0.0, 0.17, 1.0];

fn mirror(shape: Shape) -> Shape {
    match shape {
        Shape::Bezier([x1, y1, x2, y2]) => Shape::Bezier([1.0 - x2, 1.0 - y2, 1.0 - x1, 1.0 - y1]),
        other => other,
    }
}

fn progress(ease: EaseKind, mode: Mode, strength: f64) -> Vec<(f64, f64, Shape)> {
    let directed = matches!(mode, Mode::In | Mode::Out);
    let swing = Shape::Bezier(SWING);
    let entry = Shape::Bezier(DECELERATE);
    let keys = match ease {
        EaseKind::Linear => vec![(0.0, 0.0, Shape::Linear)],
        EaseKind::Soft if directed => vec![(0.0, 0.0, entry)],
        EaseKind::Soft => vec![(0.0, 0.0, swing)],
        EaseKind::Snappy if directed => vec![(0.0, 0.0, Shape::Bezier(SNAP))],
        EaseKind::Snappy => vec![(0.0, 0.0, Shape::Bezier(SNAP_BOTH))],
        EaseKind::Overshoot => vec![(0.0, 0.0, entry), (0.58, 1.0 + 0.1 * strength, swing)],
        EaseKind::Bounce => {
            let (fall, rise) = (Shape::Bezier(FALL), Shape::Bezier(RISE));
            vec![
                (0.0, 0.0, fall),
                (0.4, 1.0, rise),
                (0.57, 1.0 - 0.2 * strength, fall),
                (0.74, 1.0, rise),
                (0.84, 1.0 - 0.06 * strength, fall),
                (0.94, 1.0, Shape::Linear),
            ]
        }
        EaseKind::Elastic => vec![
            (0.0, 0.0, entry),
            (0.26, 1.0 + 0.26 * strength, swing),
            (0.46, 1.0 - 0.12 * strength, swing),
            (0.65, 1.0 + 0.055 * strength, swing),
            (0.83, 1.0 - 0.02 * strength, swing),
        ],
    };
    let mut keys = keys;
    keys.push((1.0, 1.0, Shape::Linear));
    if mode != Mode::Out {
        return keys;
    }
    let count = keys.len();
    (0..count)
        .rev()
        .filter_map(|index| {
            let (at, value, _) = *keys.get(index)?;
            let before = index.checked_sub(1).and_then(|i| keys.get(i)).map_or(Shape::Linear, |k| mirror(k.2));
            Some((1.0 - at, 1.0 - value, before))
        })
        .collect()
}

fn key_shape(ease: KeyEase) -> Shape {
    match ease {
        KeyEase::Linear => Shape::Linear,
        KeyEase::Hold => Shape::Hold,
        KeyEase::Soft => Shape::Bezier(SWING),
        KeyEase::In => Shape::Bezier(ACCELERATE),
        KeyEase::Out => Shape::Bezier(DECELERATE),
    }
}

pub fn expand(keys: &[TrackKey], ease: EaseKind, mode: Mode, strength: f64) -> Vec<Knot> {
    if let [first, last] = keys
        && first.ease().is_none()
    {
        let (from, to) = (first.amount().components(), last.amount().components());
        return progress(ease, mode, strength)
            .into_iter()
            .map(|(at, share, next)| Knot {
                at: first.at() + (last.at() - first.at()) * at,
                value: from.iter().zip(&to).map(|(a, b)| a + (b - a) * share).collect(),
                next,
            })
            .collect();
    }
    keys.iter().map(|key| Knot { at: key.at(), value: key.amount().components(), next: key_shape(key.ease().unwrap_or(KeyEase::Soft)) }).collect()
}
