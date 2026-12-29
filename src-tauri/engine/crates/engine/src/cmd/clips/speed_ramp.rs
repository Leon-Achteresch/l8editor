use l8engine_keyframe::{Ease, Interp, Keyframe, Value as KV};
use l8engine_project::build::Ids;
use l8engine_project::{Comp, LayerId};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::super::{b_p, bad, layers_p, str_p, unlocked};
use super::sync::{Ripple, Tracks, close, open, overlaps, own_tracks, tracks};
use crate::cmd::layer_time::{remap_prop, remappable};
use crate::{EngineError, Result, Session};

const CMD: &str = "clip.speedRamp";
const LINEAR_INFLUENCE: f64 = 1.0 / 3.0;
const MIN_SPEED: f64 = 5.0;
const MAX_SPEED: f64 = 2000.0;
const MAX_POINTS: usize = 64;

#[derive(Clone, Copy)]
struct Point {
    at: f64,
    speed: f64,
}

fn preset(name: &str) -> Option<&'static [(f64, f64)]> {
    Some(match name {
        "slowMiddle" => &[(0.0, 200.0), (0.35, 200.0), (0.45, 30.0), (0.55, 30.0), (0.65, 200.0), (1.0, 200.0)],
        "fastMiddle" => &[(0.0, 60.0), (0.3, 60.0), (0.45, 400.0), (0.55, 400.0), (0.7, 60.0), (1.0, 60.0)],
        "fastStart" => &[(0.0, 500.0), (0.3, 400.0), (0.5, 100.0), (1.0, 100.0)],
        "fastEnd" => &[(0.0, 100.0), (0.5, 100.0), (0.7, 400.0), (1.0, 500.0)],
        "accelerate" => &[(0.0, 50.0), (1.0, 300.0)],
        "decelerate" => &[(0.0, 300.0), (1.0, 50.0)],
        "pulse" => &[(0.0, 300.0), (0.2, 50.0), (0.4, 300.0), (0.6, 50.0), (0.8, 300.0), (1.0, 50.0)],
        _ => return None,
    })
}

fn points(p: &Value) -> Result<Vec<Point>> {
    let raw: Vec<(f64, f64)> = match p.get("points").and_then(Value::as_array) {
        Some(list) => list
            .iter()
            .map(|entry| Some((entry.get("at")?.as_f64()?, entry.get("speed")?.as_f64()?)))
            .collect::<Option<_>>()
            .ok_or_else(|| bad(CMD, "points: [{at: 0-1, speed: percent}]"))?,
        None => {
            let name = str_p(p, "preset").unwrap_or("slowMiddle");
            preset(name).ok_or_else(|| bad(CMD, format!("unknown preset `{name}`")))?.to_vec()
        }
    };
    if raw.len() > MAX_POINTS {
        return Err(bad(CMD, "too many points"));
    }
    if raw.iter().any(|(at, speed)| !(0.0..=1.0).contains(at) || !(MIN_SPEED..=MAX_SPEED).contains(speed)) {
        return Err(bad(CMD, format!("at must be 0-1 and speed {MIN_SPEED}-{MAX_SPEED} percent")));
    }
    let mut out: Vec<Point> = raw.into_iter().map(|(at, speed)| Point { at, speed: speed / 100.0 }).collect();
    out.sort_by(|a, b| a.at.total_cmp(&b.at));
    out.dedup_by(|a, b| (a.at - b.at).abs() < 1e-6);
    let (Some(first), Some(last)) = (out.first().copied(), out.last().copied()) else { return Err(bad(CMD, "at least one point")) };
    if first.at > 0.0 {
        out.insert(0, Point { at: 0.0, ..first });
    }
    if last.at < 1.0 {
        out.push(Point { at: 1.0, ..last });
    }
    Ok(out)
}

pub(super) fn curve(points: &[(f64, f64)], source: (f64, f64)) -> Vec<(f64, f64, f64)> {
    let length = source.1 - source.0;
    let mut time = 0.0;
    let mut out = vec![];
    for (index, (at, speed)) in points.iter().enumerate() {
        if index > 0 {
            let (before, slow) = points[index - 1];
            time += 2.0 * (at - before) * length / (slow + speed);
        }
        out.push((time, source.0 + at * length, *speed));
    }
    out
}

fn key(time: Tick, value: f64, speed: f64) -> Keyframe {
    let ease = Ease { speed, influence: LINEAR_INFLUENCE };
    let mut key = Keyframe::new(time, KV::Scalar(value));
    key.in_interp = Interp::Bezier;
    key.out_interp = Interp::Bezier;
    key.in_ease = vec![ease];
    key.out_ease = vec![ease];
    key.continuous = true;
    key
}

#[derive(Clone, Copy)]
struct Change {
    id: LayerId,
    start: Tick,
    before: Tick,
    after: Tick,
}

fn runs(changes: &[Change]) -> Vec<Vec<Change>> {
    let mut sorted = changes.to_vec();
    sorted.sort_by_key(|change| change.start);
    let mut out: Vec<Vec<Change>> = vec![];
    for change in sorted {
        match out.last_mut() {
            Some(run) if run.iter().any(|other| other.before > change.start) => run.push(change),
            _ => out.push(vec![change]),
        }
    }
    out
}

