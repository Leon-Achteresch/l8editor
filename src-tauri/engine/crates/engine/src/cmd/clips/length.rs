use std::collections::HashSet;

use l8engine_project::{Comp, ItemId, LayerId};
use l8engine_time::Tick;
use serde_json::json;

use super::sync::{is_clip, music};
use crate::cmd::app_more::grouped;
use crate::{Result, Session};

fn content_end(comp: &Comp, music: &HashSet<LayerId>) -> Option<Tick> {
    let shown = || comp.layers.iter().filter(|layer| is_clip(layer) && !layer.switches.adjustment && (layer.switches.video || music.contains(&layer.id)));
    let pictures = shown().filter(|layer| !music.contains(&layer.id)).map(|layer| layer.out_point).max();
    pictures.or_else(|| shown().map(|layer| layer.out_point).max()).map(|end| comp.frame_rate.snap_nearest(end))
}

pub(crate) fn following_content<T>(s: &mut Session, cid: ItemId, label: &str, f: impl FnOnce(&mut Session) -> Result<T>) -> Result<T> {
    let end = |s: &Session| s.project.comp(cid).and_then(|comp| Some((content_end(comp, &music(s, cid))?, comp.duration)));
    let filled = end(s).is_some_and(|(end, duration)| end == duration);
    grouped(s, label, |s| {
        let done = f(s)?;
        if let Some((end, _)) = end(s).filter(|(end, duration)| filled && end < duration) {
            s.execute("comp.settings", json!({"comp": cid.0, "duration": end.seconds()}))?;
            if s.active_comp_id() == Some(cid) {
                s.set_time(s.time());
            }
        }
        Ok(done)
    })
}
