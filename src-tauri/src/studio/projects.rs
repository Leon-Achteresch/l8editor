use super::files;
use super::names::{self, first_free};
use super::threads;
use super::types::{Project, ThreadMeta};
use std::path::{Path, PathBuf};

pub const EXTENSION: &str = ".ecproj";
const FOLDER: &str = "L8 Studio";
const LOOSE: &str = "Ohne Projekt";
const NO_PLACE: &str = "Der Ordner für das Video lässt sich nicht anlegen";

pub fn create(places: &[PathBuf], name: &str) -> Result<PathBuf, String> {
    let name = names::project_name(name);
    let mut failure = NO_PLACE.to_string();
    for place in places.iter().filter(|place| place.is_absolute()) {
        let base = place.join(FOLDER);
        match std::fs::create_dir_all(&base).and_then(|()| first_free(&base, &name, "", |path| std::fs::create_dir(path))) {
            Ok(folder) => return Ok(folder.join(format!("{name}{EXTENSION}"))),
            Err(error) => failure = files::explain(NO_PLACE, &error),
        }
    }
    Err(failure)
}

fn name_of(path: &str) -> String {
    let spelled = path.replace('\\', "/");
    let file = spelled.rsplit('/').next().unwrap_or_default();
    file.strip_suffix(EXTENSION).unwrap_or(file).to_string()
}

pub fn list(root: &Path) -> Vec<Project> {
    let mut groups: Vec<(Option<String>, Vec<ThreadMeta>)> = Vec::new();
    for thread in threads::all(root) {
        let key = thread.project.as_deref().map(names::key);
        match groups.iter_mut().find(|(known, _)| *known == key) {
            Some((_, threads)) => threads.push(thread),
            None => groups.push((key, vec![thread])),
        }
    }
    let mut projects: Vec<Project> = groups
        .into_iter()
        .map(|(_, mut threads)| {
            threads.sort_by_key(|thread| std::cmp::Reverse(thread.updated_at));
            let path = threads.first().and_then(|thread| thread.project.clone());
            Project {
                name: path.as_deref().map_or_else(|| LOOSE.to_string(), name_of),
                updated_at: threads.first().map_or(0, |thread| thread.updated_at),
                exists: path.as_deref().is_some_and(|path| Path::new(path).is_file()),
                path,
                threads,
            }
        })
        .collect();
    projects.sort_by_key(|project| std::cmp::Reverse(project.updated_at));
    projects
}
