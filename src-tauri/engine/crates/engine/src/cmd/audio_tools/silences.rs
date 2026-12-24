use l8engine_project::{ItemId, LayerId};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::super::{bad, clips, f_p, unlocked};
use super::activity::{levels, tick};
use super::mix::one_layer;
use crate::{EngineError, Result, Session};

const SHORTEST_SOUND: f64 = 0.06;
const MAX_CUTS: usize = 2000;

fn pauses(s: &Session, p: &Value, cmd: &str) -> Result<(ItemId, LayerId, Vec<(Tick, Tick)>)> {
    let (cid, id) = one_layer(s, p, cmd)?;
    let shortest = f_p(p, "min").unwrap_or(0.5);
    let padding = f_p(p, "padding").unwrap_or(0.1);
    if !(0.1..=30.0).contains(&shortest) || !(0.0..=2.0).contains(&padding) {
        return Err(bad(cmd, "min must be 0.1 to 30 s and padding 0 to 2 s"));
    }
    let heard = levels(s, cid, &[id], cmd)?;
    let threshold = f_p(p, "threshold").filter(|db| (-96.0..=0.0).contains(db)).unwrap_or_else(|| heard.threshold());
    let sounds = heard.active(threshold, 0.0, SHORTEST_SOUND);
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let rate = comp.frame_rate;
    let mut out = vec![];
    let mut quiet_from = heard.start;
    let (first, last) = (heard.start, heard.end);
    for (start, end) in sounds.into_iter().chain([(last, last)]) {
        if start - quiet_from >= shortest {
            let from = if quiet_from <= first { quiet_from } else { quiet_from + padding };
            let to = if start >= last { start } else { start - padding };
            let (from, to) = (rate.snap_nearest(tick(from)), rate.snap_nearest(tick(to)));
            if to - from >= rate.frame_duration() {
                out.push((from, to));
            }
        }
        quiet_from = end;
    }
    if out.len() == 1 && out[0].0 <= rate.snap_nearest(tick(first)) && out[0].1 >= rate.snap_nearest(tick(last)) {
        return Err(bad(cmd, "the clip is silent"));
    }
    Ok((cid, id, out))
}

fn total(pauses: &[(Tick, Tick)]) -> f64 {
    pauses.iter().map(|(start, end)| (*end - *start).seconds()).sum()
}

pub(super) fn find(s: &mut Session, p: &Value) -> Result<Value> {
    let (_, id, pauses) = pauses(s, p, "audio.silences")?;
    Ok(json!({
        "layer": id.0,
        "pauses": pauses.iter().map(|(start, end)| json!({"start": start.seconds(), "end": end.seconds()})).collect::<Vec<_>>(),
        "seconds": total(&pauses),
    }))
}

pub(super) fn remove(s: &mut Session, p: &Value) -> Result<Value> {
    const CMD: &str = "clip.removeSilences";
    let (cid, id, pauses) = pauses(s, p, CMD)?;
    unlocked(s, cid, vec![id], CMD)?;
    if pauses.is_empty() {
        return Err(bad(CMD, "no pause found"));
    }
    if pauses.len() > MAX_CUTS {
        return Err(bad(CMD, "too many pauses; raise the shortest pause"));
    }
    let swallowed: Vec<u64> = s.project.comp(cid).map(|comp| clips::swallowed(comp, id, &pauses)).unwrap_or_default().iter().map(|id| id.0).collect();
    clips::following_content(s, cid, "Remove Pauses", |s, ripple| {
        if !swallowed.is_empty() {
            s.execute("edit.clear", json!({"comp": cid.0, "layers": swallowed}))?;
        }
        s.edit("Remove Pauses", None, |project, state| {
            let mates = project.comp(cid).map(|comp| clips::expand_groups(comp, &[id])).unwrap_or_default();
            clips::save_tracks(project, cid, &mates);
            let mut next = project.next_id;
            let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
            clips::cut_ranges(comp, &mut next, id, &pauses, ripple);
            project.next_id = next;
            let comp = project.comp(cid).ok_or(EngineError::NoComp)?;
            state.selected_layers.retain(|id| comp.layer(*id).is_some());
            Ok(())
        })
    })?;
    Ok(json!({"removed": pauses.len(), "seconds": total(&pauses)}))
}
