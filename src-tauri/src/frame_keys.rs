use l8engine_engine::effects::{READS_COMP_SCENE, is_time_dependent, paint::is_paint};
use l8engine_engine::keyframe::Value;
use l8engine_engine::project::{
    ClipEdge, Comp, FootageKind, GroupKind, ItemId, ItemKind, Layer, LayerId, LayerSource, Marker, Node, Project, ProjectSettings, PropGroup, Property, TimeDisplayStyle, essential,
};
use l8engine_engine::render::{RenderOpts, disk_cache};
use l8engine_engine::time::Tick;
use std::collections::{BTreeSet, HashMap};
use std::fmt::{Debug, Write};
use std::hash::{DefaultHasher, Hash, Hasher};

const TIME_DRIVEN_GROUPS: [&str; 4] = ["wiggle", "wiggler", "wigglySelector", "expressionSelector"];
const BUILT_IN_EFFECT: &str = "ec.";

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

#[derive(Clone, Copy, Default)]
struct Shutter {
    before: i64,
    after: i64,
}

impl Shutter {
    fn of(comp: &Comp) -> Self {
        if !comp.enable_motion_blur {
            return Self::default();
        }
        let (open, close) = (comp.shutter_phase / 360.0, (comp.shutter_phase + comp.shutter_angle) / 360.0);
        let ticks = |frames: f64| Tick::from_seconds_f64(frames.max(0.0) * comp.frame_duration().seconds()).0 + 1;
        Self { before: ticks(-open.min(close)), after: ticks(open.max(close)) }
    }
}

struct Span {
    from: Tick,
    to: Tick,
    shutter: Shutter,
}

impl Span {
    fn of(layer: &Layer, shutter: Shutter) -> Self {
        Self { from: layer.in_point, to: layer.out_point, shutter: if is_scene(layer) { shutter } else { Shutter::default() } }
    }

    fn seen_from(&self, time: Tick) -> (i64, i64) {
        let edge = |edge: Tick| (edge.0 - time.0).clamp(-self.shutter.before, self.shutter.after + 1);
        let (from, to) = (edge(self.from), edge(self.to));
        if from < to { (from, to) } else { (0, 0) }
    }
}

struct Ramp {
    from: Tick,
    to: Tick,
    hash: u64,
    holds: bool,
}

impl Ramp {
    fn all(comp: &Comp, layer: &Layer) -> Vec<Self> {
        let reversed = layer.stretch < 0.0;
        let [fade_in, fade_out] = layer.transitions.effective(layer.out_point - layer.in_point);
        let matte = layer.track_matte.and_then(|matte| comp.layer(matte.layer)).map(|matte| (matte.in_point, matte.out_point));
        [(ClipEdge::Start, layer.in_point, layer.in_point + fade_in), (ClipEdge::End, layer.out_point - fade_out, layer.out_point)]
            .into_iter()
            .filter_map(|(edge, from, to)| {
                let transition = layer.transitions.at(edge)?;
                let window = comp.transition_window(layer, edge);
                let (from, to) = window.map_or((from, to), |window| (window.start, window.end));
                let partner = comp.transition_partner(layer, edge).map(|partner| partner.id);
                let mut key = KeyHasher::default();
                key.debug(&(transition, from, to, layer.in_point, layer.out_point, reversed, partner, matte));
                Some(Self { from, to, hash: key.finish(), holds: window.is_some() || reversed })
            })
            .collect()
    }

    fn runs_at(&self, time: Tick) -> bool {
        self.from <= time && time < self.to
    }
}

struct LayerKey {
    span: Span,
    sources: Vec<Span>,
    ramps: Vec<Ramp>,
    hash: u64,
    still: bool,
}

pub struct FrameKeys {
    base: u64,
    whole: u64,
    layers: Option<Vec<LayerKey>>,
}

