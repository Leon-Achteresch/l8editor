use l8engine_engine::keyframe::Value;
use l8engine_engine::project::{Comp, GroupKind, ItemId, ItemKind, Layer, LayerId, LayerSource, Node, Project, PropGroup};
use l8engine_engine::render::{RenderOpts, disk_cache};
use l8engine_engine::time::Tick;
use std::collections::BTreeSet;
use std::fmt::{Debug, Write};
use std::hash::{DefaultHasher, Hash, Hasher};

#[derive(Default)]
struct KeyHasher(DefaultHasher);

impl Write for KeyHasher {
    fn write_str(&mut self, text: &str) -> std::fmt::Result {
        self.0.write(text.as_bytes());
        Ok(())
    }
}

impl KeyHasher {
    fn debug(&mut self, value: &impl Debug) {
        let _ = write!(self, "{value:?}");
        self.0.write_u8(0xff);
    }

    fn finish(&self) -> u64 {
        self.0.finish()
    }
}

struct LayerKey {
    from: Tick,
    to: Tick,
    hash: u64,
    still: bool,
}

pub struct FrameKeys {
    base: u64,
    layers: Option<Vec<LayerKey>>,
}

impl FrameKeys {
    pub fn new(project: &Project, id: ItemId, opts: &RenderOpts) -> Option<Self> {
        let project = &without_editor_state(project, id)?;
        let comp = project.comp(id)?;
        let mut base = KeyHasher::default();
        base.debug(opts);
        if !separable(comp) {
            disk_cache::comp_content_key(project, id).hash(&mut base.0);
            return Some(Self { base: base.finish(), layers: None });
        }
        let mut shell = comp.clone();
        shell.layers = Vec::<Layer>::new().into();
        base.debug(&project.settings);
        base.debug(&shell);
        base.debug(&comp.any_solo());
        let layers = comp.layers.iter().filter(|layer| draws(layer)).map(|layer| layer_key(project, comp, layer)).collect();
        Some(Self { base: base.finish(), layers: Some(layers) })
    }

    pub fn at(&self, time: Tick) -> u64 {
        let mut key = DefaultHasher::new();
        self.base.hash(&mut key);
        let Some(layers) = &self.layers else {
            time.0.hash(&mut key);
            return key.finish();
        };
        let mut still = true;
        for layer in layers.iter().filter(|layer| time >= layer.from && time < layer.to) {
            layer.hash.hash(&mut key);
            still &= layer.still;
        }
        if !still {
            time.0.hash(&mut key);
        }
        key.finish()
    }
}

fn without_editor_state(project: &Project, id: ItemId) -> Option<Project> {
    let mut project = project.clone();
    let comp = project.comp_mut(id)?;
    comp.work_area = (Tick(0), Tick(0));
    comp.poster_time = Tick(0);
    comp.guides.clear();
    comp.timeline_tracks.clear();
    comp.hide_shy = false;
    comp.resolution = Default::default();
    comp.essential = None;
    if separable(comp) {
        comp.markers.clear();
        comp.duration = Tick(0);
    }
    Some(project)
}

fn draws(layer: &Layer) -> bool {
    layer.has_video() || layer.is_camera() || layer.is_light() || layer.environment
}

fn separable(comp: &Comp) -> bool {
    comp.layers.iter().all(|layer| !has_expression(&layer.props) && !(layer.switches.adjustment && reads_other_times(layer)))
}

pub fn has_expression(group: &PropGroup) -> bool {
    group.children.iter().any(|node| match node {
        Node::Prop(property) => property.expr.is_some(),
        Node::Group(child) => has_expression(child),
    })
}

fn reads_other_times(layer: &Layer) -> bool {
    layer.effects().is_some_and(|effects| {
        effects.groups().any(|group| matches!(&group.kind, GroupKind::Effect { effect } if l8engine_engine::effects::is_time_dependent(effect)))
    })
}

fn layer_key(project: &Project, comp: &Comp, layer: &Layer) -> LayerKey {
    let mut key = KeyHasher::default();
    hash_layer(&mut key, project, layer, layer.effects().is_none_or(|effects| effects.children.is_empty()));
    let mut still = is_still(project, layer);
    for dependency in dependencies(comp, layer) {
        hash_layer(&mut key, project, dependency, false);
        still &= is_still(project, dependency);
    }
    LayerKey { from: layer.in_point, to: layer.out_point, hash: key.finish(), still }
}

fn hash_layer(key: &mut KeyHasher, project: &Project, layer: &Layer, ignore_trim: bool) {
    let mut layer = layer.clone();
    layer.name.clear();
    layer.comment.clear();
    layer.label = Default::default();
    layer.markers.clear();
    layer.markers_locked = false;
    layer.audio_fades = Default::default();
    layer.switches = layer.switches.pixels();
    if ignore_trim {
        layer.in_point = Tick(0);
        layer.out_point = Tick(0);
    }
    key.debug(&layer);
    if let Some(item) = layer.source.item() {
        hash_item(key, project, item);
    }
}

fn hash_item(key: &mut KeyHasher, project: &Project, id: ItemId) {
    let Some(item) = project.item(id) else { return };
    match &item.kind {
        ItemKind::Comp(_) => disk_cache::comp_content_key(project, id).hash(&mut key.0),
        kind => key.debug(kind),
    }
    key.debug(&item.proxy);
    let mut paths = vec![];
    if let ItemKind::Footage(footage) = &item.kind {
        paths.push(&footage.path);
        paths.extend(&footage.sequence);
    }
    if let Some(proxy) = &item.proxy {
        paths.push(&proxy.footage.path);
        paths.extend(&proxy.footage.sequence);
    }
    for path in paths {
        if let Ok(file) = std::fs::metadata(path) {
            key.debug(&(file.len(), file.modified().ok()));
        }
    }
}

fn dependencies<'a>(comp: &'a Comp, layer: &Layer) -> Vec<&'a Layer> {
    let mut seen = BTreeSet::from([layer.id]);
    let mut open = references(layer);
    let mut found = vec![];
    while let Some(id) = open.pop() {
        if !seen.insert(id) {
            continue;
        }
        if let Some(target) = comp.layer(id) {
            open.extend(references(target));
            found.push(target);
        }
    }
    found.sort_by_key(|layer| layer.id);
    found
}

pub fn references(layer: &Layer) -> Vec<LayerId> {
    let mut ids: Vec<_> = layer.parent.into_iter().chain(layer.track_matte.map(|matte| matte.layer)).collect();
    layer.props.walk("", &mut |_, property| {
        for value in std::iter::once(&property.value).chain(property.keys.iter().map(|key| &key.value)) {
            if let Value::Layer(Some(id)) = value {
                ids.push(LayerId(*id));
            }
        }
    });
    ids
}

fn is_still(project: &Project, layer: &Layer) -> bool {
    matches!(layer.source, LayerSource::Solid { .. } | LayerSource::Text | LayerSource::Null)
        && !layer.is_3d()
        && !layer.switches.motion_blur
        && layer.source.item().is_none_or(|item| project.item(item).is_some_and(|item| item.proxy.is_none()))
        && layer.effects().is_none_or(|effects| effects.children.is_empty())
        && layer.props.group("text/animators").is_none_or(|animators| animators.children.is_empty())
        && is_constant(&layer.props)
}

fn is_constant(group: &PropGroup) -> bool {
    group.children.iter().all(|node| match node {
        Node::Prop(property) => property.keys.is_empty() && property.expr.is_none(),
        Node::Group(child) => is_constant(child),
    })
}
