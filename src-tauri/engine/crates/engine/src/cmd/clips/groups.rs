use std::collections::HashSet;

use l8engine_project::{Comp, LayerId};
use serde_json::{Value, json};

use super::super::{bad, layers_p};
use crate::{EngineError, Result, Session};

pub(crate) fn expand(comp: &Comp, ids: &[LayerId]) -> Vec<LayerId> {
    let mut out = ids.to_vec();
    for group in comp.clip_groups.iter().filter(|group| group.iter().any(|id| ids.contains(id))) {
        out.extend(group.iter().copied().filter(|id| comp.layer(*id).is_some()));
    }
    let mut seen = HashSet::new();
    out.retain(|id| seen.insert(*id));
    out
}

pub(crate) fn live(comp: &Comp) -> Vec<Vec<LayerId>> {
    if comp.clip_groups.is_empty() {
        return vec![];
    }
    let alive: HashSet<LayerId> = comp.layers.iter().map(|layer| layer.id).collect();
    let present = |group: &Vec<LayerId>| group.iter().copied().filter(|id| alive.contains(id)).collect::<Vec<_>>();
    comp.clip_groups.iter().map(present).filter(|group| group.len() > 1).collect()
}

fn prune(comp: &mut Comp) {
    comp.clip_groups = live(comp);
}

pub(super) fn regroup(comp: &mut Comp, copies: &[(LayerId, LayerId)]) {
    let split: Vec<Vec<LayerId>> =
        comp.clip_groups.iter().map(|group| copies.iter().filter(|(original, _)| group.contains(original)).map(|(_, copy)| *copy).collect()).collect();
    comp.clip_groups.extend(split);
    prune(comp);
}

pub(super) fn group(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, ids) = layers_p(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let ids = expand(comp, &ids);
    if ids.len() < 2 {
        return Err(bad("clip.group", "select at least two clips"));
    }
    s.edit("Group Clips", None, |project, state| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        for group in &mut comp.clip_groups {
            group.retain(|id| !ids.contains(id));
        }
        comp.clip_groups.push(ids.clone());
        prune(comp);
        state.selected_layers = ids.clone();
        Ok(())
    })?;
    Ok(json!({"layers": ids.iter().map(|id| id.0).collect::<Vec<_>>()}))
}

pub(super) fn ungroup(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, ids) = layers_p(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let found = comp.clip_groups.iter().filter(|group| group.iter().any(|id| ids.contains(id))).count();
    if found == 0 {
        return Err(bad("clip.ungroup", "the clips are not grouped"));
    }
    s.edit("Ungroup Clips", None, |project, _| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        comp.clip_groups.retain(|group| !group.iter().any(|id| ids.contains(id)));
        Ok(())
    })?;
    Ok(json!({"groups": found}))
}