impl FrameKeys {
    pub fn new(project: &Project, id: ItemId, opts: &RenderOpts, epoch: u64) -> Option<Self> {
        let comp = project.comp(id)?;
        let mut base = KeyHasher::default();
        base.debug(opts);
        base.debug(&epoch);
        if any_expression(comp) {
            disk_cache::comp_content_key(&without_editor_state(project), id).hash(&mut base.0);
            return Some(Self { base: base.finish(), whole: 0, layers: None });
        }
        base.debug(&visible_settings(&project.settings));
        base.debug(&Comp { duration: Tick(0), display_start: Tick(0), markers: vec![], essential: None, ..shell(comp) });
        let (solo, shutter) = (comp.any_solo(), Shutter::of(comp));
        let mut contents = Contents { project, items: HashMap::new() };
        let layers = comp
            .layers
            .iter()
            .filter_map(|layer| {
                let shown = layer.has_video() && (!solo || layer.switches.solo) && (opts.guides || !layer.switches.guide);
                (shown || casts(layer)).then(|| contents.layer_key(comp, layer, shown, shutter))
            })
            .collect::<Vec<_>>();
        Some(Self { base: base.finish(), whole: whole(&layers), layers: Some(layers) })
    }

    pub fn at(&self, time: Tick) -> u64 {
        let mut key = DefaultHasher::new();
        self.base.hash(&mut key);
        let Some(layers) = &self.layers else {
            time.0.hash(&mut key);
            return key.finish();
        };
        let (mut still, mut holds) = (true, false);
        for layer in layers {
            let (from, to) = layer.span.seen_from(time);
            if from >= to {
                continue;
            }
            (layer.hash, from, to).hash(&mut key);
            for source in &layer.sources {
                source.seen_from(time).hash(&mut key);
            }
            still &= layer.still;
            for ramp in layer.ramps.iter().filter(|ramp| ramp.runs_at(time)) {
                ramp.hash.hash(&mut key);
                still = false;
                holds |= ramp.holds;
            }
        }
        if holds {
            self.whole.hash(&mut key);
        }
        if !still {
            time.0.hash(&mut key);
        }
        key.finish()
    }
}

fn whole(layers: &[LayerKey]) -> u64 {
    let mut key = DefaultHasher::new();
    for layer in layers {
        (layer.hash, layer.span.from.0, layer.span.to.0).hash(&mut key);
        layer.sources.iter().for_each(|source| (source.from.0, source.to.0).hash(&mut key));
        layer.ramps.iter().for_each(|ramp| ramp.hash.hash(&mut key));
    }
    key.finish()
}

fn shell(comp: &Comp) -> Comp {
    let mut shell = Comp { layers: Vec::<Layer>::new().into(), ..comp.clone() };
    clear_editor_state(&mut shell);
    shell
}

fn clear_editor_state(comp: &mut Comp) {
    comp.work_area = (Tick(0), Tick(0));
    comp.poster_time = Tick(0);
    comp.guides.clear();
    if !comp.has_joins() {
        comp.timeline_tracks.clear();
    }
    comp.hide_shy = false;
    comp.resolution = Default::default();
}

fn without_editor_state(project: &Project) -> Project {
    let mut project = project.clone();
    for id in project.items.keys().copied().collect::<Vec<_>>() {
        if let Some(comp) = project.comp_mut(id) {
            clear_editor_state(comp);
        }
    }
    project
}

fn visible_settings(settings: &ProjectSettings) -> ProjectSettings {
    ProjectSettings { comment: String::new(), audio_sample_rate: 0, time_display: TimeDisplayStyle::Timecode, frame_start: 0, ..settings.clone() }
}

fn is_scene(layer: &Layer) -> bool {
    layer.is_camera() || layer.is_light() || layer.environment
}

fn casts(layer: &Layer) -> bool {
    is_scene(layer) || (layer.has_video() && layer.switches.three_d)
}

fn any_expression(comp: &Comp) -> bool {
    comp.layers.iter().any(|layer| has_expression(&layer.props))
}

