use l8engine_project::{FootageKind, ItemId, ItemKind, LayerId, TimelineTrack, TimelineTrackKind};
use l8engine_time::FrameRate;
use serde_json::{Value, json};

use super::str_p;
use crate::{EngineError, Result, Session};

const SAME_RATE: f64 = 0.01;
const WHOLE_MULTIPLE: f64 = 0.0005;
const STICKER_CODECS: [&str; 2] = ["GIF", "WebP"];
const RATES: [FrameRate; 9] = [
    FrameRate::FPS_23_976,
    FrameRate::FPS_24,
    FrameRate::FPS_25,
    FrameRate::FPS_29_97,
    FrameRate::FPS_30,
    FrameRate::FPS_48,
    FrameRate::FPS_50,
    FrameRate::FPS_59_94,
    FrameRate::FPS_60,
];

#[derive(Clone, Copy)]
pub(super) struct Fit {
    comp: ItemId,
    size: bool,
}

pub(super) fn wanted(s: &Session, target: Option<ItemId>, p: &Value) -> Option<Fit> {
    let size = match str_p(p, "fitEmptyComp")? {
        "all" => true,
        "timing" => false,
        _ => return None,
    };
    let comp = target?;
    let only_made = matches!(s.history.undo.as_slice(), [(label, _)] if label == "New Composition");
    let alone = s.project.items.values().all(|item| item.id == comp) && s.project.comp(comp)?.layers.is_empty();
    (only_made && alone).then_some(Fit { comp, size })
}

fn playback_rate(rate: FrameRate) -> FrameRate {
    let fps = rate.as_f64();
    let off = |known: &FrameRate| (known.as_f64() - fps).abs() / known.as_f64();
    let nearest = RATES.into_iter().min_by(|a, b| off(a).total_cmp(&off(b))).filter(|known| off(known) <= SAME_RATE);
    let even = |known: &FrameRate| {
        let ratio = known.as_f64().max(fps) / known.as_f64().min(fps);
        (ratio - ratio.round()).abs() / ratio <= WHOLE_MULTIPLE
    };
    let slower = fps <= FrameRate::FPS_60.as_f64();
    let multiple = if slower { RATES.into_iter().find(even) } else { RATES.into_iter().rev().find(even) };
    nearest.or(multiple).unwrap_or(if fps < FrameRate::FPS_30.as_f64() { FrameRate::FPS_30 } else { FrameRate::FPS_60 })
}

pub(super) fn before(s: &mut Session, fit: Fit, items: &[u64]) -> Result<bool> {
    let first = items.iter().find_map(|id| match &s.project.item(ItemId(*id))?.kind {
        ItemKind::Footage(f) if f.kind == FootageKind::Video && f.has_video && f.width > 0 && f.height > 0 && !STICKER_CODECS.contains(&f.codec.as_str()) => Some(f.clone()),
        _ => None,
    });
    let Some(video) = first else { return Ok(false) };
    if fit.size {
        let width = (f64::from(video.width) * video.pixel_aspect).round();
        let rate = playback_rate(video.frame_rate);
        s.execute("comp.settings", json!({"comp": fit.comp.0, "width": width as u64, "height": video.height, "frameRate": rate.as_f64()}))?;
    }
    Ok(true)
}

pub(super) fn after(s: &mut Session, fit: Fit, items: &[u64]) -> Result<()> {
    let pictures: Vec<ItemId> = items
        .iter()
        .map(|id| ItemId(*id))
        .filter(|id| match s.project.item(*id).map(|item| &item.kind) {
            Some(ItemKind::Footage(f)) => f.has_video,
            Some(ItemKind::Solid(_) | ItemKind::Comp(_)) => true,
            _ => false,
        })
        .collect();
    let end = s.edit("Import", None, |project, _| {
        let comp = project.comp_mut(fit.comp).ok_or(EngineError::NoComp)?;
        let rate = comp.frame_rate;
        let mut at = l8engine_time::Tick::ZERO;
        let mut placed: Vec<LayerId> = vec![];
        for picture in &pictures {
            let Some(layer) = comp.layers.find_mut(|layer| layer.source.item() == Some(*picture)) else { continue };
            let by = at - layer.in_point;
            layer.start_time += by;
            layer.in_point = at;
            at = rate.snap(layer.out_point + by).max(at + rate.frame_duration());
            layer.out_point = at;
            placed.push(layer.id);
        }
        if let [first, _, ..] = placed[..] {
            comp.timeline_tracks = vec![TimelineTrack { id: format!("layer-{}", first.0), name: "Video".into(), kind: TimelineTrackKind::Video, layers: placed }];
        }
        Ok(at)
    })?;
    s.execute("comp.settings", json!({"comp": fit.comp.0, "duration": end.seconds()}))?;
    Ok(())
}

#[cfg(test)]
mod tests;
