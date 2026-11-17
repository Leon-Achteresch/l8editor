//! The existing native viewer lock supplies the single React viewer's read-only source.
use l8engine_automation::Backend;
use serde::Serialize;

#[derive(Serialize)]
pub(super) struct ViewerPin {
    pub comp: u64,
    pub name: String,
    pub time: f64,
}

pub(super) fn current(backend: &mut Backend) -> Option<ViewerPin> {
    let session = backend.session()?;
    let locked = session.state.locked_viewer?;
    let Some(item) = session
        .project
        .item(locked.comp)
        .filter(|_| session.project.comp(locked.comp).is_some())
    else {
        // Deleting the source releases the lock even if undo later restores the same id.
        session.state.locked_viewer = None;
        return None;
    };
    Some(ViewerPin {
        comp: locked.comp.0,
        name: item.name.clone(),
        time: session.time_of(locked.comp).seconds(),
    })
}
