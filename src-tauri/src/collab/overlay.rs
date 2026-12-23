use super::delta::{header, same_item};
use super::splice;
use l8engine_engine::project::{Comp, Item, ItemId, ItemKind, Layer, LayerId, Layers, Project};
use l8engine_engine::{History, Session};
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::hash::Hash;
use std::sync::Arc;

const IDENTITIES: [&str; 3] = ["uid", "id", "time"];

macro_rules! take {
    ($before:expr, $after:expr, $into:expr; $($field:ident),*) => {
        $(if $before.$field != $after.$field { $into.$field = $after.$field.clone(); })*
    };
}

pub struct Change<'a> {
    pub before: &'a Project,
    pub after: &'a Project,
}

type Merges = HashMap<(*const Layer, *const Layer), (Arc<Layer>, Arc<Layer>)>;

struct Edit<'a> {
    id: ItemId,
    before: Option<&'a Item>,
    after: &'a Item,
    headers: Option<(Comp, Comp)>,
    swaps: Option<Vec<(&'a Arc<Layer>, &'a Arc<Layer>)>>,
}

impl<'a> Edit<'a> {
    fn between(id: ItemId, before: Option<&'a Item>, after: &'a Item) -> Option<Self> {
        let known = before.is_some_and(|before| same_item(before, after) && same_layers(before, after));
        if known {
            return None;
        }
        let (mut headers, mut swaps) = (None, None);
        if let (Some(old), Some(new)) = (before.and_then(Item::as_comp), after.as_comp()) {
            headers = Some((header(old), header(new))).filter(|(old, new)| old != new);
            let (old, new) = (old.layers.as_arcs(), new.layers.as_arcs());
            let same_order = old.iter().map(|layer| layer.id).eq(new.iter().map(|layer| layer.id));
            swaps = same_order.then(|| old.iter().zip(new).filter(|(old, new)| !same_layer(old, new)).collect());
        }
        Some(Self { id, before, after, headers, swaps })
    }
}

struct Carrier<'a> {
    change: &'a Change<'a>,
    edits: Vec<Edit<'a>>,
    merges: RefCell<Merges>,
    bare: RefCell<HashMap<*const Layer, Layer>>,
}

pub fn rebase(history: &mut History, change: &Change, current: &Arc<Project>) {
    history.carry(&mut carrying(change, current));
    drop_empty_steps(history, current, &[]);
}

pub fn rebase_host(session: &mut Session, change: &Change, current: &Arc<Project>) {
    let mut carry = carrying(change, current);
    let analysed = session.carry_analyses(&mut carry);
    session.history.carry(&mut carry);
    drop_empty_steps(&mut session.history, current, &analysed);
}

fn carrying<'a>(change: &'a Change<'a>, current: &'a Arc<Project>) -> impl FnMut(&Arc<Project>) -> Arc<Project> + 'a {
    let carrier = Carrier::new(change);
    let mut moved: HashMap<*const Project, Arc<Project>> = HashMap::new();
    move |state| {
        if Arc::ptr_eq(state, current) {
            return state.clone();
        }
        moved.entry(Arc::as_ptr(state)).or_insert_with(|| Arc::new(carrier.carry(state))).clone()
    }
}

fn drop_empty_steps(history: &mut History, current: &Arc<Project>, analysed: &[Arc<Project>]) {
    for line in [&mut history.undo, &mut history.redo] {
        let mut next = current.clone();
        let mut kept: Vec<(String, Arc<Project>)> = Vec::with_capacity(line.len());
        for (label, state) in line.drain(..).rev() {
            if analysed.iter().any(|kept| Arc::ptr_eq(kept, &state)) || !same_document(&state, &next) {
                next = state.clone();
                kept.push((label, state));
            }
        }
        kept.reverse();
        *line = kept;
    }
}

fn same_document(a: &Project, b: &Project) -> bool {
    let project = a.settings == b.settings && a.render_queue == b.render_queue && a.render_templates == b.render_templates && a.render_prefs == b.render_prefs;
    project && a.items.len() == b.items.len() && a.items.iter().zip(&b.items).all(|((_, a), (_, b))| same_item(a, b) && same_layers(a, b))
}

fn same_layers(a: &Item, b: &Item) -> bool {
    match (&a.kind, &b.kind) {
        (ItemKind::Comp(a), ItemKind::Comp(b)) => {
            Arc::ptr_eq(a, b) || (a.layers.len() == b.layers.len() && a.layers.as_arcs().iter().zip(b.layers.as_arcs()).all(|(a, b)| same_layer(a, b)))
        }
        _ => true,
    }
}

