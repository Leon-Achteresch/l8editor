use std::collections::{HashMap, HashSet};

use l8engine_project::{Comp, ItemId, LayerId};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::super::{b_p, bad, comp_id, f_p, layers_p, str_p, unlocked};
use super::length::following_content;
use super::links::hand_over;
use super::split::split_at;
use super::sync::{Closed, close, is_clip, music, own_tracks, track_index, tracks};
use crate::{EngineError, Result, Session};

fn merged(mut ranges: Vec<(Tick, Tick)>) -> Vec<(Tick, Tick)> {
    ranges.sort_unstable();
    let mut out: Vec<(Tick, Tick)> = vec![];
    for (start, end) in ranges {
        match out.last_mut() {
            Some(last) if start <= last.1 => last.1 = last.1.max(end),
            _ => out.push((start, end)),
        }
    }
    out
}

fn report(closed: &[Closed]) -> Value {
    json!({
        "moved": closed.iter().map(|entry| entry.moved).sum::<usize>(),
        "seconds": closed.iter().map(|entry| entry.by.seconds()).sum::<f64>(),
        "tracks": if closed.iter().all(|entry| entry.all_tracks) { "all" } else { "own" },
    })
}

pub(super) fn delete(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, ids) = layers_p(s, p)?;
    let ids = unlocked(s, cid, ids, "clip.rippleDelete")?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let ranges = merged(comp.layers.iter().filter(|layer| ids.contains(&layer.id) && is_clip(layer)).map(|layer| (layer.in_point, layer.out_point)).collect());
    let track_of = tracks(comp);
    let own = own_tracks(comp, &track_of, &ids);
    let targets: Vec<u64> = ids.iter().map(|id| id.0).collect();
    let music = music(s, cid);
    following_content(s, cid, "Ripple Delete", |s| {
        s.execute("edit.clear", json!({"comp": cid.0, "layers": targets}))?;
        let closed = s.edit("Ripple Delete", None, |project, _| {
            let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
            Ok(ranges.iter().rev().map(|range| close(comp, &track_of, *range, &own, &music)).collect::<Vec<_>>())
        })?;
        let mut result = report(&closed);
        result["deleted"] = json!(targets.len());
        Ok(result)
    })
}

fn unlocked_mates(comp: &Comp, id: LayerId) -> Vec<LayerId> {
    super::expand_groups(comp, &[id]).into_iter().filter(|mate| comp.layer(*mate).is_some_and(|layer| !layer.switches.locked)).collect()
}

pub(crate) fn swallowed(comp: &Comp, id: LayerId, ranges: &[(Tick, Tick)]) -> Vec<LayerId> {
    let inside = |mate: &LayerId| comp.layer(*mate).is_some_and(|layer| ranges.iter().any(|(from, to)| layer.in_point >= *from && layer.out_point <= *to));
    unlocked_mates(comp, id).into_iter().filter(|mate| *mate != id && inside(mate)).collect()
}

pub(crate) fn cut_ranges(comp: &mut Comp, next: &mut u64, id: LayerId, ranges: &[(Tick, Tick)], music: &HashSet<LayerId>) {
    let mut heirs: HashMap<LayerId, LayerId> = HashMap::new();
    for (from, to) in ranges.iter().rev() {
        let mates = unlocked_mates(comp, id);
        let rest: HashMap<LayerId, LayerId> = split_at(comp, next, &mates, *to).into_iter().collect();
        let middle: Vec<LayerId> = split_at(comp, next, &mates, *from).into_iter().map(|(_, copy)| copy).collect();
        let track_of = tracks(comp);
        let own = own_tracks(comp, &track_of, &mates);
        let within =
            |layer: &l8engine_project::Layer| middle.contains(&layer.id) || (mates.contains(&layer.id) && layer.in_point >= *from && layer.out_point <= *to);
        let gone: Vec<LayerId> = comp.layers.iter().filter(|layer| within(layer)).map(|layer| layer.id).collect();
        comp.layers.retain(|layer| !gone.contains(&layer.id));
        for track in &mut comp.timeline_tracks {
            track.layers.retain(|layer| !gone.contains(layer));
        }
        heirs.extend(gone.iter().filter_map(|layer| Some((*layer, *rest.get(layer)?))));
        close(comp, &track_of, (*from, *to), &own, music);
    }
    hand_over(comp, &heirs);
}

fn gaps(comp: &Comp, busy: Vec<(Tick, Tick)>) -> Vec<(Tick, Tick)> {
    let mut out = vec![];
    let mut end = Tick::ZERO;
    for (start, stop) in merged(busy) {
        if start > end {
            out.push((end, start));
        }
        end = end.max(stop);
    }
    out.retain(|(start, _)| *start < comp.duration);
    out
}

fn open_time(comp: &Comp) -> Vec<(Tick, Tick)> {
    gaps(comp, comp.layers.iter().filter(|layer| is_clip(layer)).map(|layer| (layer.in_point.max(Tick::ZERO), layer.out_point)).collect())
}

