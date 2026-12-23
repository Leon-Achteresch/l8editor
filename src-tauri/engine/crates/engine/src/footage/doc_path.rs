//! Footage paths stored in a document (the project file, an imported project, the New Project
//! template) reach the file system only through [`resolve`]: a relative path is taken from the
//! document's folder, and only local files, or files on the network share the document itself is
//! on, are followed (see [`stored_path`]).
//!
//! Loading a document resolves its footage paths once (`resolve_footage`): followed paths are
//! replaced by the resolved path, and an item with a refused path is marked missing, so the media
//! layer never reads it. The session then remembers which paths came from which document
//! ([`StoredPaths`]); the footage check, the changed-on-disk scan, Reload Footage, Relink, Edit
//! Original and Reveal in Finder follow a path only through it. Paths the user imports or relinks
//! in this session are followed as given.

use std::collections::{HashMap, HashSet};
use std::fmt;
use std::path::{Path, PathBuf};
use std::sync::Arc;

pub use l8engine_keyframe::stored_path::Refused;
use l8engine_keyframe::{Value, names_network_file, stored_path};
use l8engine_project::{Footage, Item, ItemId, ItemKind, Project};

/// Why a stored path is not followed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NotFollowed {
    /// The path is not a local file, or is not on the project's own share.
    Refused(Refused),
    /// The path is relative and the project has no folder to take it from.
    NoProjectFolder,
}

impl fmt::Display for NotFollowed {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Refused(r) => r.fmt(f),
            Self::NoProjectFolder => f.write_str("the path is relative and the project has not been saved"),
        }
    }
}

impl std::error::Error for NotFollowed {}

/// The file to open for `stored`, a footage path or `file:` URL stored in the project saved at
/// `project` (`None` for a project without a file), or why it is not followed. A relative
/// `project` is taken from the working directory, where it was opened from.
pub fn resolve(stored: &str, project: Option<&str>) -> Result<PathBuf, NotFollowed> {
    let project = project.filter(|p| !p.is_empty()).map(|p| {
        let p = Path::new(p);
        std::path::absolute(p).unwrap_or_else(|_| p.to_path_buf())
    });
    stored_path::resolve_absolute(stored, project.as_deref()).map_err(|why| match why {
        // Resolved, but still relative: it would be taken from the working directory, which the
        // project does not choose. A Windows drive or share path (`C:\x`) stays invalid outside
        // Windows even with a project.
        Refused::Invalid if project.is_none() && stored_path::resolve(stored, None).is_ok_and(|p| cfg!(windows) || !is_windows_rooted(&p)) => {
            NotFollowed::NoProjectFolder
        }
        why => NotFollowed::Refused(why),
    })
}

/// Whether `p` is a Windows drive or share path, which a project cannot make absolute outside Windows.
fn is_windows_rooted(p: &Path) -> bool {
    let s = p.to_string_lossy();
    let b = s.as_bytes();
    (b.len() >= 2 && b[0].is_ascii_alphabetic() && b[1] == b':') || s.starts_with(r"\\") || s.starts_with("//")
}

/// The paths of `f` (its file and every frame of an image sequence) resolved against the document
/// saved at `document`, or why one of them is not followed.
fn footage_paths(f: &Footage, document: Option<&str>, own: &HashSet<String>) -> Result<(String, Vec<String>), (String, NotFollowed)> {
    let one = |q: &String| -> Result<String, (String, NotFollowed)> {
        if q.is_empty() || own.contains(q) {
            return Ok(q.clone());
        }
        resolve(q, document).map(|p| p.to_string_lossy().into_owned()).map_err(|why| (q.clone(), why))
    };
    Ok((one(&f.path)?, f.sequence.iter().map(one).collect::<Result<_, _>>()?))
}

fn footage_of(item: &Item) -> impl Iterator<Item = &Footage> {
    let own = if let ItemKind::Footage(f) = &item.kind { Some(f) } else { None };
    own.into_iter().chain(item.proxy.as_deref().map(|proxy| &proxy.footage))
}

