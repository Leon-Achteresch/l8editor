//! Clip-relative audio envelope settings. Durations are in composition milliseconds.
use crate::{FootageKind, ItemKind, Layer, LayerSource, Project, Tick};
use serde::{Deserialize, Serialize};

pub const MAX_AUDIO_FADE_MS: u32 = 60_000;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AudioFades {
    pub fade_in_ms: u32,
    pub fade_out_ms: u32,
}

impl AudioFades {
    pub fn is_empty(&self) -> bool {
        self.fade_in_ms == 0 && self.fade_out_ms == 0
    }

    /// Keep the requested proportion when both ramps together exceed the clip.
    /// The exact tick split leaves no overlap, even for a one-frame clip.
    pub fn effective(self, span: Tick) -> [Tick; 2] {
        let a = Tick::from_units(i64::from(self.fade_in_ms), 1000);
        let b = Tick::from_units(i64::from(self.fade_out_ms), 1000);
        let total = a + b;
        let span = span.max(Tick::ZERO);
        if total <= span {
            return [a, b];
        }
        let left = Tick((i128::from(a.0) * i128::from(span.0) / i128::from(total.0)) as i64);
        [left, span - left]
    }
}

/// Fades currently apply to direct, decodable audio-only footage with forward timing.
pub fn supports_audio_fades(project: &Project, layer: &Layer) -> bool {
    let LayerSource::Footage { item } = layer.source else { return false };
    layer.stretch.is_finite()
        && layer.stretch > 0.0
        && layer.out_point > layer.in_point
        && matches!(project.item(item).map(|source| &source.kind),
            Some(ItemKind::Footage(f)) if f.kind == FootageKind::Audio && f.has_audio && !f.missing)
}