fn make_room(comp: &mut Comp, track_of: &Tracks, run: &[Change], ripple: &mut Ripple) {
    let ids: Vec<LayerId> = run.iter().map(|change| change.id).collect();
    let own = own_tracks(comp, track_of, &ids);
    let before = run.iter().map(|change| change.before).max().unwrap_or(Tick::ZERO);
    let after = run.iter().map(|change| change.after).max().unwrap_or(Tick::ZERO);
    if after < before {
        close(comp, track_of, (after, before), &own, ripple);
        ripple.cuts.clear();
    } else {
        open(comp, track_of, before, after - before, &own, &ids, &ripple.music);
    }
}

pub(super) fn apply(s: &mut Session, p: &Value) -> Result<Value> {
    let points: Vec<(f64, f64)> = points(p)?.into_iter().map(|point| (point.at, point.speed)).collect();
    let ripple = b_p(p, "ripple").unwrap_or(true);
    let (cid, ids) = layers_p(s, p)?;
    let ids = unlocked(s, cid, ids, CMD)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let mut targets: Vec<(LayerId, Tick, f64, f64)> = vec![];
    let timed = |layer: &l8engine_project::Layer| {
        remappable(layer) && layer.source.item().and_then(|item| s.project.item(item)).is_some_and(|item| item.duration().is_some())
    };
    for layer in comp.layers.iter().filter(|layer| ids.contains(&layer.id) && timed(layer)) {
        if layer.stretch < 0.0 {
            return Err(bad(CMD, format!("“{}” plays backwards; turn that off first", layer.name)));
        }
        let shown = |at: Tick| l8engine_render::EvalCtx::new(&s.project, cid, comp, at).source_time(layer).seconds();
        let frame = comp.frame_duration();
        let keyed = |at: Tick, last: bool| {
            let keys = &layer.props.get("timeRemap")?.keys;
            let key = if last { keys.last() } else { keys.first() }?;
            ((layer.comp_time(key.time) - at).abs() <= frame).then(|| key.value.as_f64())
        };
        let ends =
            (keyed(layer.in_point, false).unwrap_or_else(|| shown(layer.in_point)), keyed(layer.out_point, true).unwrap_or_else(|| shown(layer.out_point)));
        if ends.1 - ends.0 <= 0.0 {
            return Err(bad(CMD, format!("“{}” has no forward range to speed up", layer.name)));
        }
        targets.push((layer.id, layer.in_point, ends.0, ends.1));
    }
    if targets.is_empty() {
        return Err(bad(CMD, "select a video, audio or composition clip"));
    }
    let ramp = |s: &mut Session, room: &mut Ripple| {
        s.edit("Speed Ramp", None, |project, _| {
            let mut next = project.next_id;
            let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
            let rate = comp.frame_rate;
            let track_of = tracks(comp);
            let crowded = overlaps(comp, &track_of);
            let mut changed = vec![];
            for (id, start, from, to) in &targets {
                let keys = curve(&points, (*from, *to));
                let length = rate.snap_nearest(Tick::from_seconds_f64(keys.last().map_or(0.0, |key| key.0))).max(rate.frame_duration());
                let layer = comp.layers.find_mut(|layer| layer.id == *id).ok_or(EngineError::NoComp)?;
                let base = layer.layer_time(layer.in_point);
                let scale = 100.0 / layer.stretch;
                let mut remap = layer.props.get("timeRemap").cloned().unwrap_or_else(|| remap_prop(&mut Ids(&mut next)));
                remap.keys = keys.iter().map(|(time, value, speed)| key(base + Tick::from_seconds_f64(time * scale), *value, speed / scale)).collect();
                remap.value = KV::Scalar(*from);
                remap.expr = None;
                match layer.props.get_mut("timeRemap") {
                    Some(existing) => *existing = remap,
                    None => layer.props.children.insert(0, l8engine_project::Node::Prop(remap)),
                }
                let before = std::mem::replace(&mut layer.out_point, *start + length);
                changed.push(Change { id: *id, start: *start, before, after: *start + length });
            }
            if ripple {
                let runs = runs(&changed);
                if runs.iter().any(|run| run.iter().any(|change| run.iter().any(|other| change.start >= other.before))) {
                    return Err(bad(CMD, "the selected clips overlap each other in time"));
                }
                for run in runs.iter().rev() {
                    make_room(comp, &track_of, run, room);
                }
            }
            if overlaps(comp, &track_of) > crowded {
                return Err(bad(CMD, "the next clip is in the way"));
            }
            project.next_id = next;
            let comp = project.comp(cid).ok_or(EngineError::NoComp)?;
            Ok(changed
                .iter()
                .filter_map(|change| comp.layer(change.id))
                .map(|layer| json!({"layer": layer.id.0, "in": layer.in_point.seconds(), "out": layer.out_point.seconds()}))
                .collect::<Vec<_>>())
        })
    };
    let changed = if ripple { super::following_content(s, cid, "Speed Ramp", ramp) } else { ramp(s, &mut Ripple::default()) }?;
    Ok(json!({"layers": changed}))
}
