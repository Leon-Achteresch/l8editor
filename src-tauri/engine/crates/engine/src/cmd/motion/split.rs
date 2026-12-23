use l8engine_keyframe::{Ease, Interp, Keyframe, evaluate, side_ease, spatial_segment_length, spatial_tangents};
use l8engine_time::Tick;

const PATH_SAMPLES: usize = 256;
const SOLVER_STEPS: usize = 60;

type Cubic<const N: usize> = [[f64; N]; 4];

struct Halves {
    leave: Ease,
    arrive: Ease,
    depart: Ease,
    land: Ease,
    share: f64,
}

fn casteljau<const N: usize>(points: &Cubic<N>, at: f64) -> (Cubic<N>, Cubic<N>) {
    let mix = |a: [f64; N], b: [f64; N]| std::array::from_fn(|i| a[i] + (b[i] - a[i]) * at);
    let [p0, p1, p2, p3] = *points;
    let (a, b, c) = (mix(p0, p1), mix(p1, p2), mix(p2, p3));
    let (d, e) = (mix(a, b), mix(b, c));
    let middle = mix(d, e);
    ([p0, a, d, middle], [middle, e, c, p3])
}

fn halve(out: Ease, into: Ease, [from, to]: [f64; 2], duration: f64, x: f64) -> Halves {
    let leave = out.influence.clamp(0.0, 1.0) * duration;
    let arrive = into.influence.clamp(0.0, 1.0) * duration;
    let curve = [[0.0, from], [leave, from + out.speed * leave], [duration - arrive, to - into.speed * arrive], [duration, to]];
    let (mut low, mut high) = (0.0, 1.0);
    for _ in 0..SOLVER_STEPS {
        let middle = (low + high) / 2.0;
        if casteljau(&curve, middle).0[3][0] < x { low = middle } else { high = middle }
    }
    let (left, right) = casteljau(&curve, (low + high) / 2.0);
    let ease = |a: [f64; 2], b: [f64; 2], whole: f64| {
        let run = b[0] - a[0];
        Ease { speed: if run > 1e-9 { (b[1] - a[1]) / run } else { 0.0 }, influence: (run / whole.max(1e-9)).clamp(0.0, 1.0) }
    };
    Halves {
        leave: ease(left[0], left[1], x),
        arrive: ease(left[2], left[3], x),
        depart: ease(right[0], right[1], duration - x),
        land: ease(right[2], right[3], duration - x),
        share: if (to - from).abs() > 1e-12 { (left[3][1] - from) / (to - from) } else { 0.0 },
    }
}

fn along(path: &Cubic<3>, share: f64) -> f64 {
    let mut lengths = vec![0.0];
    let mut last = path[0];
    for step in 1..=PATH_SAMPLES {
        let point = casteljau(path, step as f64 / PATH_SAMPLES as f64).0[3];
        let gap: f64 = point.iter().zip(last).map(|(a, b)| (a - b).powi(2)).sum::<f64>().sqrt();
        lengths.push(lengths[step - 1] + gap);
        last = point;
    }
    let wanted = lengths[PATH_SAMPLES] * share;
    let next = lengths.partition_point(|length| *length < wanted).clamp(1, PATH_SAMPLES);
    let span = lengths[next] - lengths[next - 1];
    let part = if span > 1e-12 { (wanted - lengths[next - 1]) / span } else { 0.0 };
    ((next - 1) as f64 + part) / PATH_SAMPLES as f64
}

fn point(key: &Keyframe) -> [f64; 3] {
    key.value.as_vec3()
}

fn sum(a: [f64; 3], b: [f64; 3], sign: f64) -> [f64; 3] {
    std::array::from_fn(|i| a[i] + b[i] * sign)
}

pub fn settled(keys: &[Keyframe], index: usize, spatial: bool) -> Keyframe {
    let mut key = keys[index].clone();
    if spatial {
        let (into, out) = spatial_tangents(keys, index);
        key.spatial_in = if index == 0 { [0.0; 3] } else { into };
        key.spatial_out = if index + 1 == keys.len() { [0.0; 3] } else { out };
        key.spatial_auto = false;
    }
    if key.auto_bezier {
        let dims = if spatial { 1 } else { key.value.dims().max(1) };
        let eases = |outgoing: bool| (0..dims).filter_map(|d| side_ease(keys, index, d, spatial, outgoing)).collect::<Vec<_>>();
        let (arriving, leaving) = (eases(false), eases(true));
        key.auto_bezier = false;
        if arriving.len() == dims {
            key.in_ease = arriving;
        }
        if leaving.len() == dims {
            key.out_ease = leaving;
        }
    }
    key
}

