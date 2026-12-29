use crate::{AudioFades, Comp, FootageKind, ItemKind, Layer, LayerId, LayerSource, Project, Tick};
use serde::{Deserialize, Serialize};

pub const MAX_TRANSITION_SECONDS: i64 = 60;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ClipEdge {
    Start,
    End,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum FadeCurve {
    #[default]
    Linear,
    Smooth,
    Exponential,
}

const EXPONENT: f64 = 4.0;

impl FadeCurve {
    pub fn is_linear(&self) -> bool {
        *self == FadeCurve::Linear
    }

    pub fn progress(self, p: f64) -> f64 {
        let p = p.clamp(0.0, 1.0);
        match self {
            FadeCurve::Linear => p,
            FadeCurve::Smooth => p * p * (3.0 - 2.0 * p),
            FadeCurve::Exponential => ((EXPONENT * p).exp() - 1.0) / (EXPONENT.exp() - 1.0),
        }
    }

    pub fn audio_gain(self, p: f64) -> f64 {
        match self {
            FadeCurve::Smooth => (p.clamp(0.0, 1.0) * std::f64::consts::FRAC_PI_2).sin(),
            _ => self.progress(p),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TransitionKind {
    Dissolve,
    DipBlack,
    DipWhite,
    Wipe,
    Push,
    Slide,
    Zoom,
    Blur,
}

impl TransitionKind {
    pub fn directional(self) -> bool {
        matches!(self, TransitionKind::Wipe | TransitionKind::Push | TransitionKind::Slide)
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TransitionDirection {
    #[default]
    Right,
    Left,
    Up,
    Down,
}

impl TransitionDirection {
    fn is_right(&self) -> bool {
        *self == TransitionDirection::Right
    }

    pub fn vector(self) -> [f64; 2] {
        match self {
            TransitionDirection::Right => [1.0, 0.0],
            TransitionDirection::Left => [-1.0, 0.0],
            TransitionDirection::Up => [0.0, -1.0],
            TransitionDirection::Down => [0.0, 1.0],
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipTransition {
    pub kind: TransitionKind,
    #[serde(default, skip_serializing_if = "TransitionDirection::is_right")]
    pub direction: TransitionDirection,
    pub duration: Tick,
    #[serde(default, skip_serializing_if = "FadeCurve::is_linear")]
    pub curve: FadeCurve,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub joined: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipTransitions {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start: Option<ClipTransition>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end: Option<ClipTransition>,
}

impl ClipTransitions {
    pub fn is_empty(&self) -> bool {
        self.start.is_none() && self.end.is_none()
    }

    pub fn at(&self, edge: ClipEdge) -> Option<ClipTransition> {
        match edge {
            ClipEdge::Start => self.start,
            ClipEdge::End => self.end,
        }
    }

    pub fn set(&mut self, edge: ClipEdge, transition: Option<ClipTransition>) {
        match edge {
            ClipEdge::Start => self.start = transition,
            ClipEdge::End => self.end = transition,
        }
    }

    pub fn effective(&self, span: Tick) -> [Tick; 2] {
        let length = |t: Option<ClipTransition>| t.map_or(Tick::ZERO, |t| t.duration);
        fit_ramps(length(self.start), length(self.end), span)
    }
}

pub(crate) fn fit_ramps(a: Tick, b: Tick, span: Tick) -> [Tick; 2] {
    let (a, b, span) = (a.max(Tick::ZERO), b.max(Tick::ZERO), span.max(Tick::ZERO));
    let total = a + b;
    if total <= span {
        return [a, b];
    }
    let left = Tick((i128::from(a.0) * i128::from(span.0) / i128::from(total.0)) as i64);
    [left, span - left]
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct JoinWindow {
    pub start: Tick,
    pub cut: Tick,
    pub end: Tick,
}

impl JoinWindow {
    pub fn contains(&self, t: Tick) -> bool {
        t >= self.start && t < self.end
    }

    pub fn progress(&self, t: Tick) -> f64 {
        let span = (self.end - self.start).0;
        if span <= 0 { 1.0 } else { ((t - self.start).0 as f64 / span as f64).clamp(0.0, 1.0) }
    }
}

pub fn supports_transitions(layer: &Layer) -> bool {
    layer.source.is_av() && layer.out_point > layer.in_point
}

impl Layer {
    pub fn clear_edge(&mut self, edge: ClipEdge) {
        self.transitions.set(edge, None);
        self.audio_fades.clear(edge);
    }
}

impl Comp {
    fn row(&self, id: LayerId) -> Option<(usize, bool)> {
        let at = self.timeline_tracks.iter().position(|t| t.layers.contains(&id))?;
        let alone = self.timeline_tracks[at].layers.iter().filter(|l| self.layer(**l).is_some()).count() == 1;
        Some((at, alone))
    }

    fn same_row(&self, a: LayerId, b: LayerId) -> bool {
        self.row(a).zip(self.row(b)).is_some_and(|((x, _), (y, _))| x == y)
    }

    pub fn can_join(&self, a: LayerId, b: LayerId) -> bool {
        let alone = |id| self.row(id).is_none_or(|(_, alone)| alone);
        self.same_row(a, b) || (alone(a) && alone(b))
    }

    fn partner<K: PartialEq>(&self, layer: &Layer, edge: ClipEdge, key: impl Fn(&Layer, ClipEdge) -> Option<K>) -> Option<&Layer> {
        let own = key(layer, edge)?;
        let cut = match edge {
            ClipEdge::Start => layer.in_point,
            ClipEdge::End => layer.out_point,
        };
        let tolerance = Tick(self.frame_duration().0 / 2);
        let near = |t: Tick| (t - cut).abs() < tolerance;
        let ends = |edge: ClipEdge| {
            self.layers.iter().enumerate().filter(move |(_, l)| {
                near(match edge {
                    ClipEdge::Start => l.in_point,
                    ClipEdge::End => l.out_point,
                })
            })
        };
        let matching = |edge: ClipEdge| ends(edge).filter(|(_, l)| key(l, edge).as_ref() == Some(&own)).collect::<Vec<_>>();
        let mut outgoing = matching(ClipEdge::End);
        let mut incoming = matching(ClipEdge::Start);
        let mut pairs = vec![];
        for across_rows in [false, true] {
            outgoing.retain(|&(i, out)| {
                let nearest = incoming
                    .iter()
                    .enumerate()
                    .filter(|(_, (_, l))| l.id != out.id && (across_rows || self.same_row(out.id, l.id)))
                    .min_by_key(|(_, (j, _))| i.abs_diff(*j))
                    .map(|(slot, _)| slot);
                let Some(slot) = nearest else { return true };
                pairs.push((out, incoming.remove(slot).1));
                false
            });
        }
        let (out, into) = pairs.into_iter().find(|(out, into)| if edge == ClipEdge::End { out.id == layer.id } else { into.id == layer.id })?;
        Some(if edge == ClipEdge::End { into } else { out })
    }

    pub fn transition_partner(&self, layer: &Layer, edge: ClipEdge) -> Option<&Layer> {
        self.partner(layer, edge, |l, edge| l.transitions.at(edge).filter(|t| t.joined && supports_transitions(l)).map(|t| (t.kind, t.direction, t.curve)))
    }

    pub fn audio_partner(&self, layer: &Layer, edge: ClipEdge) -> Option<&Layer> {
        self.partner(layer, edge, |l, edge| l.audio_fades.joined(edge).then(|| l.audio_fades.curve(edge)))
    }

    pub fn transition_window(&self, layer: &Layer, edge: ClipEdge) -> Option<JoinWindow> {
        let partner = self.transition_partner(layer, edge)?;
        let (out, into) = if edge == ClipEdge::End { (layer, partner) } else { (partner, layer) };
        let before = out.transitions.effective(out.out_point - out.in_point)[1];
        let after = into.transitions.effective(into.out_point - into.in_point)[0];
        Some(JoinWindow { start: into.in_point - before, cut: into.in_point, end: into.in_point + after })
    }

    pub fn audio_window(&self, layer: &Layer, edge: ClipEdge) -> Option<JoinWindow> {
        let partner = self.audio_partner(layer, edge)?;
        let (out, into) = if edge == ClipEdge::End { (layer, partner) } else { (partner, layer) };
        let before = out.audio_fades.effective(out.out_point - out.in_point)[1];
        let after = into.audio_fades.effective(into.out_point - into.in_point)[0];
        Some(JoinWindow { start: into.in_point - before, cut: into.in_point, end: into.in_point + after })
    }

    pub fn has_transitions(&self) -> bool {
        self.layers.iter().any(|l| !l.transitions.is_empty())
    }

    pub fn has_joins(&self) -> bool {
        self.layers.iter().any(|l| [l.transitions.start, l.transitions.end].into_iter().flatten().any(|t| t.joined))
    }

    pub fn shows(&self, layer: &Layer, t: Tick) -> bool {
        layer.is_active_at(t) || [ClipEdge::Start, ClipEdge::End].into_iter().any(|edge| self.transition_window(layer, edge).is_some_and(|w| w.contains(t)))
    }

    pub fn transition_reach(&self) -> Tick {
        self.layers
            .iter()
            .flat_map(|l| [l.transitions.start, l.transitions.end])
            .flatten()
            .filter(|t| t.joined)
            .fold(Tick::ZERO, |reach, t| reach.max(t.duration))
    }
}

impl Project {
    pub fn material_span(&self, comp: &Comp, layer: &Layer) -> (Tick, Tick) {
        let own = self.source_span(layer);
        let matte = layer.track_matte.and_then(|m| comp.layer(m.layer)).map_or((Tick::MIN, Tick::MAX), |m| (m.in_point, m.out_point));
        (own.0.max(matte.0), own.1.min(matte.1))
    }

    pub fn source_span(&self, layer: &Layer) -> (Tick, Tick) {
        let everything = (Tick::MIN, Tick::MAX);
        if layer.props.get("timeRemap").is_some() {
            return everything;
        }
        let duration = match &layer.source {
            LayerSource::Footage { item } => match self.item(*item).map(|i| &i.kind) {
                Some(ItemKind::Footage(f)) if f.kind != FootageKind::Still && f.duration > Tick::ZERO => f.looped_duration(),
                _ => return everything,
            },
            LayerSource::Comp { item } => match self.comp(*item) {
                Some(c) => c.duration,
                None => return everything,
            },
            _ => return everything,
        };
        let (a, b) = (layer.comp_time(Tick::ZERO), layer.comp_time(duration));
        (a.min(b), a.max(b))
    }

    pub fn missing_material(&self, comp: &Comp, layer: &Layer, edge: ClipEdge, window: JoinWindow) -> bool {
        let (start, end) = self.material_span(comp, layer);
        match edge {
            ClipEdge::Start => window.start < start,
            ClipEdge::End => window.end > end,
        }
    }
}

impl AudioFades {
    pub fn joined(&self, edge: ClipEdge) -> bool {
        match edge {
            ClipEdge::Start => self.join_in,
            ClipEdge::End => self.join_out,
        }
    }

    pub fn curve(&self, edge: ClipEdge) -> FadeCurve {
        match edge {
            ClipEdge::Start => self.curve_in,
            ClipEdge::End => self.curve_out,
        }
    }

    pub fn clear(&mut self, edge: ClipEdge) {
        match edge {
            ClipEdge::Start => (self.fade_in_ms, self.curve_in, self.join_in) = (0, FadeCurve::Linear, false),
            ClipEdge::End => (self.fade_out_ms, self.curve_out, self.join_out) = (0, FadeCurve::Linear, false),
        }
    }
}

#[cfg(test)]
mod tests;
