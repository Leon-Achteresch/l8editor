//! Explicit, bounded composition variants. Reuse the project-import ID contract,
//! then restore references deliberately outside the selected composition graph.
use std::collections::{BTreeMap, BTreeSet};

use l8engine_project::{ItemId, LayerSource, Node, ParamUi, Project, PropGroup, essential};
use serde::Deserialize;
use serde_json::{Value, json};

use super::{CommandSpec, bad};
use crate::{Result, Session, query};

const MAX_COMPS: usize = 128;
const MAX_LAYERS: usize = 20_000;
const MAX_REFERENCES: usize = 4096;

fn invalid(message: &str) -> crate::EngineError {
    bad("project.duplicate", message)
}

fn graph(project: &Project, root: ItemId) -> Result<BTreeMap<ItemId, Vec<ItemId>>> {
    let mut nodes = BTreeMap::new();
    let mut pending = vec![root];
    let (mut layers, mut references) = (0, 0);
    while let Some(id) = pending.pop() {
        if nodes.contains_key(&id) {
            continue;
        }
        let comp = project.comp(id).ok_or_else(|| invalid("Kompositionsquelle fehlt oder ist keine Komposition."))?;
        layers += comp.layers.len();
        let mut children = BTreeSet::new();
        for layer in &comp.layers {
            if let LayerSource::Comp { item } = layer.source {
                references += 1;
                children.insert(item);
            }
        }
        if nodes.len() >= MAX_COMPS || layers > MAX_LAYERS || references > MAX_REFERENCES {
            return Err(invalid("Varianten sind auf 128 Kompositionen, 20000 Ebenen und 4096 Untercomp-Verweise begrenzt."));
        }
        pending.extend(children.iter().copied());
        nodes.insert(id, children.into_iter().collect::<Vec<_>>());
    }
    // Kahn's algorithm also catches cycles outside the chosen subset. Refuse a
    // damaged source graph rather than create a variant that cannot round-trip.
    let mut incoming: BTreeMap<_, usize> = nodes.keys().map(|id| (*id, 0)).collect();
    for child in nodes.values().flatten() {
        *incoming.get_mut(child).ok_or_else(|| invalid("Unterkomposition fehlt."))? += 1;
    }
    let mut ready: Vec<_> = incoming.iter().filter_map(|(id, n)| (*n == 0).then_some(*id)).collect();
    let mut visited = 0;
    while let Some(id) = ready.pop() {
        visited += 1;
        for child in &nodes[&id] {
            let n = incoming.get_mut(child).ok_or_else(|| invalid("Unterkomposition fehlt."))?;
            *n -= 1;
            if *n == 0 {
                ready.push(*child);
            }
        }
    }
    if visited != nodes.len() {
        return Err(invalid("Zyklische Unterkompositionen zuerst im Original korrigieren."));
    }
    Ok(nodes)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct TreeRequest {
    root: ItemId,
}

fn inspect(s: &mut Session, params: &Value) -> Result<Value> {
    let request: TreeRequest = serde_json::from_value(params.clone()).map_err(|_| invalid("Hauptkomposition ausdrücklich auswählen."))?;
    let nodes = graph(&s.project, request.root)?;
    Ok(json!({"root":request.root,"revision":s.revision,"nodes":nodes.iter().map(|(id, children)|
        json!({"id":id,"name":s.project.item(*id).map(|item| item.name.as_str()).unwrap_or_default(),"children":children})).collect::<Vec<_>>()}))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Variant {
    root: ItemId,
    subcomps: Vec<ItemId>,
    expected_revision: u64,
    confirm: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct DuplicateRequest {
    variant: Variant,
}

/// Essential control identities belong to the source comp, whereas property UIDs
/// belong to the instance layer. Media overrides remain shared footage IDs.
fn restore_shared_controls(copy: &mut PropGroup, original: &PropGroup, copied_source: bool) {
    if !copied_source {
        copy.match_id.clone_from(&original.match_id);
    }
    for (new, old) in copy.children.iter_mut().zip(&original.children) {
        match (new, old) {
            (Node::Group(new), Node::Group(old)) => restore_shared_controls(new, old, copied_source),
            (Node::Prop(new), Node::Prop(old)) => {
                if !copied_source {
                    new.match_id.clone_from(&old.match_id);
                }
                if matches!(old.ui, ParamUi::Hidden) {
                    new.value.clone_from(&old.value);
                    new.keys.clone_from(&old.keys);
                }
            }
            _ => {}
        }
    }
}

fn id_range(project: &Project, chosen: &BTreeSet<ItemId>) -> Result<(u64, u64)> {
    fn group(g: &PropGroup, min: &mut u64, max: &mut u64) {
        *min = (*min).min(g.uid);
        *max = (*max).max(g.uid);
        for node in &g.children {
            match node {
                Node::Group(g) => group(g, min, max),
                Node::Prop(p) => {
                    *min = (*min).min(p.uid);
                    *max = (*max).max(p.uid);
                }
            }
        }
    }
    let (mut min, mut max) = (u64::MAX, 0);
    for id in chosen {
        min = min.min(id.0);
        max = max.max(id.0);
        let comp = project.comp(*id).ok_or_else(|| invalid("Komposition fehlt."))?;
        for layer in &comp.layers {
            min = min.min(layer.id.0);
            max = max.max(layer.id.0);
            group(&layer.props, &mut min, &mut max);
        }
        if let Some(eg) = &comp.essential {
            for control in eg.flat() {
                min = min.min(control.id);
                max = max.max(control.id);
            }
        }
    }
    if min == 0 || max >= project.next_id {
        return Err(invalid("Ungültiger ID-Bereich der Quellkompositionen."));
    }
    Ok((min, max))
}

pub(super) fn duplicate(s: &mut Session, params: &Value) -> Result<Value> {
    let request: DuplicateRequest =
        serde_json::from_value(params.clone()).map_err(|_| invalid("Vollständige Variantenwahl erforderlich; keine zusätzliche normale Duplikatauswahl."))?;
    let v = request.variant;
    if !v.confirm || v.expected_revision != s.revision || s.state.text_edit.is_some() {
        return Err(invalid("Variantenwahl ist veraltet oder nicht bestätigt. Textbearbeitung beenden und neu auswählen."));
    }
    let nodes = graph(&s.project, v.root)?;
    let mut chosen = BTreeSet::from([v.root]);
    for id in &v.subcomps {
        if !nodes.contains_key(id) || !chosen.insert(*id) {
            return Err(invalid("Unterkompositionen müssen eindeutig sein und zum gewählten Baum gehören."));
        }
    }
    let mut reachable = BTreeSet::new();
    let mut pending = vec![v.root];
    while let Some(id) = pending.pop() {
        if reachable.insert(id) {
            pending.extend(nodes[&id].iter().filter(|id| chosen.contains(id)).copied());
        }
    }
    if reachable != chosen {
        return Err(invalid("Gewählte Unterkompositionen benötigen einen vollständig gewählten Pfad ab der Hauptkomposition."));
    }
    let (min_id, max_id) = id_range(&s.project, &chosen)?;
    let offset = s.project.next_id - min_id;
    let root = s.edit("Duplicate Composition Variant", None, |project, state| {
        // offset_ids uses saturating arithmetic for file repair; cloning must
        // instead refuse exhaustion before creating colliding IDs.
        let next = max_id
            .checked_add(offset)
            .and_then(|id| id.checked_add(1))
            .filter(|n| *n <= 9_007_199_254_740_991)
            .ok_or_else(|| invalid("Kein sicherer ID-Bereich für die Variante verfügbar."))?;
        let mut copies = project.clone();
        copies.items.retain(|id, _| chosen.contains(id));
        essential::offset_ids(&mut copies, offset);
        for id in &chosen {
            let source = project.item(*id).ok_or_else(|| invalid("Komposition verschwunden."))?;
            let copy_id = ItemId(id.0 + offset);
            let name = project.numbered_item_name(&source.name, |_| false);
            let mut item = copies.items.remove(&copy_id).ok_or_else(|| invalid("Kopie fehlt."))?;
            item.name = name;
            item.parent = source.parent;
            let comp = match &mut item.kind {
                l8engine_project::ItemKind::Comp(comp) => std::sync::Arc::make_mut(comp),
                _ => return Err(invalid("Kopie ist keine Komposition.")),
            };
            let original = source.as_comp().ok_or_else(|| invalid("Quelle ist keine Komposition."))?;
            for (layer, old) in comp.layers.iter_mut().zip(&original.layers) {
                let copied_source = matches!(old.source, LayerSource::Comp { item } if chosen.contains(&item));
                if !copied_source {
                    layer.source.clone_from(&old.source);
                }
                if let (Some(new), Some(old)) = (layer.props.sub_mut(essential::GROUP), old.props.sub(essential::GROUP)) {
                    restore_shared_controls(new, old, copied_source);
                }
            }
            if let Some(addon) = &original.addon {
                let mut addon = (**addon).clone();
                addon.map_media(|id| if chosen.contains(&ItemId(id)) { id + offset } else { id });
                if original.addon_edited() { comp.addon = Some(Box::new(addon)) } else { comp.set_addon(addon) }
            }
            project.items.insert(copy_id, item);
        }
        project.next_id = next;
        let root = ItemId(v.root.0 + offset);
        state.project_selection = vec![root];
        Ok(root)
    })?;
    Ok(json!({"items":[root],"copies":chosen.iter().map(|id|json!({"original":id,"copy":id.0 + offset})).collect::<Vec<_>>()}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![query!("project.variantTree", "Composition Variant Sources", "{root} → {root,revision,nodes:[{id,name,children}]}", inspect)]
}

#[cfg(test)]
mod tests;
