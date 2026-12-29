mod activity;
mod beats;
pub(super) use beats::is_beat;
mod duck;
mod loudness;
mod mix;
mod peaks;
mod silences;
#[cfg(test)]
mod tests;

use super::{CommandSpec, has_comp};
use crate::{cmd, query};

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!(
            "audio.peaks",
            "Waveform Peaks",
            "{item, from?, to? (source seconds), rate?: 10-200 values per second} → {rate, from, peaks: [min, max, …]}",
            peaks::peaks
        ),
        query!(
            "audio.loudness",
            "Measure Loudness",
            "{comp?, layers? (default: the whole mix)} → {integrated (LUFS), peak (dBFS), seconds} after ITU-R BS.1770",
            loudness::measure
        ),
        cmd!(
            "audio.normalize",
            "Match Loudness",
            [],
            None,
            "{comp?, layers? (default: the whole mix), target?: LUFS (-14), peak?: dBFS (-1)}",
            has_comp,
            loudness::normalize
        ),
        cmd!(
            "audio.duck",
            "Lower Music Under Speech",
            [],
            None,
            "{music?: layers (default the selected ones), speech?: layers (default every other audible layer), amount?: dB (-12), attack?: s (0.25), release?: s (0.6)}",
            has_comp,
            duck::duck
        ),
        query!(
            "audio.silences",
            "Find Pauses",
            "{layer? (default the selected one), threshold?: dBFS (default from the clip), min?: s (0.5), padding?: s (0.1)} → {pauses: [{start, end}], seconds}",
            silences::find
        ),
        cmd!(
            "clip.removeSilences",
            "Remove Pauses",
            [],
            None,
            "{layer?, threshold?, min?, padding?} cuts the pauses out and closes the gaps",
            has_comp,
            silences::remove
        ),
        query!("audio.beats", "Find Beats", "{layer? (default the selected one)} → {bpm, beats: [comp seconds]}", beats::find),
        cmd!("audio.markBeats", "Mark Beats", [], None, "{layer?, every?: beats per marker (1)} adds composition markers on the beat", has_comp, beats::mark),
    ]
}