pub(super) fn close_gaps(s: &mut Session, p: &Value) -> Result<Value> {
    const CMD: &str = "clip.closeGaps";
    let cid = comp_id(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let track_of = tracks(comp);
    let wanted: Vec<LayerId> = if let Some(id) = str_p(p, "track") {
        let track = track_index(comp, &track_of, id).ok_or_else(|| bad(CMD, "unknown track"))?;
        comp.layers.iter().map(|layer| layer.id).filter(|id| track_of.get(id) == Some(&track)).collect()
    } else if p.get("layers").is_some() {
        layers_p(s, p)?.1
    } else if open_time(comp).is_empty() {
        s.state.selected_layers.clone()
    } else {
        vec![]
    };
    let chosen: Vec<usize> = wanted.iter().filter_map(|id| track_of.get(id).copied()).collect();
    let plans: Vec<Vec<LayerId>> = if chosen.is_empty() {
        vec![comp.layers.iter().filter(|layer| is_clip(layer)).map(|layer| layer.id).collect()]
    } else {
        let mut unique = chosen;
        unique.sort_unstable();
        unique.dedup();
        unique.into_iter().map(|track| comp.layers.iter().filter(|layer| track_of.get(&layer.id) == Some(&track)).map(|layer| layer.id).collect()).collect()
    };
    let spans = |comp: &Comp, ids: &[LayerId]| {
        comp.layers.iter().filter(|layer| ids.contains(&layer.id)).map(|layer| (layer.in_point.max(Tick::ZERO), layer.out_point)).collect::<Vec<_>>()
    };
    if plans.iter().all(|ids| gaps(comp, spans(comp, ids)).is_empty()) {
        return Err(bad(CMD, "there are no gaps"));
    }
    let music = music(s, cid);
    let closed = following_content(s, cid, "Close Gaps", |s| {
        s.edit("Close Gaps", None, |project, _| {
            let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
            let mut closed = vec![];
            for ids in &plans {
                let own = own_tracks(comp, &track_of, ids);
                for gap in gaps(comp, spans(comp, ids)).into_iter().rev() {
                    closed.push(close(comp, &track_of, gap, &own, &music));
                }
            }
            if closed.iter().all(|entry| entry.moved == 0) {
                return Err(bad(CMD, "a locked clip or another track keeps the gap open"));
            }
            Ok(closed)
        })
    })?;
    let mut result = report(&closed);
    result["gaps"] = json!(closed.iter().filter(|entry| entry.moved > 0).count());
    Ok(result)
}

fn under_playhead(s: &Session, p: &Value, cmd: &str) -> Result<(ItemId, Tick, Vec<LayerId>)> {
    let (cid, wanted) = layers_p(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let at = comp.frame_rate.snap_nearest(f_p(p, "time").map(Tick::from_seconds_f64).unwrap_or_else(|| s.time_of(cid)));
    let hit = |id: &LayerId| comp.layer(*id).is_some_and(|layer| is_clip(layer) && !layer.switches.locked && layer.in_point < at && at < layer.out_point);
    let mut ids: Vec<LayerId> = super::expand_groups(comp, &wanted).into_iter().filter(|id| hit(id)).collect();
    if ids.is_empty() && p.get("layers").is_none() {
        let track_of = tracks(comp);
        let beside: Vec<usize> = wanted.iter().filter_map(|id| track_of.get(id).copied()).collect();
        let reachable = |id: &LayerId| beside.is_empty() || track_of.get(id).is_some_and(|track| beside.contains(track));
        let limit = if beside.is_empty() { 1 } else { usize::MAX };
        let hits: Vec<LayerId> = comp.layers.iter().map(|layer| layer.id).filter(|id| hit(id) && reachable(id)).take(limit).collect();
        ids = super::expand_groups(comp, &hits).into_iter().filter(|id| hit(id)).collect();
    }
    if ids.is_empty() {
        return Err(bad(cmd, "no unlocked clip under the playhead"));
    }
    Ok((cid, at, ids))
}

pub(super) fn trim_start(s: &mut Session, p: &Value) -> Result<Value> {
    trim(s, p, true)
}

pub(super) fn trim_end(s: &mut Session, p: &Value) -> Result<Value> {
    trim(s, p, false)
}

fn trim(s: &mut Session, p: &Value, start: bool) -> Result<Value> {
    let (cid, at, ids) = under_playhead(s, p, if start { "clip.trimStart" } else { "clip.trimEnd" })?;
    let ripple = b_p(p, "ripple").unwrap_or(true);
    let label = if start { "Trim Start to Playhead" } else { "Trim End to Playhead" };
    let music = music(s, cid);
    let cut = |s: &mut Session| {
        s.edit(label, None, |project, _| {
            let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
            let track_of = tracks(comp);
            let own = own_tracks(comp, &track_of, &ids);
            let edges = comp.layers.iter().filter(|layer| ids.contains(&layer.id)).map(|layer| if start { layer.in_point } else { layer.out_point });
            let range = if start { (edges.max().unwrap_or(at), at) } else { (at, edges.min().unwrap_or(at)) };
            for layer in comp.layers.iter_mut_where(|layer| ids.contains(&layer.id)) {
                if start {
                    layer.in_point = at;
                } else {
                    layer.out_point = at;
                }
            }
            let closed = if ripple { close(comp, &track_of, range, &own, &music) } else { Closed::default() };
            Ok((closed, range.0))
        })
    };
    let (closed, from) = if ripple { following_content(s, cid, label, cut) } else { cut(s) }?;
    if start && closed.by > Tick::ZERO && s.active_comp_id() == Some(cid) {
        s.set_time(from.max(Tick::ZERO));
    }
    let mut result = report(&[closed]);
    result["layers"] = json!(ids.iter().map(|id| id.0).collect::<Vec<_>>());
    Ok(result)
}
