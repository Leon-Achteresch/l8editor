use std::sync::{Arc, Weak};

use l8engine_project::Project;
use l8engine_project::limits::{MAX_OBJECTS, copied_objects};

use super::History;
use crate::agents::is_agent;

const KEPT_STEPS: usize = 3;

#[cfg(test)]
thread_local! {
    pub(crate) static MOST: std::cell::Cell<usize> = const { std::cell::Cell::new(MAX_OBJECTS) };
}

fn most_objects() -> usize {
    #[cfg(test)]
    return MOST.get();
    #[cfg(not(test))]
    MAX_OBJECTS
}

#[derive(Clone)]
pub(crate) struct StepSize {
    state: Weak<Project>,
    next: Weak<Project>,
    objects: usize,
}

fn known_size(sizes: &mut Vec<StepSize>, state: &Arc<Project>, next: &Arc<Project>) -> usize {
    let is = |known: &Weak<Project>, project: &Arc<Project>| std::ptr::eq(known.as_ptr(), Arc::as_ptr(project));
    if let Some(known) = sizes.iter().find(|size| is(&size.state, state) && is(&size.next, next)) {
        return known.objects;
    }
    let objects = copied_objects(state, next);
    sizes.push(StepSize { state: Arc::downgrade(state), next: Arc::downgrade(next), objects });
    objects
}

impl History {
    pub(crate) fn limit_memory(&mut self, current: &Arc<Project>) {
        self.hold(current, most_objects());
    }

    pub(crate) fn objects(&mut self, current: &Arc<Project>) -> usize {
        self.sizes.retain(|size| size.state.strong_count() > 0 && size.next.strong_count() > 0);
        let sizes = &mut self.sizes;
        let newest = self.undo.last().map_or(0, |(_, state)| copied_objects(state, current));
        let line = self.undo.iter().zip(self.undo.iter().skip(1)).map(|((_, state), (_, next))| known_size(sizes, state, next)).sum::<usize>();
        let branches = self.branches.iter().map(|branch| {
            let states = branch.steps.iter().map(|(_, state)| state);
            let steps = states.clone().zip(std::iter::once(&branch.parent).chain(states));
            steps.map(|(state, before)| known_size(sizes, state, before)).sum::<usize>()
        });
        let branches = branches.sum::<usize>();
        let single = self.trail.as_deref_mut().map_or(0, |trail| trail.objects(current));
        newest + line + branches + single
    }

    fn hold(&mut self, current: &Arc<Project>, most: usize) {
        while self.objects(current) > most {
            if self.trail.take().is_some() || self.join_agent_steps() {
                continue;
            }
            if !self.branches.is_empty() {
                self.branches.remove(0);
                self.prune(current);
            } else if self.undo.iter().skip(1).filter(|(label, _)| !is_agent(label)).count() >= KEPT_STEPS {
                self.undo.remove(0);
            } else {
                break;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::Session;

    fn edited(steps: usize, layer: &str) -> Session {
        let mut s = Session::default();
        s.execute("comp.new", json!({"width": 16, "height": 16, "duration": 1})).unwrap();
        s.execute("layer.newText", json!({"text": "x".repeat(256_000), "name": "large"})).unwrap();
        s.execute("layer.newNull", json!({"name": "small"})).unwrap();
        s.history.clear();
        rename(&mut s, layer, 0..steps);
        s
    }

    fn rename(s: &mut Session, layer: &str, steps: std::ops::Range<usize>) {
        let id = s.active_comp().unwrap().layers.iter().find(|entry| entry.name.starts_with(layer)).unwrap().id.0;
        for step in steps {
            s.execute("layer.rename", json!({"layer": id, "name": format!("{layer} {step}")})).unwrap();
        }
    }

    #[test]
    fn steps_that_share_the_large_layer_stay_and_copies_of_it_are_limited() {
        for (layer, kept) in [("small", 12), ("large", 5)] {
            let mut s = edited(12, layer);
            let current = s.project.clone();
            s.history.hold(&current, 5_900);
            assert_eq!(s.history.undo.len(), kept, "{layer}");
            for _ in 0..kept {
                assert!(s.undo());
            }
            assert!(!s.undo());
            let oldest = 11usize.checked_sub(kept).map_or(layer.to_string(), |step| format!("{layer} {step}"));
            assert!(s.active_comp().unwrap().layers.iter().any(|entry| entry.name == oldest), "{oldest}");
        }
    }

    #[test]
    fn the_last_steps_stay_however_large_they_are() {
        let mut s = edited(12, "large");
        let current = s.project.clone();
        s.history.hold(&current, 0);
        assert_eq!(s.history.undo.len(), KEPT_STEPS);
    }

    #[test]
    fn undone_branches_go_before_the_newest_steps_and_the_newest_branch_goes_last() {
        let mut s = edited(2, "large");
        for start in [10, 20, 30] {
            assert!(s.undo());
            rename(&mut s, "large", start..start + 1);
        }
        assert_eq!((s.history.undo.len(), s.history.branches.len()), (2, 3));
        let newest = s.history.branches[2].steps[0].1.clone();
        let current = s.project.clone();
        s.history.hold(&current, 3_900);
        assert_eq!((s.history.undo.len(), s.history.branches.len()), (2, 1));
        assert!(Arc::ptr_eq(&s.history.branches[0].steps[0].1, &newest));
        assert_eq!(s.history_tree().len(), 4);
    }
}
