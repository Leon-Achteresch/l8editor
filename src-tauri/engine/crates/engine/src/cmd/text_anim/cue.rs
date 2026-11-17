//! Bounded subtitle reveal policy for two existing selector presets.
use l8engine_project::PropGroup;
use l8engine_time::{FrameRate, Tick};
use serde::Deserialize;

use crate::{Result, cmd::bad};

#[derive(Clone, Copy, Default, Deserialize, PartialEq)]
pub(crate) enum CueAnimation {
    #[default]
    #[serde(rename = "none")]
    None,
    #[serde(rename = "typewriter")]
    Typewriter,
    #[serde(rename = "fadeUpCharacters")]
    FadeUpCharacters,
}

impl CueAnimation {
    pub fn preset(self) -> Option<&'static str> {
        match self {
            Self::None => None,
            Self::Typewriter => Some("typewriter"),
            Self::FadeUpCharacters => Some("fadeUpCharacters"),
        }
    }
}

pub(crate) fn reveal_end(rate: FrameRate, start: Tick, end: Tick) -> Result<Tick> {
    let first = rate.frame_at(start);
    let frames = rate.frame_at(end).checked_sub(first).unwrap_or(0);
    if rate.num <= 0 || rate.den <= 0 || start < Tick::ZERO || rate.tick_of(first) != start || rate.tick_of(rate.frame_at(end)) != end || frames < 2 {
        return Err(bad(
            "layer.applyTextPreset",
            "Animierte Untertitel benötigen mindestens zwei vollständige Frames. Für Einframe-Cues ohne Animation wählen.",
        ));
    }
    // Half the cue, rounded down to a whole frame. At least the final visible
    // frame holds the fully revealed text, even for a two-frame cue.
    Ok(rate.tick_of(first + frames / 2))
}

pub(super) fn fit_animator(animator: &mut PropGroup, start: Tick, end: Tick, preset: CueAnimation) -> Result<()> {
    let path = match preset {
        CueAnimation::Typewriter => "selectors/#1/start",
        CueAnimation::FadeUpCharacters => "selectors/#1/offset",
        CueAnimation::None => return Err(bad("layer.applyTextPreset", "Kein animiertes Cue-Preset gewählt.")),
    };
    let mut keyed = 0;
    let mut expression = false;
    animator.walk("", &mut |_, prop| {
        keyed += usize::from(!prop.keys.is_empty());
        expression |= prop.expr.is_some();
    });
    let prop = animator.prop_mut(path).ok_or_else(|| bad("layer.applyTextPreset", "Cue-Preset besitzt keinen passenden Selektor."))?;
    if keyed != 1 || prop.keys.len() != 2 || expression {
        return Err(bad("layer.applyTextPreset", "Cue-Preset hat eine nicht unterstützte Animationsstruktur."));
    }
    prop.keys[0].time = start;
    prop.keys[1].time = end;
    Ok(())
}