fn same_layer(a: &Arc<Layer>, b: &Arc<Layer>) -> bool {
    Arc::ptr_eq(a, b) || a == b
}

#[cfg(test)]
pub fn carried(change: &Change, onto: &Project) -> Project {
    Carrier::new(change).carry(onto)
}

impl<'a> Carrier<'a> {
    fn new(change: &'a Change<'a>) -> Self {
        let edits = change.after.items.iter().filter_map(|(id, item)| Edit::between(*id, change.before.items.get(id), item)).collect();
        Self { change, edits, merges: RefCell::default(), bare: RefCell::default() }
    }

    fn carry(&self, onto: &Project) -> Project {
        let (before, after) = (self.change.before, self.change.after);
        let mut result = onto.clone();
        result.next_id = onto.next_id.max(after.next_id);
        result.schema = after.schema;
        take!(before, after, result; settings, render_queue, render_templates, render_prefs);
        for id in before.items.keys().filter(|id| !after.items.contains_key(id)) {
            result.items.remove(id);
        }
        for edit in &self.edits {
            let merged = match (edit.before, result.items.get(&edit.id)) {
                (Some(known), Some(own)) => self.merge_item(edit, known, own),
                _ => edit.after.clone(),
            };
            result.items.insert(edit.id, merged);
        }
        keep_sources(after, &mut result);
        for edit in &self.edits {
            let Some(ItemKind::Comp(comp)) = result.items.get_mut(&edit.id).map(|item| &mut item.kind) else {
                continue;
            };
            if dangling(comp) {
                release(Arc::make_mut(comp));
            }
            if parents_loop(comp) {
                result.items.insert(edit.id, edit.after.clone());
            }
        }
        if self.edits.iter().any(|edit| contains_itself(&result, edit.id)) {
            result.items = after.items.clone();
        }
        result
    }

    fn merge_item(&self, edit: &Edit, before: &Item, own: &Item) -> Item {
        let after = edit.after;
        let mut merged = own.clone();
        take!(before, after, merged; name, label, comment, parent, proxy);
        merged.kind = match (&before.kind, &after.kind, &own.kind) {
            (ItemKind::Comp(before), ItemKind::Comp(after), ItemKind::Comp(own)) => ItemKind::Comp(Arc::new(self.merge_comp(edit, before, after, own))),
            (before, after, _) if before != after => after.clone(),
            _ => merged.kind,
        };
        merged
    }

    fn merge_comp(&self, edit: &Edit, before: &Comp, after: &Comp, own: &Comp) -> Comp {
        let mut merged = match &edit.headers {
            None => header(own),
            Some((old, new)) => merge_value(old, new, &header(own)).unwrap_or_else(|| new.clone()),
        };
        let swapped = edit.swaps.as_ref().and_then(|swaps| self.swap(swaps, &own.layers));
        merged.layers = swapped.unwrap_or_else(|| self.merge_layers(before, after, own));
        merged
    }

    fn swap(&self, swaps: &[(&Arc<Layer>, &Arc<Layer>)], own: &Layers) -> Option<Layers> {
        let mut layers = own.as_arcs().to_vec();
        for (old, new) in swaps {
            let own = layers.iter_mut().find(|layer| layer.id == new.id)?;
            *own = self.merge_layer(old, new, own);
        }
        Some(layers.into_iter().collect())
    }

    fn merge_layer(&self, old: &Arc<Layer>, new: &Arc<Layer>, own: &Arc<Layer>) -> Arc<Layer> {
        if same_layer(old, own) {
            return new.clone();
        }
        let mut merges = self.merges.borrow_mut();
        let known = merges.entry((Arc::as_ptr(own), Arc::as_ptr(new)));
        known.or_insert_with(|| (own.clone(), self.splice(old, new, own).map_or_else(|| new.clone(), Arc::new))).1.clone()
    }

    fn splice(&self, old: &Arc<Layer>, new: &Arc<Layer>, own: &Arc<Layer>) -> Option<Layer> {
        let mut bare = self.bare.borrow_mut();
        for layer in [old, new] {
            bare.entry(Arc::as_ptr(layer)).or_insert_with(|| splice::bare(layer));
        }
        splice::layer((old, bare.get(&Arc::as_ptr(old))?), (new, bare.get(&Arc::as_ptr(new))?), own)
    }

