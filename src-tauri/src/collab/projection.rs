use l8engine_engine::keyframe::Value;
use l8engine_engine::project::{Comp, Footage, Item, ItemKind, Layer, Layers, Node, Project, PropGroup, Property, Resolution, props::ParamUi};
use std::collections::HashMap;
use std::sync::Arc;

const TEXT_FILE_PARAMS: [&str; 3] = ["inputLutFile", "lookFile", "shapeData"];
const LINKS_FILES: &str = "FileTransform";

pub trait Places {
    fn place(&self, path: &str) -> Option<String>;
}

impl Places for HashMap<String, String> {
    fn place(&self, path: &str) -> Option<String> {
        self.get(path).cloned()
    }
}

#[derive(Default)]
pub struct Projection {
    source: Project,
    result: Project,
}

impl Projection {
    pub fn update(&mut self, source: &Project, places: &dyn Places, moved: bool, resolution: impl Fn(&Item) -> Resolution) -> &Project {
        let mut result = Project { schema: source.schema, settings: source.settings.clone(), next_id: source.next_id, ..Default::default() };
        for (id, item) in &source.items {
            let known = (!moved).then(|| self.source.items.get(id).zip(self.result.items.get(id))).flatten();
            result.items.insert(*id, project_item(item, known, places, resolution(item)));
        }
        self.source = source.clone();
        self.result = result;
        &self.result
    }
}

fn project_item(item: &Item, known: Option<(&Item, &Item)>, places: &dyn Places, resolution: Resolution) -> Item {
    let kind = match &item.kind {
        ItemKind::Comp(comp) => {
            let known = known.and_then(|(source, result)| match (&source.kind, &result.kind) {
                (ItemKind::Comp(source), ItemKind::Comp(result)) => Some((source, result)),
                _ => None,
            });
            ItemKind::Comp(project_comp(comp, known, places, resolution))
        }
        ItemKind::Footage(footage) => ItemKind::Footage(place_footage(footage, places)),
        kind => kind.clone(),
    };
    let mut proxy = item.proxy.clone();
    if let Some(proxy) = &mut proxy {
        proxy.footage = place_footage(&proxy.footage, places);
    }
    Item { id: item.id, name: item.name.clone(), label: item.label, comment: item.comment.clone(), parent: item.parent, kind, proxy }
}

fn project_comp(comp: &Arc<Comp>, known: Option<(&Arc<Comp>, &Arc<Comp>)>, places: &dyn Places, resolution: Resolution) -> Arc<Comp> {
    if let Some((source, result)) = known
        && Arc::ptr_eq(source, comp)
        && result.resolution == resolution
    {
        return result.clone();
    }
    let reuse: HashMap<*const Layer, &Arc<Layer>> = known
        .into_iter()
        .flat_map(|(source, result)| source.layers.as_arcs().iter().zip(result.layers.as_arcs()))
        .map(|(source, result)| (Arc::as_ptr(source), result))
        .collect();
    let layers =
        comp.layers.as_arcs().iter().map(|layer| reuse.get(&Arc::as_ptr(layer)).map_or_else(|| project_layer(layer, places), |known| (*known).clone()));
    let layers: Layers = layers.collect();
    let mut projected = super::delta::header(comp);
    projected.layers = layers;
    projected.resolution = resolution;
    Arc::new(projected)
}

fn project_layer(layer: &Arc<Layer>, places: &dyn Places) -> Arc<Layer> {
    let mut named = false;
    each_property(&layer.props, &mut |property| {
        let file = is_file_param(property);
        named |= values(property).any(|text| names_path(file, text) || links_files(file, text));
    });
    if !named {
        return layer.clone();
    }
    let mut placed = (**layer).clone();
    placed.props.walk_mut(&mut |property: &mut Property| {
        let file = is_file_param(property);
        for value in std::iter::once(&mut property.value).chain(property.keys.iter_mut().map(|key| &mut key.value)) {
            let Value::Str(text) = value else { continue };
            if links_files(file, text) {
                text.clear();
            } else if names_path(file, text) {
                *text = places.place(text).unwrap_or_else(|| file_name(text));
            }
        }
    });
    Arc::new(placed)
}

fn place_footage(footage: &Footage, places: &dyn Places) -> Footage {
    let mut placed = footage.clone();
    let place = |path: &mut String| {
        let found = places.place(path);
        let known = found.is_some();
        *path = found.unwrap_or_else(|| file_name(path));
        known
    };
    let whole = place(&mut placed.path);
    let frames = placed.sequence.iter_mut().filter_map(|frame| place(frame).then_some(())).count();
    placed.missing = !whole && frames == 0;
    placed
}

pub fn each_path(project: &Project, visit: &mut dyn FnMut(&str)) {
    let mut footage = |footage: &Footage| std::iter::once(&footage.path).chain(&footage.sequence).filter(|path| !path.is_empty()).for_each(|path| visit(path));
    for item in project.items.values() {
        if let ItemKind::Footage(own) = &item.kind {
            footage(own);
        }
        if let Some(proxy) = &item.proxy {
            footage(&proxy.footage);
        }
    }
    for layer in project.comps().flat_map(|(_, comp)| comp.layers.iter()) {
        each_property(&layer.props, &mut |property| values(property).filter(|text| names_file(property, text)).for_each(|text| visit(text)));
    }
}

pub fn each_property(group: &PropGroup, visit: &mut dyn FnMut(&Property)) {
    for node in &group.children {
        match node {
            Node::Prop(property) => visit(property),
            Node::Group(group) => each_property(group, visit),
        }
    }
}

pub fn values(property: &Property) -> impl Iterator<Item = &str> {
    std::iter::once(&property.value).chain(property.keys.iter().map(|key| &key.value)).filter_map(|value| match value {
        Value::Str(text) => Some(text.as_str()),
        _ => None,
    })
}

pub fn names_file(property: &Property, text: &str) -> bool {
    names_path(is_file_param(property), text)
}

pub fn mentions_file(property: &Property, text: &str) -> bool {
    (is_file_param(property) && !text.trim().is_empty()) || is_rooted(text)
}

fn is_file_param(property: &Property) -> bool {
    let name = property.match_id.rsplit('/').next().unwrap_or_default();
    matches!(property.ui, ParamUi::File { .. }) || TEXT_FILE_PARAMS.contains(&name)
}

fn names_path(file_param: bool, text: &str) -> bool {
    is_rooted(text) || (file_param && !text.trim().is_empty() && !is_inline(text))
}

fn is_inline(text: &str) -> bool {
    text.trim().contains('\n') || text.trim_start().starts_with(['{', '['])
}

fn links_files(file_param: bool, text: &str) -> bool {
    file_param && is_inline(text) && text.contains(LINKS_FILES)
}

fn is_rooted(text: &str) -> bool {
    let text = text.trim_start();
    let drive = matches!(text.as_bytes(), [letter, b':', b'/' | b'\\', ..] if letter.is_ascii_alphabetic());
    let folder = text.strip_prefix(['/', '\\']).is_some_and(|rest| rest.contains(['/', '\\']) && !rest.starts_with(char::is_whitespace));
    drive || folder || text.to_ascii_lowercase().starts_with("file:")
}

pub fn file_name(path: &str) -> String {
    path.rsplit(['/', '\\']).next().unwrap_or_default().to_string()
}
