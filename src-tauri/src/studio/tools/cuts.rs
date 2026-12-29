use l8engine_engine::project::{Comp, ItemKind, Layer, LayerSource, Project};
use l8engine_engine::time::Tick;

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
