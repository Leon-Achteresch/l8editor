use std::collections::HashMap;

use l8engine_project::{ClipEdge, Comp, FootageKind, ItemId, ItemKind, LayerId, Project, TimelineTrack, TimelineTrackKind};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::super::{bad, comp_id, f_p, layers_p, str_p};
use super::sync::{UNSAVED_TRACK, is_clip, track_index, tracks};
use crate::{EngineError, Result, Session};

pub(super) fn split_at(comp: &mut Comp, next: &mut u64, ids: &[LayerId], at: Tick) -> Vec<(LayerId, LayerId)> {
    let mut copies = vec![];
    for id in ids {
        let Some(index) = comp.layers.iter().position(|layer| layer.id == *id) else { continue };
        let Some(layer) = comp.layers.get_mut(index) else { continue };
        if layer.in_point >= at || layer.out_point <= at {
            continue;
        }
        let mut right = layer.clone();
        super::super::edit::reid(&mut right, next);
        right.in_point = at;
        right.clear_edge(ClipEdge::Start);
        layer.out_point = at;
        layer.clear_edge(ClipEdge::End);
        copies.push((*id, right.id));
        comp.layers.insert(index + 1, right);
    }
    let copy_of: HashMap<LayerId, LayerId> = copies.iter().copied().collect();
    let link = |id: LayerId| copy_of.get(&id).copied().unwrap_or(id);
    for layer in comp.layers.iter_mut_where(|layer| copies.iter().any(|(_, copy)| *copy == layer.id)) {
        super::relink(layer, |id| Some(link(id)));
    }
    keep_together(comp, &copies);
    copies
}

pub(crate) fn keep_together(comp: &mut Comp, copies: &[(LayerId, LayerId)]) {
    let copy_of: HashMap<LayerId, LayerId> = copies.iter().copied().collect();
    for track in &mut comp.timeline_tracks {
        track.layers = track.layers.iter().flat_map(|id| [Some(*id), copy_of.get(id).copied()]).flatten().collect();
    }
    super::groups::regroup(comp, copies);
}

pub(crate) fn save_tracks(project: &mut Project, cid: ItemId, ids: &[LayerId]) {
    let Some(comp) = project.comp(cid) else { return };
    let mut tracks = comp.timeline_tracks.clone();
    for (index, layer) in comp.layers.iter().enumerate().filter(|(_, layer)| ids.contains(&layer.id)) {
        if tracks.iter().any(|track| track.layers.contains(&layer.id)) {
            continue;
        }
        let audio =
            layer.source.item().and_then(|id| project.item(id)).is_some_and(|item| matches!(&item.kind, ItemKind::Footage(f) if f.kind == FootageKind::Audio));
        let kind = if audio { TimelineTrackKind::Audio } else { TimelineTrackKind::Video };
        let mut id = format!("{UNSAVED_TRACK}{}", layer.id.0);
        while tracks.iter().any(|track| track.id == id) {
            id.push('+');
        }
        let name: String = layer.name.chars().filter(|c| !c.is_control()).take(80).collect();
        let name = if name.trim().is_empty() { "Clip".into() } else { name };
        let below = |track: &TimelineTrack| {
            (track.kind == TimelineTrackKind::Audio && !audio)
                || (track.kind == kind && track.layers.iter().any(|id| comp.layers.iter().skip(index).any(|layer| layer.id == *id)))
        };
        let at = tracks.iter().position(below).unwrap_or(tracks.len());
        tracks.insert(at, TimelineTrack { id, name, kind, layers: vec![layer.id] });
    }
    if let Some(comp) = project.comp_mut(cid) {
        comp.timeline_tracks = tracks;
    }
}

pub(super) fn split_all(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let at = comp.frame_rate.snap_nearest(f_p(p, "time").map(Tick::from_seconds_f64).unwrap_or_else(|| s.time_of(cid)));
    let wanted = if p.get("layers").is_some() { Some(super::expand_groups(comp, &layers_p(s, p)?.1)) } else { None };
    let ids: Vec<LayerId> = comp
        .layers
        .iter()
        .filter(|layer| is_clip(layer) && !layer.switches.locked && layer.in_point < at && at < layer.out_point)
        .map(|layer| layer.id)
        .filter(|id| wanted.as_ref().is_none_or(|wanted| wanted.contains(id)))
        .collect();
    if ids.is_empty() {
        return Err(bad("clip.splitAll", "no unlocked clip under the playhead"));
    }
    let copies = s.edit("Split Clips", None, |project, state| {
        save_tracks(project, cid, &ids);
        let mut next = project.next_id;
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        let copies = split_at(comp, &mut next, &ids, at);
        project.next_id = next;
        state.selected_layers = copies.iter().map(|(_, copy)| *copy).collect();
        Ok(copies)
    })?;
    Ok(json!({"layers": copies.iter().map(|(_, copy)| copy.0).collect::<Vec<_>>()}))
}

pub(super) fn select_from(s: &mut Session, p: &Value) -> Result<Value> {
    const CMD: &str = "clip.selectFrom";
    let cid = comp_id(s, p)?;
    let before = match str_p(p, "direction").unwrap_or("after") {
        "after" => false,
        "before" => true,
        other => return Err(bad(CMD, format!("direction: after|before, got `{other}`"))),
    };
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let at = f_p(p, "time").map(Tick::from_seconds_f64).unwrap_or_else(|| s.time_of(cid));
    let track_of = tracks(comp);
    let track = match str_p(p, "track") {
        Some(id) => Some(track_index(comp, &track_of, id).ok_or_else(|| bad(CMD, "unknown track"))?),
        None => None,
    };
    let ids: Vec<u64> = comp
        .layers
        .iter()
        .filter(|layer| is_clip(layer) && !layer.switches.locked)
        .filter(|layer| if before { layer.in_point < at } else { layer.out_point > at })
        .filter(|layer| track.is_none_or(|track| track_of.get(&layer.id) == Some(&track)))
        .map(|layer| layer.id.0)
        .collect();
    if ids.is_empty() {
        return Err(bad(CMD, "no clip in this direction"));
    }
    s.execute("layer.select", json!({"layers": ids}))?;
    Ok(json!({"layers": ids}))
}