fn paths_of(f: &Footage) -> impl Iterator<Item = &String> {
    std::iter::once(&f.path).chain(&f.sequence).filter(|q| !q.is_empty())
}

fn folder_of(path: &str) -> Option<&str> {
    path.rsplit_once(['/', '\\']).map(|(folder, _)| folder)
}

/// Footage paths that came from a document, with the path of that document (`None`: one without
/// a file). Any other path was chosen in this session and is followed as given.
#[derive(Clone, Debug, Default)]
pub struct StoredPaths(Arc<HashMap<String, Option<String>>>);

impl StoredPaths {
    /// Record the footage paths of `p`, loaded from the document at `document`. A path already
    /// recorded keeps the document it came from first.
    pub(crate) fn add(&mut self, p: &Project, document: Option<&str>) {
        self.add_items(p.items.values(), document, &HashSet::new());
    }

    pub(crate) fn add_items<'a>(&mut self, items: impl Iterator<Item = &'a Item>, document: Option<&str>, own: &HashSet<String>) {
        let map = Arc::make_mut(&mut self.0);
        for q in items.flat_map(footage_of).flat_map(paths_of).filter(|q| !own.contains(*q)) {
            map.entry(q.clone()).or_insert_with(|| document.map(str::to_string));
        }
    }

    /// The user chose the files of `f` in this session (import, relink, Replace Footage): follow
    /// them as given from now on.
    pub(crate) fn allow(&mut self, f: &Footage) {
        if paths_of(f).any(|q| self.0.contains_key(q)) {
            let map = Arc::make_mut(&mut self.0);
            for q in paths_of(f) {
                map.remove(q);
            }
        }
    }

    /// The file to open for footage path `path`.
    pub fn follow(&self, path: &str) -> Result<PathBuf, NotFollowed> {
        match self.0.get(path) {
            Some(document) => resolve(path, document.as_deref()),
            None => Ok(PathBuf::from(path)),
        }
    }

    /// Whether the file at footage path `path` exists. A path that is not followed is not looked
    /// for.
    pub(crate) fn exists(&self, services: &dyn crate::Services, path: &str) -> bool {
        !path.is_empty() && self.follow(path).is_ok_and(|p| p.to_str().is_some_and(|p| services.exists(p)))
    }

    pub(crate) fn read(&self, services: &dyn crate::Services, path: &str) -> std::io::Result<Vec<u8>> {
        let file = self.follow(path).map_err(|why| std::io::Error::other(refusal(path, why)))?;
        services.read_file(&file.to_string_lossy())
    }

    pub(crate) fn is_file(&self, path: &str, other: &str) -> bool {
        self.follow(path).is_ok_and(|file| crate::output_guard::same_file(&file, Path::new(other)))
    }

    pub(crate) fn network_folder(&self, f: &Footage) -> Option<String> {
        paths_of(f).find(|q| self.follow(q) == Err(NotFollowed::Refused(Refused::Network))).and_then(|q| folder_of(q)).map(str::to_string)
    }

    fn allows_with(&self, f: &Footage, folder: &str) -> bool {
        paths_of(f).all(|q| self.follow(q).is_ok() || folder_of(q) == Some(folder))
    }

    /// Whether every file of `f` is followed, or the first that is not and why.
    pub(crate) fn check(&self, f: &Footage) -> Result<(), (String, NotFollowed)> {
        paths_of(f).try_for_each(|q| self.follow(q).map(|_| ()).map_err(|why| (q.clone(), why)))
    }
}

/// Resolve the footage paths stored in `p`, the project saved at `project`: followed paths are
/// replaced by the file they resolve to, and an item with a path that is not followed is marked
/// missing. Returns those items with the refused path and why.
pub(crate) fn resolve_footage(p: &mut Project, project: Option<&str>) -> Vec<(ItemId, String, NotFollowed)> {
    resolve_linked(p, project, &HashSet::new())
}

