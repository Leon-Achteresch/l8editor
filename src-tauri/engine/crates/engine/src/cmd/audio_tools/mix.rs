use l8engine_project::{Comp, ItemId, LayerId, Project};
use l8engine_render::audio::{audible, mix_comp};
use l8engine_render::{ExprHost, FootageSource};
use l8engine_time::Tick;
use serde_json::Value;
use std::sync::Arc;

use super::super::{bad, layers_or, layers_p};
use crate::{EngineError, Result, Session};

pub(super) const RATE: u32 = 48_000;
const MAX_SECONDS: f64 = 3600.0;

pub(super) struct Span {
    pub start: Tick,
    pub end: Tick,
    pub frames: usize,
}

pub(super) fn span(comp: &Comp, layers: Option<&[LayerId]>, rate: u32) -> Span {
    let picked = |id: &LayerId| layers.is_none_or(|layers| layers.contains(id));
    let start = comp.layers.iter().filter(|layer| picked(&layer.id)).map(|layer| layer.in_point).min().unwrap_or(Tick::ZERO).max(Tick::ZERO);
    let end = comp.layers.iter().filter(|layer| picked(&layer.id)).map(|layer| layer.out_point).max().unwrap_or(comp.duration).min(comp.duration);
    let seconds = (end - start).seconds().max(0.0);
    Span { start, end, frames: (seconds * f64::from(rate)).round() as usize }
}

#[derive(Clone)]
pub(super) struct Sounds {
    project: Arc<Project>,
    footage: Arc<dyn FootageSource>,
    expr: Option<Arc<dyn ExprHost>>,
}

impl Sounds {
    pub(super) fn of(s: &Session) -> Sounds {
        Sounds { project: s.project.clone(), footage: s.footage.clone(), expr: s.expr.clone() }
    }
}

pub(super) fn render(s: &Session, cid: ItemId, layers: Option<&[LayerId]>, rate: u32, cmd: &str, sink: &mut dyn FnMut(&[f32])) -> Result<Span> {
    render_from(&Sounds::of(s), cid, layers, rate, cmd, sink)
}

pub(super) fn render_from(s: &Sounds, cid: ItemId, layers: Option<&[LayerId]>, rate: u32, cmd: &str, sink: &mut dyn FnMut(&[f32])) -> Result<Span> {
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let heard = |id: &LayerId| layers.is_none_or(|layers| layers.contains(id));
    if !comp.layers.iter().any(|layer| heard(&layer.id) && audible(&s.project, layer)) {
        return Err(bad(cmd, "there is no audible clip"));
    }
    let span = span(comp, layers, rate);
    if span.frames as f64 / f64::from(rate) > MAX_SECONDS {
        return Err(bad(cmd, "the audio is longer than 60 minutes"));
    }
    let isolated = layers.map(|layers| {
        let mut project = (*s.project).clone();
        if let Some(comp) = project.comp_mut(cid) {
            for layer in &mut comp.layers {
                layer.switches.solo = layers.contains(&layer.id);
            }
        }
        project
    });
    let project = isolated.as_ref().unwrap_or(&s.project);
    let chunk = rate as usize;
    let first = span.start.to_units_floor(i64::from(rate));
    for done in (0..span.frames).step_by(chunk) {
        let frames = chunk.min(span.frames - done);
        let at = Tick::from_units(first + done as i64, i64::from(rate));
        sink(&mix_comp(project, s.footage.as_ref(), s.expr.as_deref(), cid, at, frames, rate));
    }
    Ok(span)
}

pub(super) fn one_layer(s: &Session, p: &Value, cmd: &str) -> Result<(ItemId, LayerId)> {
    let (cid, ids) = layers_p(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let id = ids.into_iter().find(|id| comp.layer(*id).is_some_and(|layer| audible(&s.project, layer))).ok_or_else(|| bad(cmd, "select a clip with sound"))?;
    Ok((cid, id))
}

pub(super) fn chosen(s: &Session, p: &Value) -> Result<(ItemId, Option<Vec<LayerId>>)> {
    let (cid, ids) = layers_or(s, p, &[])?;
    Ok((cid, (p.get("layers").is_some() || p.get("layer").is_some()).then_some(ids)))
}
