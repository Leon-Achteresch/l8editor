mod attributes;
mod groups;
mod length;
mod links;
mod ripple;
mod speed_ramp;
mod split;
mod sync;
#[cfg(test)]
mod tests;

pub(crate) use groups::{expand as expand_groups, live as live_groups};
pub(crate) use length::following_content;
pub(crate) use links::relink;
pub(crate) use ripple::{cut_ranges, swallowed};
pub(crate) use sync::music;
pub(crate) use split::keep_together;

use super::{CommandSpec, has_comp, has_layers};
use crate::cmd;

pub fn specs() -> Vec<CommandSpec> {
    vec![
        cmd!(
            "clip.rippleDelete",
            "Ripple Delete",
            [],
            None,
            "{layers?} deletes the clips and moves everything after them earlier",
            has_layers,
            ripple::delete
        ),
        cmd!(
            "clip.closeGaps",
            "Close Gaps",
            [],
            None,
            "{layers?: close the gaps on these clips' tracks, track?: track id (without both: time where no clip is active, else the selected clips' tracks)}",
            has_comp,
            ripple::close_gaps
        ),
        cmd!(
            "clip.trimStart",
            "Ripple Trim Start to Playhead",
            [],
            None,
            "{layers?, time?, ripple? (true)} cuts away the clip's part before the playhead",
            has_comp,
            ripple::trim_start
        ),
        cmd!(
            "clip.trimEnd",
            "Ripple Trim End to Playhead",
            [],
            None,
            "{layers?, time?, ripple? (true)} cuts away the clip's part after the playhead",
            has_comp,
            ripple::trim_end
        ),
        cmd!(
            "clip.splitAll",
            "Split All Tracks",
            [],
            None,
            "{layers?, time?} splits every unlocked clip under the playhead and keeps tracks and groups",
            has_comp,
            split::split_all
        ),
        cmd!("clip.selectFrom", "Select Clips From Playhead", [], None, "{direction?: after|before, time?, track?: track id}", has_comp, split::select_from),
        cmd!("clip.group", "Group Clips", [], None, "{layers?} clips that are selected, moved and split together", has_layers, groups::group),
        cmd!("clip.ungroup", "Ungroup Clips", [], None, "{layers?}", has_layers, groups::ungroup),
        cmd!(
            "clip.pasteAttributes",
            "Paste Attributes",
            [],
            None,
            "{layers?, attributes?: [transform|opacity|blend|effects|masks|styles|audio] (default all)} from the copied clip",
            attributes::can_paste,
            attributes::paste
        ),
        cmd!(
            "clip.speedRamp",
            "Speed Ramp",
            [],
            None,
            "{layers?, preset?: slowMiddle|fastMiddle|fastStart|fastEnd|accelerate|decelerate|pulse, points?: [{at: 0-1 of the source, speed: percent}], ripple? (true)}",
            has_layers,
            speed_ramp::apply
        ),
    ]
}
