use l8engine_project::{ClipEdge, Comp, LayerId, TimelineTrack};

use super::{Result, bad};

pub(super) fn clear_destination(comp: &mut Comp, tracks: &mut [TimelineTrack], moved: LayerId, next_id: &mut u64) -> Result<Vec<LayerId>> {
    let clip = comp.layer(moved).ok_or_else(|| bad("comp.setTimelineTracks", "unknown clip"))?;
    let (start, end) = (clip.in_point, clip.out_point);
    let track = tracks.iter_mut().find(|track| track.layers.contains(&moved)).ok_or_else(|| bad("comp.setTimelineTracks", "destination track required"))?;
    let mut removed = vec![];
    let mut fragments = vec![];
    for id in track.layers.iter().copied().filter(|id| *id != moved) {
        let Some(layer) = comp.layer(id) else { continue };
        if layer.out_point <= start || layer.in_point >= end {
            continue;
        }
        if layer.switches.locked {
            return Err(bad("comp.setTimelineTracks", "destination contains a locked clip"));
        }
        let original = layer.clone();
        let Some(layer) = comp.layers.find_mut(|layer| layer.id == id) else { continue };
        let left = original.in_point < start;
        let right = original.out_point > end;
        match (left, right) {
            (true, true) => {
                layer.out_point = start;
                layer.clear_edge(ClipEdge::End);
                let mut fragment = original;
                fragment.audio_fades.fade_in_ms = 0;
                crate::cmd::edit::reid(&mut fragment, next_id);
                fragment.in_point = end;
                fragment.clear_edge(ClipEdge::Start);
                fragments.push(fragment);
            }
            (true, false) => {
                layer.out_point = start;
                layer.clear_edge(ClipEdge::End);
            }
            (false, true) => {
                layer.in_point = end;
                layer.clear_edge(ClipEdge::Start);
            }
            (false, false) => removed.push(id),
        }
    }
    comp.layers.retain(|layer| !removed.contains(&layer.id));
    track.layers.retain(|id| !removed.contains(id));
    for fragment in fragments {
        track.layers.push(fragment.id);
        comp.layers.push(fragment);
    }
    Ok(removed)
}