pub fn has_expression(group: &PropGroup) -> bool {
    any_property(group, &|property| property.expr.is_some())
}

fn any_property(group: &PropGroup, test: &impl Fn(&Property) -> bool) -> bool {
    group.children.iter().any(|node| match node {
        Node::Prop(property) => test(property),
        Node::Group(child) => any_property(child, test),
    })
}

fn any_group(group: &PropGroup, test: &impl Fn(&PropGroup) -> bool) -> bool {
    group.groups().any(|child| test(child) || any_group(child, test))
}

fn any_effect(layer: &Layer, test: impl Fn(&str) -> bool) -> bool {
    layer.effects().is_some_and(|effects| effects.groups().any(|group| matches!(&group.kind, GroupKind::Effect { effect } if test(effect))))
}

struct Contents<'a> {
    project: &'a Project,
    items: HashMap<ItemId, u64>,
}

impl Contents<'_> {
    fn layer_key(&mut self, comp: &Comp, layer: &Layer, shown: bool, shutter: Shutter) -> LayerKey {
        let (found, other_times) = dependencies(comp, layer);
        let mut key = KeyHasher::default();
        key.debug(&(shown, other_times));
        self.hash_layer(&mut key, layer);
        let mut still = self.is_still(layer);
        let mut sources = vec![];
        let mut ramps = Ramp::all(comp, layer);
        for dependency in found {
            self.hash_layer(&mut key, dependency);
            still &= self.is_still(dependency);
            let own = Ramp::all(comp, dependency);
            if other_times {
                key.debug(&(dependency.in_point, dependency.out_point));
                own.iter().for_each(|ramp| key.debug(&ramp.hash));
            } else if dependency.source != LayerSource::Null {
                sources.push(Span::of(dependency, shutter));
            }
            ramps.extend(own);
        }
        let mut span = Span::of(layer, shutter);
        for window in [ClipEdge::Start, ClipEdge::End].into_iter().filter_map(|edge| comp.transition_window(layer, edge)) {
            (span.from, span.to) = (span.from.min(window.start), span.to.max(window.end));
        }
        LayerKey { span, sources, ramps, hash: key.finish(), still }
    }

    fn hash_layer(&mut self, key: &mut KeyHasher, layer: &Layer) {
        let mut visible = layer.clone();
        visible.name.clear();
        visible.comment.clear();
        visible.label = Default::default();
        visible.markers.clear();
        visible.markers_locked = false;
        visible.audio_fades = Default::default();
        visible.transitions = Default::default();
        visible.in_point = Tick(0);
        visible.out_point = Tick(0);
        visible.switches = layer.switches.pixels();
        visible.switches.solo = false;
        visible.switches.guide = false;
        visible.switches.video |= !is_scene(layer);
        visible.props.children.retain(|node| !matches!(node, Node::Group(group) if group.match_id == "audio"));
        if self.is_still(layer) {
            visible.start_time = Tick(0);
            visible.stretch = 100.0;
        }
        key.debug(&visible);
        for item in layer.source.item().into_iter().chain(self.replaced_media(layer)) {
            self.item(item).hash(&mut key.0);
        }
    }

    fn replaced_media(&self, layer: &Layer) -> Vec<ItemId> {
        let mut media = vec![];
        if let Some(group) = essential::group(layer).filter(|_| !essential::overridden(layer).is_empty()) {
            group.walk("", &mut |_, property| {
                media.extend(values(property).filter_map(|value| match value {
                    Value::Scalar(id) => Some(ItemId(*id as u64)).filter(|id| matches!(self.project.item(*id).map(|item| &item.kind), Some(ItemKind::Footage(_)))),
                    _ => None,
                }));
            });
        }
        media
    }

    fn item(&mut self, id: ItemId) -> u64 {
        if let Some(&hash) = self.items.get(&id) {
            return hash;
        }
        self.items.insert(id, 0);
        let mut key = KeyHasher::default();
        if let Some(item) = self.project.item(id) {
            match &item.kind {
                ItemKind::Comp(comp) => self.hash_comp(&mut key, id, comp),
                kind => key.debug(kind),
            }
            key.debug(&item.proxy);
            let mut paths = vec![];
            let own = if let ItemKind::Footage(footage) = &item.kind { Some(footage) } else { None };
            for footage in own.into_iter().chain(item.proxy.as_deref().map(|proxy| &proxy.footage)).filter(|footage| !footage.missing) {
                paths.push(&footage.path);
                paths.extend(&footage.sequence);
            }
            for path in paths {
                if let Ok(file) = std::fs::metadata(path) {
                    key.debug(&(file.len(), file.modified().ok()));
                }
            }
        }
        let hash = key.finish();
        self.items.insert(id, hash);
        hash
    }

    fn hash_comp(&mut self, key: &mut KeyHasher, id: ItemId, comp: &Comp) {
        if any_expression(comp) {
            return disk_cache::comp_content_key(&without_editor_state(self.project), id).hash(&mut key.0);
        }
        let mut shell = shell(comp);
        shell.markers = comp.markers.iter().filter(|marker| marker.protected).map(|marker| Marker { comment: String::new(), ..marker.clone() }).collect();
        key.debug(&shell);
        if comp.has_joins() {
            key.debug(&comp.timeline_tracks);
        }
        for layer in &comp.layers {
            key.debug(&(layer.transitions, layer.in_point, layer.out_point, layer.switches.video, layer.switches.solo, layer.switches.guide));
            self.hash_layer(key, layer);
        }
    }

    fn is_still(&self, layer: &Layer) -> bool {
        let source = match &layer.source {
            LayerSource::Solid { .. } | LayerSource::Text | LayerSource::Shape | LayerSource::Null => true,
            LayerSource::Footage { item } => {
                self.project.item(*item).is_some_and(|item| item.proxy.is_none() && matches!(&item.kind, ItemKind::Footage(footage) if footage.kind == FootageKind::Still))
            }
            _ => false,
        };
        source
            && !layer.is_3d()
            && !any_effect(layer, |effect| !effect.starts_with(BUILT_IN_EFFECT) || is_time_dependent(effect) || READS_COMP_SCENE.contains(&effect))
            && !any_group(&layer.props, &|group| is_paint(group) || TIME_DRIVEN_GROUPS.contains(&group.match_id.as_str()))
            && !any_property(&layer.props, &|property| !property.keys.is_empty() || property.expr.is_some())
    }
}

