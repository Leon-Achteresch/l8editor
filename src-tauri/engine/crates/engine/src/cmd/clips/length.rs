use l8engine_project::{ItemId, Layer};
use l8engine_time::Tick;
use serde_json::json;

use super::sync::{is_clip, music};
use crate::cmd::{addons::lasts_forever, app_more::grouped};
use crate::{Result, Session};

fn content_end(s: &Session, cid: ItemId) -> Option<(Tick, Tick)> {
    let comp = s.project.comp(cid)?;
    let duration = comp.frame_rate.snap_nearest(comp.duration);
    let sounds = music(s, cid);
    let drawn = |layer: &Layer| is_clip(layer) && !sounds.contains(&layer.id) && layer.switches.video && !layer.switches.adjustment && !layer.switches.guide;
    let has_clips = comp.layers.iter().any(|layer| drawn(layer) && !lasts_forever(&s.project, layer));
    let backdrop = |layer: &Layer| has_clips && layer.in_point <= Tick::ZERO && layer.out_point >= comp.duration && lasts_forever(&s.project, layer);
    let inside = |layer: &Layer| comp.frame_rate.snap_nearest(layer.out_point) <= duration;
    let counts = |layer: &&Layer| if sounds.contains(&layer.id) { inside(layer) } else { drawn(layer) && !backdrop(layer) };
    let end = comp.layers.iter().filter(counts).map(|layer| layer.out_point).max()?;
    Some((comp.frame_rate.snap_nearest(end), duration))
}

pub(crate) fn following_content<T>(s: &mut Session, cid: ItemId, label: &str, f: impl FnOnce(&mut Session) -> Result<T>) -> Result<T> {
    let filled = content_end(s, cid).is_some_and(|(end, duration)| end >= duration);
    grouped(s, label, |s| {
        let done = f(s)?;
        if let Some((end, _)) = content_end(s, cid).filter(|(end, duration)| filled && end < duration) {
            s.execute("comp.settings", json!({"comp": cid.0, "duration": end.seconds()}))?;
            if s.active_comp_id() == Some(cid) {
                s.set_time(s.time());
            }
        }
        Ok(done)
    })
}
