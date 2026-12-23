use l8engine_engine::project::{Comp, Item, ItemId, ItemKind, Layer, LayerId, Layers, Project, ProjectSettings};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::io::Write;
use std::sync::Arc;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Delta {
    schema: u32,
    next_id: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    settings: Option<ProjectSettings>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    removed: Vec<ItemId>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    items: Vec<Item>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    stacks: Vec<Stack>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Stack {
    comp: ItemId,
    order: Vec<LayerId>,
    layers: Vec<Layer>,
}

pub fn between(before: &Project, after: &Project) -> Delta {
    let mut delta = Delta {
        schema: after.schema,
        next_id: after.next_id,
        settings: (before.settings != after.settings).then(|| after.settings.clone()),
        removed: before.items.keys().filter(|id| !after.items.contains_key(id)).copied().collect(),
        items: Vec::new(),
        stacks: Vec::new(),
    };
    for (id, item) in &after.items {
        let known = before.items.get(id);
        if known.is_none_or(|known| !same_item(known, item)) {
            delta.items.push(without_layers(item));
        }
        if let ItemKind::Comp(comp) = &item.kind
            && let Some(stack) = stack(*id, known.and_then(Item::as_comp), comp)
        {
            delta.stacks.push(stack);
        }
    }
    delta
}

pub fn same_item(a: &Item, b: &Item) -> bool {
    let kind = match (&a.kind, &b.kind) {
        (ItemKind::Comp(a), ItemKind::Comp(b)) => Arc::ptr_eq(a, b) || header(a) == header(b),
        (a, b) => a == b,
    };
    kind && a.id == b.id && a.name == b.name && a.label == b.label && a.comment == b.comment && a.parent == b.parent && a.proxy == b.proxy
}

pub fn header(comp: &Comp) -> Comp {
    let mut header = comp.clone();
    header.layers = Layers::new();
    header
}

fn without_layers(item: &Item) -> Item {
    let kind = match &item.kind {
        ItemKind::Comp(comp) => ItemKind::Comp(Arc::new(header(comp))),
        kind => kind.clone(),
    };
    Item { id: item.id, name: item.name.clone(), label: item.label, comment: item.comment.clone(), parent: item.parent, kind, proxy: item.proxy.clone() }
}

fn stack(id: ItemId, before: Option<&Comp>, after: &Comp) -> Option<Stack> {
    let known: HashMap<LayerId, &Arc<Layer>> = before.into_iter().flat_map(|comp| comp.layers.as_arcs()).map(|layer| (layer.id, layer)).collect();
    let unchanged = |layer: &Arc<Layer>| known.get(&layer.id).is_some_and(|known| Arc::ptr_eq(known, layer) || *known == layer);
    let layers: Vec<Layer> = after.layers.as_arcs().iter().filter(|layer| !unchanged(layer)).map(|layer| (**layer).clone()).collect();
    let same_order = before.is_some_and(|comp| comp.layers.iter().map(|layer| layer.id).eq(after.layers.iter().map(|layer| layer.id)));
    let created_empty = before.is_none() && after.layers.is_empty();
    (!layers.is_empty() || !(same_order || created_empty)).then(|| Stack { comp: id, order: after.layers.iter().map(|layer| layer.id).collect(), layers })
}

impl Delta {
    pub fn apply(self, project: &mut Project) -> Result<(), String> {
        let inconsistent = || "Der übertragene Projektstand passt nicht zusammen.".to_string();
        project.schema = self.schema;
        project.next_id = self.next_id;
        if let Some(settings) = self.settings {
            project.settings = settings;
        }
        for id in self.removed {
            project.items.remove(&id);
        }
        for mut item in self.items {
            if let ItemKind::Comp(comp) = &mut item.kind {
                let layers = project.comp(item.id).map(|known| known.layers.clone()).unwrap_or_default();
                Arc::make_mut(comp).layers = layers;
            }
            project.items.insert(item.id, item);
        }
        for stack in self.stacks {
            let comp = project.comp_mut(stack.comp).ok_or_else(inconsistent)?;
            let mut layers: HashMap<LayerId, Arc<Layer>> = comp.layers.as_arcs().iter().map(|layer| (layer.id, layer.clone())).collect();
            layers.extend(stack.layers.into_iter().map(|layer| (layer.id, Arc::new(layer))));
            let distinct: HashSet<&LayerId> = stack.order.iter().collect();
            if distinct.len() != stack.order.len() {
                return Err(inconsistent());
            }
            comp.layers = stack.order.iter().map(|id| layers.remove(id)).collect::<Option<Layers>>().ok_or_else(inconsistent)?;
        }
        Ok(())
    }
}

struct Hashing(Sha256);

impl Write for Hashing {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.update(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

pub fn digest(project: &Project) -> String {
    let mut hashing = Hashing(Sha256::new());
    let written = serde_json::to_writer(&mut hashing, &(project.schema, project.next_id, &project.settings, &project.items));
    match written {
        Ok(()) => hashing.0.finalize().iter().map(|byte| format!("{byte:02x}")).collect(),
        Err(_) => String::new(),
    }
}