pub(crate) fn resolve_linked(p: &mut Project, project: Option<&str>, own: &HashSet<String>) -> Vec<(ItemId, String, NotFollowed)> {
    let mut refused = vec![];
    for item in p.items.values_mut() {
        let linked = if let ItemKind::Footage(f) = &mut item.kind { Some(f) } else { None };
        if let Some(proxy) = item.proxy.as_deref_mut() {
            proxy.footage.missing = false;
        }
        for f in linked.into_iter().chain(item.proxy.as_deref_mut().map(|proxy| &mut proxy.footage)) {
            match footage_paths(f, project, own) {
                Ok((path, sequence)) => {
                    f.path = path;
                    f.sequence = sequence;
                }
                Err((path, why)) => {
                    f.missing = true;
                    refused.push((item.id, path, why));
                }
            }
        }
    }
    follow_effect_files(p, project);
    refused
}

fn each_effect_file(p: &Project, mut each: impl FnMut(&str)) {
    for layer in p.comps().flat_map(|(_, comp)| comp.layers.iter()) {
        layer.props.walk("", &mut |_, property| {
            for value in std::iter::once(&property.value).chain(property.keys.iter().map(|key| &key.value)) {
                if let Value::Str(file) = value
                    && names_network_file(file)
                {
                    each(file);
                }
            }
        });
    }
}

fn follow_effect_files(p: &Project, project: Option<&str>) {
    each_effect_file(p, |file| {
        if resolve(file, project).is_ok() {
            l8engine_effects::linked_file::choose(file);
        }
    });
}

pub(crate) fn unread_effect_files(p: &Project) -> Vec<String> {
    let mut unread = std::collections::BTreeSet::new();
    each_effect_file(p, |file| {
        if !l8engine_effects::linked_file::is_followed(file) {
            unread.insert(file.to_string());
        }
    });
    unread.into_iter().collect()
}

/// The message for footage whose stored path is not followed.
pub(crate) fn refusal(stored: &str, why: NotFollowed) -> String {
    format!("the footage file {stored} is not opened: {why}")
}

impl crate::Session {
    /// The file to open for footage path `stored` in this session's project.
    pub fn stored_path(&self, stored: &str) -> Result<PathBuf, NotFollowed> {
        self.stored_paths.follow(stored)
    }

    pub fn allow_media_folder(&mut self, folder: &str) -> crate::Result<serde_json::Value> {
        let stored = &self.stored_paths;
        let meant = |f: &&Footage| stored.network_folder(f).as_deref() == Some(folder) && stored.allows_with(f, folder);
        let found: Vec<(ItemId, Footage)> = self.project.items.values().flat_map(|item| footage_of(item).filter(meant).map(|f| (item.id, f.clone()))).collect();
        for (_, f) in &found {
            self.stored_paths.allow(f);
        }
        let items: Vec<ItemId> = found.into_iter().map(|(id, _)| id).collect();
        let stored = self.stored_paths.clone();
        self.amend(|project| {
            for proxy in project.items.values_mut().filter(|item| items.contains(&item.id)).filter_map(|item| item.proxy.as_deref_mut()) {
                proxy.footage.missing &= stored.check(&proxy.footage).is_err();
            }
        });
        crate::footage_check::start(self, Some(items), true)
    }

    pub(crate) fn choose_effect_file(&mut self, path: &str) {
        if l8engine_effects::linked_file::choose(path) {
            self.layer_cache.clear();
            self.refresh_disk_salt(true);
            self.events.push(crate::Event::PurgeCaches);
        }
    }

    pub(crate) fn chosen_paths(&self) -> HashSet<String> {
        self.project.items.values().flat_map(footage_of).flat_map(paths_of).filter(|q| !self.stored_paths.0.contains_key(*q)).cloned().collect()
    }

    pub(crate) fn adopt_footage(&mut self, p: &mut Project, document: &str, mut own: HashSet<String>) -> Vec<(ItemId, String, NotFollowed)> {
        own.extend(self.chosen_paths());
        let refused = resolve_linked(p, Some(document), &own);
        self.stored_paths.add_items(p.items.values(), Some(document), &own);
        refused
    }
}

#[cfg(test)]
mod tests;
