//! Clip-relative audio envelope settings. Durations are in composition milliseconds.
use crate::transitions::fit_ramps;
use crate::{FadeCurve, ItemKind, Layer, LayerSource, Project, Tick};
use serde::{Deserialize, Serialize};

pub const MAX_AUDIO_FADE_MS: u32 = 60_000;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AudioFades {
    pub fade_in_ms: u32,
    pub fade_out_ms: u32,
    #[serde(default, skip_serializing_if = "FadeCurve::is_linear")]
    pub curve_in: FadeCurve,
    #[serde(default, skip_serializing_if = "FadeCurve::is_linear")]
    pub curve_out: FadeCurve,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub join_in: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub join_out: bool,
}

impl AudioFades {
    pub fn is_empty(&self) -> bool {
        self.fade_in_ms == 0 && self.fade_out_ms == 0 && !self.join_in && !self.join_out
    }

    /// Keep the requested proportion when both ramps together exceed the clip.
    /// The exact tick split leaves no overlap, even for a one-frame clip.
    pub fn effective(self, span: Tick) -> [Tick; 2] {
        let a = Tick::from_units(i64::from(self.fade_in_ms), 1000);
        let b = Tick::from_units(i64::from(self.fade_out_ms), 1000);
        fit_ramps(a, b, span)
    }
}

pub fn supports_audio_fades(project: &Project, layer: &Layer) -> bool {
    let sounds = match &layer.source {
        LayerSource::Footage { item } => matches!(project.item(*item).map(|source| &source.kind), Some(ItemKind::Footage(f)) if f.has_audio && !f.missing),
        LayerSource::Comp { .. } => true,
        _ => false,
    };
    sounds && layer.stretch.is_finite() && layer.stretch > 0.0 && layer.out_point > layer.in_point
}
