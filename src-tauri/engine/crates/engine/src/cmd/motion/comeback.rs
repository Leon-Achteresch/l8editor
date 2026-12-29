use l8engine_keyframe::{Interp, Keyframe};
use l8engine_project::{ItemId, Layer, LayerId, Node, Project, PropGroup, Property};
use l8engine_render::EvalCtx;
use l8engine_time::{FrameRate, Tick};

use super::catalog::{Mode, catalog};
use super::compose::{Clock, revive};
use super::{Span, unify};
use crate::Session;

const MOTIONS: [&str; 6] = ["position", "positionX", "positionY", "rotation", "scale", "opacity"];
const FAINT: f64 = 0.5;
const LOOK_BACK: usize = 64;

fn values(layer: &Layer, at: Tick) -> Vec<f64> {
    let Some(transform) = layer.transform() else { return vec![] };
    MOTIONS.iter().filter_map(|name| transform.get(name)).flat_map(|property| property.value_at(at).components()).collect()
}

fn visible(s: &Session, project: &Project, cid: ItemId, id: LayerId, at: Tick) -> bool {
    let Some((comp, layer)) = project.comp(cid).and_then(|comp| Some((comp, comp.layer(id)?))) else { return true };
    let local = layer.layer_time(at);
    let faint = |name: &str, axes: usize| {
        layer.transform().and_then(|t| t.get(name)).is_some_and(|p| p.value_at(local).components().iter().take(axes).any(|v| v.abs() < FAINT))
    };
    if faint("opacity", 1) || faint("scale", 2) {
        return false;
    }
    let ctx = EvalCtx { footage: Some(s.footage.as_ref()), expr: s.expr.as_deref(), ..EvalCtx::new(project, cid, comp, at) };
    l8engine_render::content_bounds(&ctx, layer).is_none_or(|bounds| {
        let [x0, y0, x1, y1] = unify(&ctx.world_matrix(layer), bounds);
        x1 > 0.0 && y1 > 0.0 && x0 < f64::from(comp.width) && y0 < f64::from(comp.height)
    })
}

pub fn last_seen(s: &Session, project: &Project, cid: ItemId, layer: &Layer, span: &Span, rate: FrameRate) -> Option<Tick> {
    if visible(s, project, cid, layer.id, span.to) {
        return None;
    }
    let clock = Clock::of(layer, rate);
    let transform = layer.transform()?;
    let mut times: Vec<Tick> = MOTIONS
        .iter()
        .filter_map(|name| transform.get(name))
        .flat_map(|p| p.keys.iter().filter(|k| !k.muted).map(|k| layer.comp_time(k.time)))
        .filter(|t| *t < span.from)
        .collect();
    times.sort_unstable();
    times.dedup();
    let seen: Vec<Tick> = times.into_iter().rev().take(LOOK_BACK).filter(|t| visible(s, project, cid, layer.id, *t)).collect();
    let still = |time: &&Tick| {
        let local = layer.layer_time(**time);
        values(layer, local).iter().zip(values(layer, local - clock.frame())).all(|(a, b)| (a - b).abs() < 1e-3)
    };
    seen.iter().find(still).or(seen.first()).copied()
}

pub fn come_back(layer: &mut Layer, seen: Option<Tick>, from: Tick, clock: &Clock) {
    if clock.stretch <= 0.0 {
        return;
    }
    let at = layer.layer_time(from);
    if let Some(then) = seen.map(|time| layer.layer_time(time))
        && let Some(transform) = layer.transform_mut()
    {
        for name in MOTIONS {
            if let Some(property) = transform.get_mut(name) {
                let rest = property.value_at(then);
                revive(property, &rest, at, clock);
            }
        }
    }
    reopen(&mut layer.props, at, false);
}

fn is_exit(name: &str) -> bool {
    name.split_once(" · ").is_some_and(|(preset, _)| catalog().iter().any(|p| p.mode == Mode::Out && p.name == preset))
}

fn reopen(group: &mut PropGroup, at: Tick, exiting: bool) {
    let exiting = exiting || is_exit(&group.name);
    for child in &mut group.children {
        match child {
            Node::Group(inner) => reopen(inner, at, exiting),
            Node::Prop(property) if exiting => restart(property, at),
            Node::Prop(_) => {}
        }
    }
}

fn restart(property: &mut Property, at: Tick) {
    let Some(open) = property.keys.first().map(|key| key.value.clone()) else { return };
    let Some(last) = property.keys.last_mut().filter(|key| key.time < at && key.value != open) else { return };
    last.out_interp = Interp::Hold;
    property.keys.push(Keyframe::new(at, open));
}
