use l8engine_project::{FootageKind, ItemId, ItemKind, Layer, LayerId, LayerSource, Project};
use l8engine_render::audio::comp_has_audio;
use l8engine_time::Tick;
use serde_json::json;

use super::sync::{Ripple, is_clip, music};
use crate::cmd::addons::{self, lasts_forever};
use crate::cmd::app_more::grouped;
use crate::{EngineError, Result, Session};

struct Bed {
    id: LayerId,
    span: (Tick, Tick),
    sound: bool,
}

pub(crate) fn source_end(project: &Project, layer: &Layer) -> Option<Tick> {
    if let Some(remap) = layer.props.get("timeRemap") {
        return remap.keys.last().map(|key| layer.comp_time(key.time));
    }
    let length = match &layer.source {
        LayerSource::Footage { item } => match project.item(*item).map(|item| &item.kind) {
            Some(ItemKind::Footage(footage)) if footage.kind != FootageKind::Still => Some(footage.looped_duration()),
            _ => None,
        },
        LayerSource::Comp { item } => project.comp(*item).map(|comp| comp.duration),
        _ => None,
    }?;
    Some(layer.comp_time(Tick::ZERO).max(layer.comp_time(length)))
}

fn sounding(project: &Project, cid: ItemId) -> Vec<(LayerId, [Tick; 3])> {
    let audible = |layer: &&Layer| {
        layer.switches.audio
            && match &layer.source {
                LayerSource::Footage { item } => {
                    matches!(project.item(*item).map(|item| &item.kind), Some(ItemKind::Footage(footage)) if footage.has_audio || footage.kind == FootageKind::Audio)
                }
                LayerSource::Comp { item } => project.comp(*item).is_some_and(|comp| comp.addon.is_none()) && comp_has_audio(project, *item),
                _ => false,
            }
    };
    let layers = project.comp(cid).into_iter().flat_map(|comp| comp.layers.iter());
    layers.filter(audible).map(|layer| (layer.id, [layer.start_time, layer.in_point, layer.out_point])).collect()
}

fn accompanies(project: &Project, cid: ItemId, sound: LayerId) -> bool {
    sounding(project, cid).iter().any(|(id, _)| *id != sound)
}

fn beds(project: &Project, cid: ItemId) -> Vec<Bed> {
    let Some(comp) = project.comp(cid) else { return vec![] };
    let sounds = music(project, cid);
    let goes_on = |layer: &Layer| source_end(project, layer).is_some_and(|end| end - layer.out_point >= comp.frame_duration());
    let bed = |layer: &Layer| {
        let sound = sounds.contains(&layer.id);
        let ends = layer.out_point == comp.duration || (sound && sounds.len() == 1 && layer.out_point < comp.duration);
        let fits = layer.in_point <= Tick::ZERO && ends;
        (fits && if sound { goes_on(layer) && accompanies(project, cid, layer.id) } else { addons::fills_the_video(project, layer) }).then_some(Bed {
            id: layer.id,
            span: (layer.in_point, layer.out_point),
            sound,
        })
    };
    comp.layers.iter().filter_map(bed).collect()
}

fn content_end(project: &Project, cid: ItemId, beds: &[Bed]) -> Option<(Tick, Tick)> {
    let comp = project.comp(cid)?;
    let duration = comp.frame_rate.snap_nearest(comp.duration);
    let sounds = music(project, cid);
    let drawn = |layer: &Layer| is_clip(layer) && !sounds.contains(&layer.id) && layer.switches.video && !layer.switches.adjustment && !layer.switches.guide;
    let has_clips = comp.layers.iter().any(|layer| drawn(layer) && !lasts_forever(project, layer));
    let backdrop = |layer: &Layer| has_clips && layer.in_point <= Tick::ZERO && layer.out_point >= comp.duration && lasts_forever(project, layer);
    let inside = |layer: &Layer| comp.frame_rate.snap_nearest(layer.out_point) <= duration;
    let counts = |layer: &&Layer| if sounds.contains(&layer.id) { inside(layer) } else { drawn(layer) && !backdrop(layer) };
    let own = |layer: &&Layer| !beds.iter().any(|bed| bed.id == layer.id);
    let end = comp.layers.iter().filter(own).filter(counts).map(|layer| layer.out_point).max()?;
    Some((comp.frame_rate.snap_nearest(end), duration))
}

fn shorten(s: &mut Session, cid: ItemId, end: Tick, beds: &[Bed]) -> Result<()> {
    let old = s.project.comp(cid).ok_or(EngineError::NoComp)?.duration;
    s.execute("comp.settings", json!({"comp": cid.0, "duration": end.seconds()}))?;
    if beds.iter().any(|bed| bed.sound) {
        s.edit("Trim Music", None, |project, _| {
            let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
            let end = comp.duration;
            for layer in comp.layers.iter_mut_where(|layer| !layer.switches.locked && beds.iter().any(|bed| bed.sound && bed.id == layer.id)) {
                layer.out_point = layer.out_point.min(end);
            }
            Ok(())
        })?;
    }
    addons::follow(s, cid, old, &mut vec![])?;
    if s.active_comp_id() == Some(cid) {
        s.set_time(s.time());
    }
    Ok(())
}

pub(crate) fn following_content<T>(s: &mut Session, cid: ItemId, label: &str, f: impl FnOnce(&mut Session, &mut Ripple) -> Result<T>) -> Result<T> {
    let before = s.project.clone();
    grouped(s, label, |s| {
        let mut ripple = Ripple::new(&before, cid);
        let done = f(s, &mut ripple)?;
        let spoken = sounding(&before, cid);
        if spoken.is_empty() || sounding(&s.project, cid) != spoken {
            addons::follow_cuts(s, cid, &addons::captions(&before, cid), &ripple.cuts)?;
        }
        let mut beds = beds(&before, cid);
        let whole = before.comp(cid).map(|comp| comp.duration);
        beds.retain(|bed| !bed.sound || Some(bed.span.1) == whole || accompanies(&s.project, cid, bed.id));
        beds.retain(|bed| s.project.comp(cid).and_then(|comp| comp.layer(bed.id)).is_some_and(|layer| (layer.in_point, layer.out_point) == bed.span));
        let filled = content_end(&before, cid, &beds).is_some_and(|(end, duration)| end >= duration);
        if let Some((end, _)) = content_end(&s.project, cid, &beds).filter(|(end, duration)| filled && end < duration) {
            shorten(s, cid, end, &beds)?;
        }
        Ok(done)
    })
}
