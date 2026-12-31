pub mod commands;
mod find;
mod folder;
mod github;
mod head;
mod hidden;
pub mod package;
mod source;
pub mod store;
pub mod tool;

use super::files::new_id;
use find::Online;
use github::{Choice, Found, GitHub};
use package::{File, Package};
use serde::Serialize;
use source::Source;
use std::path::Path;
use std::sync::{Mutex, PoisonError};
use std::time::Instant;
use store::{Notes, Skill};

const MOST_PREVIEWS: usize = 8;
const FORGOTTEN: &str = "Diese Vorschau ist abgelaufen. Öffne den Skill noch einmal.";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ChangeKind {
    New,
    Changed,
    Removed,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Change {
    pub path: String,
    pub kind: ChangeKind,
    pub before: Option<String>,
    pub after: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Preview {
    pub id: String,
    pub name: String,
    pub description: String,
    pub url: String,
    pub commit: Option<String>,
    pub license: Option<String>,
    pub files: Vec<File>,
    pub skipped: Vec<String>,
    pub installed: bool,
    pub changes: Vec<Change>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Looked {
    pub skill: Option<Preview>,
    pub choices: Vec<Choice>,
    pub more: usize,
}

struct Offer {
    id: String,
    package: Package,
    notes: Notes,
}

#[derive(Default)]
pub struct Shelf {
    github: GitHub,
    found: Mutex<Vec<(String, Instant, Online)>>,
    offers: Mutex<Vec<Offer>>,
}

fn changes(before: &[File], after: &[File]) -> Vec<Change> {
    let text = |files: &[File], path: &str| files.iter().find(|file| file.path == path).map(|file| file.text.clone());
    let mut paths: Vec<&String> = before.iter().chain(after).map(|file| &file.path).collect();
    paths.sort();
    paths.dedup();
    let each = paths.into_iter().filter_map(|path| {
        let (before, after) = (text(before, path), text(after, path));
        let kind = match (&before, &after) {
            (Some(before), Some(after)) if before == after => return None,
            (Some(_), Some(_)) => ChangeKind::Changed,
            (None, _) => ChangeKind::New,
            (_, None) => ChangeKind::Removed,
        };
        Some(Change { path: path.clone(), kind, before, after })
    });
    each.collect()
}

impl Shelf {
    async fn load(&self, link: &str, is_update: bool) -> Result<Result<(Package, Notes, Vec<String>), (Vec<Choice>, usize)>, String> {
        match source::read(link)? {
            Source::Local(place) => {
                let url = place.to_string_lossy().into_owned();
                let walked = tauri::async_runtime::spawn_blocking(move || folder::read(&place)).await.map_err(|_| FORGOTTEN.to_string())??;
                let package = Package::new(walked.files)?;
                let license = package.head.license.clone();
                Ok(Ok((package, Notes { url, license, ..Notes::default() }, walked.skipped)))
            }
            Source::Remote { owner, repo, reference, wanted } => match self.github.load((&owner, &repo), reference.as_deref(), &wanted, is_update).await? {
                Found::Choices(choices, more) => Ok(Err((choices, more))),
                Found::Skill(loaded) => {
                    let package = Package::new(loaded.files)?;
                    let license = package.head.license.clone().or(loaded.license);
                    Ok(Ok((package, Notes { url: loaded.url, commit: Some(loaded.commit), license, ..Notes::default() }, loaded.skipped)))
                }
            },
        }
    }

    fn offer(&self, studio: &Path, package: Package, notes: Notes, skipped: Vec<String>) -> Result<Preview, String> {
        let known = store::files(studio, &package.name).ok();
        let preview = Preview {
            id: new_id()?,
            name: package.name.clone(),
            description: package.head.description.clone(),
            url: notes.url.clone(),
            commit: notes.commit.clone(),
            license: notes.license.clone(),
            files: package.files.clone(),
            skipped,
            installed: known.is_some(),
            changes: known.map(|known| changes(&known, &package.files)).unwrap_or_default(),
        };
        let mut offers = self.offers.lock().unwrap_or_else(PoisonError::into_inner);
        offers.push(Offer { id: preview.id.clone(), package, notes });
        let old = offers.len().saturating_sub(MOST_PREVIEWS);
        offers.drain(..old);
        Ok(preview)
    }

    pub async fn preview(&self, studio: &Path, link: &str) -> Result<Looked, String> {
        match self.load(link, false).await? {
            Ok((package, notes, skipped)) => Ok(Looked { skill: Some(self.offer(studio, package, notes, skipped)?), ..Looked::default() }),
            Err((choices, more)) => Ok(Looked { skill: None, choices, more }),
        }
    }

    pub async fn update(&self, studio: &Path, name: &str) -> Result<Preview, String> {
        let known = store::of(studio, name)?;
        let Ok((mut package, notes, skipped)) = self.load(&known.notes.url, true).await? else { return Err(store::GONE.into()) };
        package.name = known.name;
        self.offer(studio, package, notes, skipped)
    }

    pub fn add(&self, studio: &Path, id: &str) -> Result<Skill, String> {
        let mut offers = self.offers.lock().unwrap_or_else(PoisonError::into_inner);
        let place = offers.iter().position(|offer| offer.id == id).ok_or(FORGOTTEN)?;
        let skill = store::add(studio, &offers[place].package, &offers[place].notes)?;
        offers.remove(place);
        Ok(skill)
    }
}

#[cfg(test)]
mod tests;