fn dependencies<'a>(comp: &'a Comp, layer: &'a Layer) -> (Vec<&'a Layer>, bool) {
    let mut found = reachable(comp, layer, references(layer));
    let involved = |test: &dyn Fn(&str) -> bool| found.iter().copied().chain([layer]).any(|layer| any_effect(layer, test));
    let other_times = involved(&is_time_dependent);
    if other_times && involved(&|effect| READS_COMP_SCENE.contains(&effect)) {
        let scene = comp.layers.iter().filter(|layer| is_scene(layer)).map(|layer| layer.id);
        found = reachable(comp, layer, references(layer).into_iter().chain(scene).collect());
        found.sort_by_key(|layer| comp.index_of(layer.id));
    }
    (found, other_times)
}

fn reachable<'a>(comp: &'a Comp, layer: &Layer, mut open: Vec<LayerId>) -> Vec<&'a Layer> {
    let mut seen = BTreeSet::from([layer.id]);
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
        ids.extend(values(property).filter_map(|value| match value {
            Value::Layer(id) => id.map(LayerId),
            _ => None,
        }));
    });
    ids
}

fn values(property: &Property) -> impl Iterator<Item = &Value> {
    std::iter::once(&property.value).chain(property.keys.iter().map(|key| &key.value))
}

#[cfg(test)]
#[path = "frame_keys_tests.rs"]
mod tests;