    fn merge_layers(&self, before: &Comp, after: &Comp, own: &Comp) -> Layers {
        let index = |comp: &Comp| comp.layers.as_arcs().iter().map(|layer| (layer.id, layer.clone())).collect::<HashMap<LayerId, Arc<Layer>>>();
        let ids = |comp: &Comp| comp.layers.iter().map(|layer| layer.id).collect::<Vec<LayerId>>();
        let (old, new, mut layers) = (index(before), index(after), index(own));
        let changed = |id: &LayerId| old.get(id).zip(new.get(id)).is_none_or(|(old, new)| !same_layer(old, new));
        let order = arrange(&ids(before), &ids(after), &ids(own), changed);
        for (id, layer) in new.iter().filter(|(id, _)| changed(id)) {
            let merged = match (old.get(id), layers.get(id)) {
                (Some(old), Some(own)) => self.merge_layer(old, layer, own),
                _ => layer.clone(),
            };
            layers.insert(*id, merged);
        }
        order.iter().filter_map(|id| layers.remove(id)).collect()
    }
}

fn parents_loop(comp: &Comp) -> bool {
    let parents: HashMap<LayerId, LayerId> = comp.layers.iter().filter_map(|layer| Some((layer.id, layer.parent?))).collect();
    let mut cleared = HashSet::new();
    parents.keys().any(|start| {
        let mut trail = HashSet::new();
        let mut next = Some(*start);
        while let Some(id) = next.filter(|id| !cleared.contains(id)) {
            if !trail.insert(id) {
                return true;
            }
            next = parents.get(&id).copied();
        }
        cleared.extend(trail);
        false
    })
}

fn contains_itself(project: &Project, id: ItemId) -> bool {
    let Some(comp) = project.comp(id) else {
        return false;
    };
    comp.layers.iter().filter_map(|layer| layer.source.item()).any(|inner| project.comp(inner).is_some() && project.comp_contains(inner, id))
}

fn keep_sources(after: &Project, result: &mut Project) {
    let queued: Vec<ItemId> = result.render_queue.iter().map(|job| job.comp).filter(|comp| !result.items.contains_key(comp)).collect();
    for comp in queued {
        result.items.extend(after.items.get(&comp).map(|item| (comp, item.clone())));
    }
    let mut open: Vec<ItemId> = result.items.keys().copied().collect();
    while let Some(id) = open.pop() {
        let Some(comp) = result.comp(id) else {
            continue;
        };
        let missing: Vec<ItemId> = comp.layers.iter().filter_map(|layer| layer.source.item()).filter(|item| !result.items.contains_key(item)).collect();
        for item in missing {
            if let Some(found) = after.items.get(&item) {
                result.items.insert(item, found.clone());
                open.push(item);
            }
        }
    }
}

pub fn arrange<K: Clone + Eq + Hash>(before: &[K], after: &[K], own: &[K], changed: impl Fn(&K) -> bool) -> Vec<K> {
    let (old, new): (HashSet<&K>, HashSet<&K>) = (before.iter().collect(), after.iter().collect());
    let mut order: Vec<K> = own.iter().filter(|id| new.contains(id) || !old.contains(id)).cloned().collect();
    let kept: HashSet<K> = order.iter().cloned().collect();
    let moved = !before.iter().filter(|id| new.contains(id)).eq(after.iter().filter(|id| old.contains(id)));
    if moved {
        let arranged: Vec<K> = after.iter().filter(|id| kept.contains(id)).cloned().collect();
        order = woven(&arranged, &order);
    }
    let wanted: Vec<K> = after.iter().filter(|id| kept.contains(id) || changed(id)).cloned().collect();
    woven(&order, &wanted)
}

fn woven<K: Clone + Eq + Hash>(order: &[K], source: &[K]) -> Vec<K> {
    let mut result = order.to_vec();
    let mut present: HashSet<K> = order.iter().cloned().collect();
    for (place, id) in source.iter().enumerate() {
        if present.insert(id.clone()) {
            let above = source[..place].iter().rev().find_map(|above| result.iter().position(|known| known == above));
            result.insert(above.map_or(0, |position| position + 1), id.clone());
        }
    }
    result
}

fn dangling(comp: &Comp) -> bool {
    let present: HashSet<LayerId> = comp.layers.iter().map(|layer| layer.id).collect();
    comp.layers.iter().any(|layer| missing(layer.parent, &present) || missing(layer.track_matte.map(|matte| matte.layer), &present))
        || comp.timeline_tracks.iter().flat_map(|track| &track.layers).chain(comp.clip_groups.iter().flatten()).any(|id| !present.contains(id))
}

fn missing(id: Option<LayerId>, present: &HashSet<LayerId>) -> bool {
    id.is_some_and(|id| !present.contains(&id))
}

