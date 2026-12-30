use l8engine_engine::Session;
use l8engine_engine::geom::Vec3;
use l8engine_engine::project::{Comp, ItemId, ItemKind, Layer, LayerSource, Project};
use l8engine_engine::render::{EvalCtx, ExprHost, FootageSource, content_bounds};
use l8engine_engine::time::Tick;
use std::sync::Arc;

const SLACK: f64 = 1.0;
const SOLID_ENOUGH: f64 = 0.5;
const MAX_DEPTH: usize = 3;

pub fn is_clip(project: &Project, layer: &Layer) -> bool {
    let LayerSource::Footage { item } = layer.source else { return false };
    project.item(item).is_some_and(|item| matches!(&item.kind, ItemKind::Footage(footage) if footage.has_video))
}

pub fn cut_times(project: &Project, comp: &Comp) -> Vec<f64> {
    let is_scene = |layer: &&Layer| layer.switches.video && (is_clip(project, layer) || matches!(layer.source, LayerSource::Comp { .. }));
    let edges = comp.layers.iter().filter(is_scene).flat_map(|layer| [layer.in_point, layer.out_point]);
    let mut times: Vec<Tick> = edges.filter(|time| *time > Tick::ZERO && *time < comp.duration).collect();
    times.sort_unstable();
    times.dedup();
    times.into_iter().map(Tick::seconds).collect()
}

pub fn bounds_in_comp(context: &EvalCtx, layer: &Layer) -> Option<[f64; 4]> {
    let [left, top, right, bottom] = content_bounds(context, layer)?;
    let matrix = context.world_matrix(layer);
    let corners = [[left, top], [right, top], [right, bottom], [left, bottom]].map(|[x, y]| matrix.apply(Vec3::from([x, y, 0.0])));
    Some(corners.iter().fold([f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], |all, point| [all[0].min(point.x), all[1].min(point.y), all[2].max(point.x), all[3].max(point.y)]))
}

#[derive(Clone)]
pub struct Scenery {
    pub project: Arc<Project>,
    footage: Arc<dyn FootageSource>,
    expr: Option<Arc<dyn ExprHost>>,
}

impl Scenery {
    pub fn of(session: &Session) -> Self {
        Self { project: session.project.clone(), footage: session.footage.clone(), expr: session.expr.clone() }
    }

    pub fn footage(&self) -> &dyn FootageSource {
        self.footage.as_ref()
    }

    pub fn expr(&self) -> Option<&dyn ExprHost> {
        self.expr.as_deref()
    }

    pub fn at<'a>(&'a self, id: ItemId, comp: &'a Comp, time: Tick) -> EvalCtx<'a> {
        EvalCtx { footage: Some(self.footage.as_ref()), expr: self.expr.as_deref(), ..EvalCtx::new(&self.project, id, comp, time) }
    }
}

pub fn is_backdrop(session: &Session, (id, comp): (ItemId, &Comp), layer: &Layer) -> bool {
    fills(&Scenery::of(session), (id, comp), layer, 0)
}

pub fn fills(scenery: &Scenery, (id, comp): (ItemId, &Comp), layer: &Layer, depth: usize) -> bool {
    let switches = &layer.switches;
    if !switches.video || switches.adjustment || switches.guide || matches!(layer.source, LayerSource::Text | LayerSource::Null) {
        return false;
    }
    let middle = Tick::from_seconds_f64((layer.in_point.seconds() + layer.out_point.seconds()) / 2.0);
    let context = scenery.at(id, comp, middle);
    let covers = |[left, top, right, bottom]: [f64; 4]| left <= SLACK && top <= SLACK && right >= f64::from(comp.width) - SLACK && bottom >= f64::from(comp.height) - SLACK;
    if !bounds_in_comp(&context, layer).is_some_and(covers) || context.opacity(layer) < SOLID_ENOUGH {
        return false;
    }
    let LayerSource::Comp { item } = layer.source else { return true };
    depth < MAX_DEPTH && scenery.project.comp(item).is_some_and(|inner| inner.layers.iter().any(|layer| fills(scenery, (item, inner), layer, depth + 1)))
}
