use super::overlay::{arrange, merge_value};
use l8engine_engine::project::{Keyframe, Layer, Node, PropGroup, Property};
use std::collections::{HashMap, HashSet};
use std::mem::take;

fn hollow() -> PropGroup {
    PropGroup { uid: 0, match_id: String::new(), name: String::new(), kind: Default::default(), enabled: true, label: None, children: Vec::new() }
}

pub fn bare(layer: &Layer) -> Layer {
    let mut bare = layer.clone();
    bare.props = hollow();
    bare
}

pub fn layer(before: (&Layer, &Layer), after: (&Layer, &Layer), own: &Layer) -> Option<Layer> {
    let mut merged = own.clone();
    let props = std::mem::replace(&mut merged.props, hollow());
    if before.1 != after.1 {
        merged = merge_value(before.1, after.1, &merged)?;
    }
    merged.props = if before.0.props == after.0.props { props } else { group(&before.0.props, &after.0.props, props)? };
    Some(merged)
}

fn group(before: &PropGroup, after: &PropGroup, mut own: PropGroup) -> Option<PropGroup> {
    let head = |group: &PropGroup| PropGroup {
        uid: group.uid,
        match_id: group.match_id.clone(),
        name: group.name.clone(),
        kind: group.kind.clone(),
        enabled: group.enabled,
        label: group.label,
        children: Vec::new(),
    };
    let children = nodes(&before.children, &after.children, take(&mut own.children))?;
    let (old, new) = (head(before), head(after));
    if old != new {
        own = merge_value(&old, &new, &own)?;
    }
    own.children = children;
    Some(own)
}

fn nodes(before: &[Node], after: &[Node], own: Vec<Node>) -> Option<Vec<Node>> {
    let ids = |list: &[Node]| list.iter().map(Node::uid).collect::<Vec<u64>>();
    let distinct = |ids: &[u64]| ids.iter().collect::<HashSet<_>>().len() == ids.len();
    let (old_ids, new_ids, own_ids) = (ids(before), ids(after), ids(&own));
    if ![&old_ids, &new_ids, &own_ids].into_iter().all(|ids| distinct(ids)) {
        return Some(if before == after { own } else { after.to_vec() });
    }
    let old: HashMap<u64, &Node> = before.iter().map(|node| (node.uid(), node)).collect();
    let mut held: HashMap<u64, Node> = own.into_iter().map(|node| (node.uid(), node)).collect();
    let changed: HashSet<u64> = after.iter().filter(|node| old.get(&node.uid()) != Some(node)).map(Node::uid).collect();
    let gone = |id: &u64| old.contains_key(id) && !new_ids.contains(id);
    let order = arrange(&old_ids, &new_ids, &own_ids, |id| changed.contains(id) || gone(id));
    for node in after.iter().filter(|node| changed.contains(&node.uid())) {
        let merged = match (old.get(&node.uid()), held.remove(&node.uid())) {
            (Some(old), Some(own)) => merge_node(old, node, own)?,
            _ => node.clone(),
        };
        held.insert(node.uid(), merged);
    }
    Some(order.iter().filter_map(|id| held.remove(id)).collect())
}

fn merge_node(before: &Node, after: &Node, own: Node) -> Option<Node> {
    if own == *before {
        return Some(after.clone());
    }
    Some(match (before, after, own) {
        (Node::Group(before), Node::Group(after), Node::Group(own)) => Node::Group(group(before, after, own)?),
        (Node::Prop(before), Node::Prop(after), Node::Prop(own)) => Node::Prop(property(before, after, own)?),
        _ => after.clone(),
    })
}

fn property(before: &Property, after: &Property, mut own: Property) -> Option<Property> {
    let head = |property: &Property| Property {
        uid: property.uid,
        match_id: property.match_id.clone(),
        name: property.name.clone(),
        value: property.value.clone(),
        keys: Vec::new(),
        expr: property.expr.clone(),
        ui: property.ui.clone(),
        spatial: property.spatial,
        hold_only: property.hold_only,
        three_d_only: property.three_d_only,
        two_d_only: property.two_d_only,
        shown_dims: property.shown_dims,
        static_only: property.static_only,
    };
    let keys = keyframes(&before.keys, &after.keys, take(&mut own.keys))?;
    let (old, new) = (head(before), head(after));
    if old != new {
        own = merge_value(&old, &new, &own)?;
    }
    own.keys = keys;
    Some(own)
}

fn keyframes(before: &[Keyframe], after: &[Keyframe], own: Vec<Keyframe>) -> Option<Vec<Keyframe>> {
    if before == after {
        return Some(own);
    }
    let distinct = |keys: &[Keyframe]| keys.iter().map(|key| key.time).collect::<HashSet<_>>().len() == keys.len();
    if ![before, after, &own].into_iter().all(distinct) {
        return Some(after.to_vec());
    }
    let old: HashMap<_, _> = before.iter().map(|key| (key.time, key)).collect();
    let new: HashMap<_, _> = after.iter().map(|key| (key.time, key)).collect();
    let mut merged = Vec::with_capacity(own.len().max(after.len()));
    let mut held = HashSet::with_capacity(own.len());
    for key in own {
        held.insert(key.time);
        merged.push(match (old.get(&key.time), new.get(&key.time)) {
            (Some(_), None) => continue,
            (Some(old), Some(new)) if old != new => {
                if key == **old {
                    (*new).clone()
                } else {
                    merge_value(*old, *new, &key)?
                }
            }
            (None, Some(new)) => (*new).clone(),
            _ => key,
        });
    }
    merged.extend(after.iter().filter(|key| !held.contains(&key.time) && old.get(&key.time) != Some(key)).cloned());
    merged.sort_by_key(|key| key.time);
    Some(merged)
}