fn release(comp: &mut Comp) {
    let present: HashSet<LayerId> = comp.layers.iter().map(|layer| layer.id).collect();
    let affected = |layer: &Layer| missing(layer.parent, &present) || missing(layer.track_matte.map(|matte| matte.layer), &present);
    for layer in comp.layers.iter_mut_where(affected) {
        if missing(layer.parent, &present) {
            layer.parent = None;
        }
        if missing(layer.track_matte.map(|matte| matte.layer), &present) {
            layer.track_matte = None;
        }
    }
    for ids in comp.timeline_tracks.iter_mut().map(|track| &mut track.layers).chain(&mut comp.clip_groups) {
        ids.retain(|id| present.contains(id));
    }
    comp.clip_groups.retain(|group| group.len() > 1);
}

pub fn merge_value<T: Serialize + DeserializeOwned>(before: &T, after: &T, own: &T) -> Option<T> {
    let json = |value: &T| serde_json::to_value(value).ok();
    let mut merged = json(own)?;
    merge_json(&json(before)?, &json(after)?, &mut merged);
    serde_json::from_value(merged).ok()
}

fn merge_json(before: &Value, after: &Value, own: &mut Value) {
    if before == after {
        return;
    }
    match (before, after, own) {
        (Value::Object(before), Value::Object(after), Value::Object(own)) if same_kind(before, after, own) => merge_object(before, after, own),
        (Value::Array(before), Value::Array(after), Value::Array(own)) if [before, after, own].into_iter().all(|list| identified(list)) => {
            *own = merge_list(before, after, own);
        }
        (_, after, own) => *own = after.clone(),
    }
}

fn same_kind(before: &Map<String, Value>, after: &Map<String, Value>, own: &Map<String, Value>) -> bool {
    let tag = |object: &Map<String, Value>, name| object.get(name).and_then(Value::as_str).map(str::to_owned);
    ["type", "kind", "node"].iter().all(|name| tag(before, *name) == tag(after, *name) && tag(after, *name) == tag(own, *name))
}

fn merge_object(before: &Map<String, Value>, after: &Map<String, Value>, own: &mut Map<String, Value>) {
    for (key, old) in before.iter().filter(|(key, _)| !after.contains_key(*key)) {
        match own.get_mut(key) {
            Some(own) if own.is_array() && old.is_array() => merge_json(old, &json!([]), own),
            _ => {
                own.remove(key);
            }
        }
    }
    for (key, value) in after {
        let old = before.get(key);
        if old == Some(value) {
            continue;
        }
        if value.is_array() {
            merge_json(old.unwrap_or(&json!([])), value, own.entry(key.clone()).or_insert_with(|| json!([])));
            continue;
        }
        match (old, own.get_mut(key)) {
            (Some(old), Some(own)) => merge_json(old, value, own),
            _ => {
                own.insert(key.clone(), value.clone());
            }
        }
    }
}

fn identity(value: &Value) -> Option<String> {
    let object = value.as_object()?;
    IDENTITIES.iter().find_map(|name| object.get(*name).map(|id| format!("{name}:{id}")))
}

fn identified(list: &[Value]) -> bool {
    let ids: Vec<Option<String>> = list.iter().map(identity).collect();
    let distinct: HashSet<&Option<String>> = ids.iter().collect();
    ids.iter().all(Option::is_some) && distinct.len() == ids.len()
}

fn merge_list(before: &[Value], after: &[Value], own: &[Value]) -> Vec<Value> {
    let index = |list: &[Value]| list.iter().filter_map(|value| Some((identity(value)?, value.clone()))).collect::<HashMap<_, _>>();
    let ids = |list: &[Value]| list.iter().filter_map(identity).collect::<Vec<String>>();
    let (old, new, mut values) = (index(before), index(after), index(own));
    let changed = |id: &String| old.get(id) != new.get(id);
    let order = arrange(&ids(before), &ids(after), &ids(own), changed);
    for (id, value) in new.iter().filter(|(id, _)| changed(id)) {
        match (old.get(id), values.get_mut(id)) {
            (Some(old), Some(own)) => merge_json(old, value, own),
            _ => {
                values.insert(id.clone(), value.clone());
            }
        }
    }
    let mut merged: Vec<Value> = order.iter().filter_map(|id| values.remove(id)).collect();
    if merged.iter().all(|value| value.get("uid").is_none() && value.get("time").is_some_and(Value::is_i64)) {
        merged.sort_by_key(|value| value["time"].as_i64());
    }
    merged
}