pub fn cut(keys: &mut Vec<Keyframe>, spatial: bool, at: Tick) {
    let Err(next) = keys.binary_search_by(|key| key.time.cmp(&at)) else { return };
    if next == 0 || next >= keys.len() {
        return;
    }
    let Some(value) = evaluate(keys, at, spatial) else { return };
    let index = next - 1;
    let mut middle = Keyframe::new(at, value);
    middle.spatial_auto = false;
    if keys[index].out_interp == Interp::Hold || !keys[index].value.interpolates() {
        middle.out_interp = Interp::Hold;
        keys.insert(next, middle);
        return;
    }
    (keys[index], keys[next]) = (settled(keys, index, spatial), settled(keys, next, spatial));
    let straight = keys[index].out_interp == Interp::Linear && keys[next].in_interp != Interp::Bezier;
    let duration = (keys[next].time - keys[index].time).seconds();
    let x = (at - keys[index].time).seconds();
    let spans: Vec<[f64; 2]> = if spatial {
        vec![[0.0, spatial_segment_length(keys, index)]]
    } else {
        keys[index].value.components().into_iter().zip(keys[next].value.components()).map(|(a, b)| [a, b]).collect()
    };
    let halves: Vec<Halves> = spans
        .into_iter()
        .enumerate()
        .map(|(d, span)| {
            let linear = Ease { speed: (span[1] - span[0]) / duration, influence: 1.0 / 3.0 };
            let side = |i: usize, outgoing: bool| side_ease(keys, i, d, spatial, outgoing).unwrap_or(linear);
            halve(side(index, true), side(next, false), span, duration, x)
        })
        .collect();
    if spatial {
        let (start, end) = (point(&keys[index]), point(&keys[next]));
        let path = [start, sum(start, keys[index].spatial_out, 1.0), sum(end, keys[next].spatial_in, 1.0), end];
        let share = halves.first().map_or(0.0, |half| half.share);
        let (left, right) = casteljau(&path, along(&path, share.clamp(0.0, 1.0)));
        keys[index].spatial_out = sum(left[1], left[0], -1.0);
        middle.spatial_in = sum(left[2], left[3], -1.0);
        middle.spatial_out = sum(right[1], right[0], -1.0);
        keys[next].spatial_in = sum(right[2], right[3], -1.0);
    }
    if !straight {
        let pick = |side: fn(&Halves) -> Ease| halves.iter().map(side).collect::<Vec<_>>();
        (keys[index].out_interp, keys[index].out_ease) = (Interp::Bezier, pick(|half| half.leave));
        (middle.in_interp, middle.in_ease) = (Interp::Bezier, pick(|half| half.arrive));
        (middle.out_interp, middle.out_ease) = (Interp::Bezier, pick(|half| half.depart));
        (keys[next].in_interp, keys[next].in_ease) = (Interp::Bezier, pick(|half| half.land));
    }
    keys.insert(next, middle);
}

#[cfg(test)]
mod tests {
    use super::cut;
    use l8engine_keyframe::{Ease, Interp, Keyframe, Value, evaluate};
    use l8engine_time::Tick;

    fn key(seconds: f64, value: Value, interp: Interp) -> Keyframe {
        let mut key = Keyframe::new(Tick::from_seconds_f64(seconds), value);
        (key.in_interp, key.out_interp) = (interp, interp);
        if interp == Interp::Bezier {
            key.in_ease = vec![Ease { speed: 12.0, influence: 0.7 }];
            key.out_ease = vec![Ease { speed: 0.0, influence: 0.4 }];
        }
        key
    }

    #[test]
    fn a_cut_never_changes_the_curve() {
        for (interp, arriving) in [(Interp::Linear, None), (Interp::Bezier, None), (Interp::Hold, None), (Interp::Bezier, Some(Interp::Hold))] {
            for automatic in [false, true] {
                let flat = [0.0, 80.0, 20.0, 60.0].map(Value::Scalar);
                let curved = [[100.0, 500.0], [500.0, 100.0], [900.0, 500.0], [300.0, 700.0]].map(|[x, y]| Value::Vec3([x, y, 0.0]));
                for (values, spatial) in [(flat, false), (curved, true)] {
                    let before: Vec<Keyframe> = values
                        .into_iter()
                        .enumerate()
                        .map(|(i, v)| key(i as f64 * 2.0, v, interp))
                        .map(|k| Keyframe { auto_bezier: automatic, in_interp: arriving.unwrap_or(k.in_interp), ..k })
                        .collect();
                    let mut after = before.clone();
                    for at in [0.4, 2.7, 3.3, 5.9, 9.0, -1.0] {
                        cut(&mut after, spatial, Tick::from_seconds_f64(at));
                    }
                    assert_eq!(after.len(), 8);
                    for step in 0..=300 {
                        let time = Tick::from_seconds_f64(f64::from(step) / 50.0);
                        let [old, new] = [&before, &after].map(|keys| evaluate(keys, time, spatial).unwrap().components());
                        let off = old.iter().zip(&new).map(|(a, b)| (a - b).abs()).fold(0.0, f64::max);
                        assert!(off < 0.5, "{interp:?} {automatic} {spatial} bei {step}: {old:?} {new:?}");
                    }
                }
            }
        }
    }
}
