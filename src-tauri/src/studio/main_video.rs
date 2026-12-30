use l8engine_engine::Session;
use l8engine_engine::project::{Comp, ItemId, ItemKind, LayerSource, Project};
use l8engine_engine::time::Tick;
use std::collections::HashSet;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Shown {
    pub epoch: u64,
    pub comp: Option<ItemId>,
    pub time: Tick,
}

impl Shown {
    pub fn of(session: &Session) -> Self {
        Self { epoch: session.script_ui.project_epoch, comp: session.active_comp_id(), time: session.time() }
    }
}

fn comps(project: &Project) -> impl Iterator<Item = (ItemId, &Comp)> {
    project.items.values().filter_map(|item| if let ItemKind::Comp(comp) = &item.kind { Some((item.id, comp.as_ref())) } else { None })
}

fn containing(project: &Project, id: ItemId) -> Vec<ItemId> {
    let holds = |comp: &Comp| comp.layers.iter().any(|layer| matches!(layer.source, LayerSource::Comp { item } if item == id));
    comps(project).filter(|(_, comp)| holds(comp)).map(|(id, _)| id).collect()
}

pub fn main_of(project: &Project, comp: ItemId, preferred: &[ItemId]) -> ItemId {
    let (mut tops, mut seen, mut open) = (Vec::new(), HashSet::from([comp]), vec![comp]);
    while let Some(id) = open.pop() {
        let above = containing(project, id);
        if above.is_empty() {
            tops.push(id);
        }
        open.extend(above.into_iter().filter(|id| seen.insert(*id)));
    }
    let longest = || tops.iter().max_by_key(|id| (project.comp(**id).map(|comp| comp.duration), std::cmp::Reverse(**id)));
    preferred.iter().find(|id| tops.contains(id)).or_else(longest).copied().unwrap_or(comp)
}

pub fn show(session: &mut Session, preferred: &[ItemId], before: Option<Shown>, moved: bool) -> bool {
    let Some(active) = session.active_comp_id() else { return false };
    let main = main_of(&session.project, active, preferred);
    if main == active && !moved {
        return false;
    }
    if main != active {
        session.open_comp(main);
    }
    let Some(before) = before else { return true };
    let length = session.project.comp(main).map_or(Tick::ZERO, |comp| comp.duration);
    let mark = if before.comp == Some(main) && before.time < length { before.time } else { Tick::ZERO };
    if main == active && session.time() == mark {
        return false;
    }
    session.set_time(mark);
    true
}

#[cfg(test)]
#[path = "main_video_tests.rs"]
mod tests;
