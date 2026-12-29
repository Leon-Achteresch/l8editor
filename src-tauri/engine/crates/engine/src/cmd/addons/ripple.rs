use l8engine_project::{ItemId, Layer, LayerId, Project};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::catalog::{self, Span};
use super::{update, users};
use crate::{EngineError, Result, Session};

const SHORTEST_CUE: f64 = 0.02;

pub struct Captions {
    layer: LayerId,
    start: Tick,
    span: [Tick; 2],
    trimmed: bool,
    cues: Vec<Value>,
}

fn spans(project: &Project, layer: &Layer, span: Span) -> bool {
    let own = layer.source.item().and_then(|item| project.comp(item));
    let addon = own.and_then(|comp| comp.addon.as_ref()).and_then(|source| catalog::find(&source.id));
    addon.is_some_and(|addon| addon.span == span)
}

pub fn fills_the_video(project: &Project, layer: &Layer) -> bool {
    spans(project, layer, Span::Whole)
}

pub fn captions(project: &Project, host: ItemId) -> Vec<Captions> {
    let regular = |layer: &&Layer| !layer.switches.locked && (layer.stretch - 100.0).abs() < 1e-9 && layer.props.get("timeRemap").is_none();
    let half_frame = project.comp(host).map_or(0, |comp| comp.frame_duration().0 / 2);
    let read = |layer: &Layer| {
        let own = project.comp(layer.source.item()?).filter(|comp| !comp.addon_edited())?;
        let cues = own.addon.as_ref()?.values.get("cues")?.as_array()?.clone();
        let trimmed = (layer.out_point - layer.comp_time(own.duration)).abs().0 > half_frame;
        Some(Captions { layer: layer.id, start: layer.start_time, span: [layer.in_point, layer.out_point], trimmed, cues })
    };
    let layers = project.comp(host).into_iter().flat_map(|comp| comp.layers.iter());
    layers.filter(regular).filter(|layer| spans(project, layer, Span::Cues)).filter_map(read).collect()
}

fn times(cue: &Value) -> Option<[f64; 2]> {
    Some([cue.get("start")?.as_f64()?, cue.get("end")?.as_f64()?])
}

impl Captions {
    fn after(&self, cuts: &[(Tick, Tick)]) -> (Self, Tick) {
        let (mut start, mut span, mut shifted) = (self.start, self.span, self.start);
        let mut marks: Vec<Option<[Tick; 2]>> =
            self.cues.iter().map(|cue| times(cue).map(|times| times.map(|time| start + Tick::from_seconds_f64(time)))).collect();
        for (from, to) in cuts {
            let gap = *to - *from;
            let whole = span[0] >= *to;
            let moved = |at: Tick| if whole || at >= *to { at - gap } else { at.min(*from) };
            if whole {
                shifted = shifted - gap;
            }
            start = moved(start);
            span = span.map(moved);
            marks.iter_mut().flatten().for_each(|mark| *mark = mark.map(moved));
        }
        let keep = |(cue, mark): (&Value, &Option<[Tick; 2]>)| {
            let (Some(before), Some(mark)) = (times(cue), mark) else { return Some(cue.clone()) };
            let now = mark.map(|at| ((at - start).seconds() * 1000.0).round() / 1000.0);
            if before[1] - before[0] >= SHORTEST_CUE && now[1] - now[0] < SHORTEST_CUE {
                return None;
            }
            let mut cue = cue.clone();
            for ((key, now), before) in ["start", "end"].into_iter().zip(now).zip(before) {
                if (now - before).abs() > 0.001 {
                    cue[key] = json!(now);
                }
            }
            Some(cue)
        };
        let cues = self.cues.iter().zip(&marks).filter_map(keep).collect();
        (Self { layer: self.layer, start, span, trimmed: self.trimmed, cues }, shifted)
    }
}

fn change(s: &mut Session, host: ItemId, id: LayerId, f: impl FnOnce(&mut Layer)) -> Result<()> {
    s.edit("Add-on", None, |project, _| {
        f(project.comp_mut(host).ok_or(EngineError::NoComp)?.layer_mut(id).ok_or(EngineError::NoComp)?);
        Ok(())
    })
}

pub fn follow_cuts(s: &mut Session, host: ItemId, before: &[Captions], cuts: &[(Tick, Tick)]) -> Result<()> {
    for old in before {
        let (new, shifted) = old.after(cuts);
        let placed = s.project.comp(host).and_then(|comp| comp.layer(old.layer));
        let Some(item) = placed.filter(|layer| layer.start_time == shifted).and_then(|layer| layer.source.item()) else { continue };
        let alone = users(&s.project, item).iter().filter(|user| user.host == host).count() == 1;
        if !alone || new.cues.is_empty() || (new.cues == old.cues && new.start == shifted) {
            continue;
        }
        change(s, host, old.layer, |layer| {
            layer.start_time = new.start;
            layer.out_point += new.start - shifted;
        })?;
        update(s, &json!({"comp": host.0, "layer": old.layer.0, "values": {"cues": new.cues}, "extend": false}))?;
        change(s, host, old.layer, |layer| {
            layer.in_point = new.span[0];
            if new.trimmed {
                layer.out_point = new.span[1].min(layer.out_point);
            }
        })?;
    }
    Ok(())
}
