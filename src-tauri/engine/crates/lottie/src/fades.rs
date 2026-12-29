use std::collections::BTreeSet;

use l8engine_keyframe::{Keyframe, Value};
use l8engine_project::{ClipEdge, Comp, FadeCurve, Layer, Property, TransitionKind};
use l8engine_time::Tick;

pub(crate) struct FadedOpacity {
    pub property: Option<Property>,
    pub complete: bool,
}

struct Ramp {
    from: Tick,
    to: Tick,
    curve: FadeCurve,
}

impl Ramp {
    fn gain(&self, t: Tick) -> f64 {
        let whole = (self.to - self.from).0 as f64;
        self.curve.progress((t - self.from).0 as f64 / whole)
    }

    fn times(&self, frame: Tick) -> Vec<Tick> {
        let (start, end) = (self.from.min(self.to), self.from.max(self.to));
        if self.curve.is_linear() { vec![start, end] } else { frames(start, end, frame) }
    }
}

fn frames(start: Tick, end: Tick, frame: Tick) -> Vec<Tick> {
    let count = (end - start).0 / frame.0.max(1);
    (0..=count).map(|i| start + Tick(frame.0 * i)).chain([end]).collect()
}

pub(crate) fn opacity(comp: &Comp, l: &Layer, p: &Property) -> FadedOpacity {
    let [fade_in, fade_out] = l.transitions.effective(l.out_point - l.in_point);
    let computed = p.expr.as_ref().is_some_and(|e| e.enabled && !e.text.trim().is_empty());
    let mut complete = true;
    let mut ramps = vec![];
    for (edge, length) in [(ClipEdge::Start, fade_in), (ClipEdge::End, fade_out)] {
        let Some(t) = l.transitions.at(edge) else { continue };
        if computed || t.kind != TransitionKind::Dissolve || comp.transition_partner(l, edge).is_some() {
            complete = false;
        } else if length > Tick::ZERO {
            let (from, to) = if edge == ClipEdge::Start { (l.in_point, l.in_point + length) } else { (l.out_point, l.out_point - length) };
            ramps.push(Ramp { from, to, curve: t.curve });
        }
    }
    if ramps.is_empty() {
        return FadedOpacity { property: None, complete };
    }
    let frame = comp.frame_duration();
    let times: BTreeSet<Tick> =
        if p.keys.is_empty() { ramps.iter().flat_map(|r| r.times(frame)).collect() } else { frames(l.in_point, l.out_point, frame).into_iter().collect() };
    let mut keys: Vec<Keyframe> = times
        .into_iter()
        .map(|t| {
            let at = l.layer_time(t);
            let gain: f64 = ramps.iter().map(|r| r.gain(t)).product();
            Keyframe::new(at, Value::Scalar(p.value_at(at).as_f64() * gain))
        })
        .collect();
    keys.sort_by_key(|k| k.time);
    FadedOpacity { property: Some(Property { keys, ..p.clone() }), complete }
}
