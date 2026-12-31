use super::head;
use super::package::{File, MAIN, check_size, folder_name, is_safe, is_text, readable};
use super::source::Wanted;
use crate::feedback::issues::{LIMITED, OFFLINE};
use crate::studio::crew::join;
use crate::studio::net::{LEFT, Trouble, address, body, client, get};
use reqwest::Client;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

const API: &str = "https://api.github.com";
const RAW: &str = "https://raw.githubusercontent.com";
const MOST_LIST_BYTES: usize = 12 * 1024 * 1024;
const MOST_HEAD_BYTES: u64 = 256 * 1024;
const AT_ONCE: usize = 8;
const MOST_CHOICES: usize = 100;
const MOST_KNOWN: usize = 4;
const KNOWN_FOR: Duration = Duration::from_secs(300);
const VERSION: (&str, &str) = ("x-github-api-version", "2026-03-10");
const JSON: &str = "application/vnd.github+json";
const COMMIT_ONLY: &str = "application/vnd.github.sha";
const COMMIT_CHARS: usize = 40;
const PLAIN_FILE: [&str; 2] = ["100644", "100755"];
const LICENSES: [&str; 5] = ["license", "license.txt", "license.md", "licence", "copying"];
const NOT_FOUND: &str = "Diesen Link gibt es auf GitHub nicht, oder er ist privat.";
const TOO_MANY: &str = "Das Repository ist zu groß zum Durchsuchen. Nimm den Link zum Ordner des Skills.";
const NO_SKILL: &str = "Dort liegt kein Skill. Ein Skill ist ein Ordner mit einer Datei SKILL.md.";
const TOO_BIG: &str = "Eine Datei ist größer als angekündigt. Es wurde nichts übernommen.";

type Known = Vec<(String, Instant, Arc<Repo>)>;

pub struct GitHub {
    pub api: String,
    pub raw: String,
    known: Mutex<Known>,
}

impl Default for GitHub {
    fn default() -> Self {
        Self::at(API, RAW)
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Choice {
    pub name: String,
    pub description: Option<String>,
    pub folder: String,
    pub source: String,
}

pub struct Loaded {
    pub files: Vec<File>,
    pub skipped: Vec<String>,
    pub commit: String,
    pub license: Option<String>,
    pub url: String,
}

pub enum Found {
    Skill(Box<Loaded>),
    Choices(Vec<Choice>, usize),
}

#[derive(Clone)]
struct Entry {
    path: String,
    sha: String,
    bytes: u64,
    plain: bool,
}

struct Repo {
    owner: String,
    name: String,
    reference: String,
    commit: String,
    license: Option<String>,
    entries: Vec<Entry>,
    part: Option<String>,
}

fn told(trouble: Trouble) -> String {
    match trouble {
        Trouble::Left => LEFT,
        Trouble::TooBig => TOO_BIG,
        Trouble::Status(403 | 429) => LIMITED,
        Trouble::Status(404 | 409 | 422) => NOT_FOUND,
        Trouble::Offline | Trouble::Status(_) => OFFLINE,
    }
    .into()
}

fn entry(value: &Value, above: &str) -> Option<Entry> {
    let plain = value["mode"].as_str().is_some_and(|mode| PLAIN_FILE.contains(&mode));
    Some(Entry { path: format!("{above}{}", value["path"].as_str()?), sha: value["sha"].as_str()?.to_string(), bytes: value["size"].as_u64().unwrap_or(u64::MAX), plain })
}

fn entries(tree: &Value, above: &str) -> Result<Vec<Entry>, String> {
    let list = tree["tree"].as_array().ok_or(OFFLINE)?;
    Ok(list.iter().filter(|value| value["type"] == "blob").filter_map(|value| entry(value, above)).collect())
}

fn is_hidden(folder: &str) -> bool {
    folder.split('/').any(|part| part.starts_with('.'))
}

fn last(folder: &str) -> &str {
    folder.rsplit('/').next().unwrap_or(folder)
}

impl Repo {
    fn covers(&self, wanted: &Wanted) -> bool {
        let Some(part) = &self.part else { return true };
        matches!(wanted, Wanted::Folder(path) if path == part || path.starts_with(&format!("{part}/")))
    }

    fn skills(&self) -> Vec<(&str, &Entry)> {
        let main = self.entries.iter().filter(|entry| entry.plain);
        main.filter_map(|entry| if entry.path == MAIN { Some(("", entry)) } else { Some((entry.path.strip_suffix(MAIN)?.strip_suffix('/')?, entry)) }).collect()
    }

    fn link(&self, folder: &str) -> String {
        let (kind, path) = if folder.is_empty() { ("blob", MAIN) } else { ("tree", folder) };
        let parts: Vec<&str> = [self.owner.as_str(), &self.name, kind, &self.reference].into_iter().chain(path.split('/')).collect();
        address("https://github.com", &parts).map(|url| url.to_string()).unwrap_or_default()
    }

    fn title(&self, folder: &str) -> String {
        if folder.is_empty() { self.name.clone() } else { last(folder).to_string() }
    }

    fn chosen(&self, wanted: &Wanted) -> Option<&str> {
        let skills = self.skills();
        match wanted {
            Wanted::Folder(path) => skills.iter().find(|(folder, _)| folder == path),
            Wanted::Named(name) => skills.iter().filter(|(folder, _)| last(folder).eq_ignore_ascii_case(name)).min_by_key(|(folder, _)| (is_hidden(folder), folder.len())),
            Wanted::Any => skills.first().filter(|_| skills.len() == 1),
        }
        .map(|(folder, _)| *folder)
    }

    fn offered(&self, wanted: &Wanted) -> Vec<(&str, &Entry)> {
        let below = |folder: &str| if let Wanted::Folder(path) = wanted { path.is_empty() || folder.starts_with(&format!("{path}/")) } else { true };
        let mut skills: Vec<_> = self.skills().into_iter().filter(|(folder, _)| below(folder)).collect();
        skills.sort_by_key(|(folder, _)| (is_hidden(folder), folder.len(), folder.to_string()));
        let mut seen = HashSet::new();
        skills.retain(|(_, entry)| seen.insert(entry.sha.as_str()));
        skills.sort_by_key(|(folder, _)| (last(folder).to_lowercase(), folder.len()));
        skills
    }
}

impl GitHub {
    pub fn at(api: &str, raw: &str) -> Self {
        Self { api: api.into(), raw: raw.into(), known: Mutex::default() }
    }

    pub fn client(&self) -> Result<Client, Trouble> {
        client(&[&self.api, &self.raw])
    }

    pub async fn fetch(&self, client: &Client, base: &str, (parts, query): (&[&str], &[(&str, &str)]), accept: &str, most: usize) -> Result<Vec<u8>, Trouble> {
        let mut url = address(base, parts).ok_or(Trouble::Offline)?;
        if !query.is_empty() {
            url.query_pairs_mut().extend_pairs(query);
        }
        body(get(client, url, &[("accept", accept), VERSION]).await?, most).await
    }

    pub async fn json(&self, client: &Client, parts: &[&str], query: &[(&str, &str)]) -> Result<Value, Trouble> {
        let bytes = self.fetch(client, &self.api, (parts, query), JSON, MOST_LIST_BYTES).await?;
        serde_json::from_slice(&bytes).map_err(|_| Trouble::Offline)
    }

    async fn tree(&self, client: &Client, (owner, repo): (&str, &str), sha: &str, whole: bool) -> Result<Value, Trouble> {
        self.json(client, &["repos", owner, repo, "git", "trees", sha], if whole { &[("recursive", "1")] } else { &[] }).await
    }

    async fn entries(&self, client: &Client, place: (&str, &str), commit: &str, wanted: &Wanted) -> Result<(Vec<Entry>, Option<String>), String> {
        match self.tree(client, place, commit, true).await {
            Ok(tree) if tree["truncated"] != true => return Ok((entries(&tree, "")?, None)),
            Ok(_) | Err(Trouble::TooBig) => {}
            Err(trouble) => return Err(told(trouble)),
        }
        let Wanted::Folder(path) = wanted else { return Err(TOO_MANY.into()) };
        let mut sha = commit.to_string();
        for part in path.split('/').filter(|part| !part.is_empty()) {
            let level = self.tree(client, place, &sha, false).await.map_err(told)?;
            let below = level["tree"].as_array().into_iter().flatten().find(|entry| entry["type"] == "tree" && entry["path"] == *part);
            sha = below.and_then(|entry| entry["sha"].as_str()).ok_or(NOT_FOUND)?.to_string();
        }
        let tree = self.tree(client, place, &sha, true).await.map_err(told)?;
        if path.is_empty() || tree["truncated"] == true { Err(TOO_MANY.into()) } else { Ok((entries(&tree, &format!("{path}/"))?, Some(path.clone()))) }
    }

    async fn read(&self, client: &Client, (owner, name): (&str, &str), reference: Option<&str>, wanted: &Wanted) -> Result<Repo, String> {
        let about = self.json(client, &["repos", owner, name], &[]).await.map_err(told)?;
        let reference = reference.or_else(|| about["default_branch"].as_str()).ok_or(OFFLINE)?.to_string();
        let commit = self.fetch(client, &self.api, (&["repos", owner, name, "commits", &reference], &[]), COMMIT_ONLY, COMMIT_CHARS + 1).await.map_err(told)?;
        let commit = String::from_utf8(commit).ok().map(|commit| commit.trim().to_string()).filter(|commit| commit.len() == COMMIT_CHARS && commit.bytes().all(|byte| byte.is_ascii_hexdigit())).ok_or(OFFLINE)?;
        let (entries, part) = self.entries(client, (owner, name), &commit, wanted).await?;
        Ok(Repo { owner: owner.into(), name: name.into(), reference, commit, license: license(&about["license"]), entries, part })
    }

    async fn repo(&self, client: &Client, place: (&str, &str), reference: Option<&str>, wanted: &Wanted, is_update: bool) -> Result<Arc<Repo>, String> {
        let key = format!("{}/{}/{}", place.0, place.1, reference.unwrap_or_default()).to_lowercase();
        let known = |known: &Known| known.iter().find(|(name, since, _)| *name == key && since.elapsed() < KNOWN_FOR).map(|(.., repo)| repo.clone());
        if let Some(repo) = known(&self.known.lock().unwrap_or_else(PoisonError::into_inner)).filter(|repo| !is_update && repo.covers(wanted)) {
            return Ok(repo);
        }
        let repo = Arc::new(self.read(client, place, reference, wanted).await?);
        let mut known = self.known.lock().unwrap_or_else(PoisonError::into_inner);
        let named = format!("{}/{}/{}", place.0, place.1, repo.reference).to_lowercase();
        known.retain(|(name, ..)| *name != key && *name != named);
        known.extend([key, named].map(|key| (key, Instant::now(), repo.clone())));
        let old = known.len().saturating_sub(2 * MOST_KNOWN);
        known.drain(..old);
        Ok(repo)
    }

    async fn text(&self, client: &Client, repo: &Repo, path: &str, entry: &Entry) -> Result<File, String> {
        let parts: Vec<&str> = [repo.owner.as_str(), &repo.name, &repo.commit].into_iter().chain(entry.path.split('/')).collect();
        readable(path, self.fetch(client, &self.raw, (&parts, &[]), "*/*", entry.bytes as usize).await.map_err(told)?)
    }

    async fn choices(&self, client: &Client, repo: &Repo, wanted: &Wanted) -> (Vec<Choice>, usize) {
        let offered = repo.offered(wanted);
        let more = offered.len().saturating_sub(MOST_CHOICES);
        let mut choices = Vec::new();
        for group in offered[..offered.len() - more].chunks(AT_ONCE) {
            let work = group.iter().map(|(folder, entry)| {
                Box::pin(async move {
                    let text = if entry.bytes > MOST_HEAD_BYTES { None } else { self.text(client, repo, MAIN, entry).await.ok() };
                    let choice = |name, description| Choice { name, description, folder: folder.to_string(), source: repo.link(folder) };
                    match text.map(|file| head::read(&file.text)) {
                        Some(Some(head)) => Some(choice(head.name, Some(head.description))),
                        Some(None) => None,
                        None => Some(choice(repo.title(folder), None)),
                    }
                }) as join::Work<'_, Option<Choice>>
            });
            choices.extend(join::all(work.collect()).await.into_iter().flatten());
        }
        (choices, more)
    }

    pub async fn load(&self, place: (&str, &str), reference: Option<&str>, wanted: &Wanted, is_update: bool) -> Result<Found, String> {
        let client = self.client().map_err(told)?;
        let repo = self.repo(&client, place, reference, wanted, is_update).await?;
        if let Some(folder) = repo.chosen(wanted) {
            return self.skill(&client, &repo, folder).await;
        }
        let (choices, more) = self.choices(&client, &repo, wanted).await;
        let named = if let Wanted::Named(name) = wanted { folder_name(name).ok() } else { None };
        let same = named.and_then(|name| choices.iter().find(|choice| folder_name(&choice.name).is_ok_and(|own| own == name)));
        match same {
            Some(choice) => self.skill(&client, &repo, &choice.folder).await,
            None if choices.is_empty() => Err(NO_SKILL.into()),
            None => Ok(Found::Choices(choices, more)),
        }
    }

    async fn skill(&self, client: &Client, repo: &Repo, folder: &str) -> Result<Found, String> {
        let start = if folder.is_empty() { String::new() } else { format!("{folder}/") };
        let others: Vec<String> = repo.skills().into_iter().filter(|(other, _)| *other != folder && other.starts_with(&start)).map(|(other, _)| format!("{other}/")).collect();
        let own = repo.entries.iter().filter(|entry| !others.iter().any(|other| entry.path.starts_with(other)));
        let inside: Vec<(&str, &Entry)> = own.filter_map(|entry| Some((entry.path.strip_prefix(&start)?, entry))).collect();
        let (texts, others): (Vec<_>, Vec<_>) = inside.into_iter().partition(|(path, entry)| entry.plain && is_text(path) && is_safe(path) && *path != super::package::NOTES);
        check_size(texts.len(), texts.iter().map(|(_, entry)| entry.bytes).fold(0, u64::saturating_add))?;
        let mut files = Vec::new();
        for group in texts.chunks(AT_ONCE) {
            let work = group.iter().map(|(path, entry)| Box::pin(self.text(client, repo, path, entry)) as join::Work<'_, Result<File, String>>);
            files.extend(join::all(work.collect()).await.into_iter().collect::<Result<Vec<_>, _>>()?);
        }
        let has_license = |place: &str| repo.entries.iter().any(|entry| entry.path.strip_prefix(place).is_some_and(|name| LICENSES.contains(&name.to_lowercase().as_str())));
        let license = repo.license.clone().or_else(|| (has_license(&start) || has_license("")).then(|| "Eigene Lizenz, siehe Repository".to_string()));
        let skipped = others.into_iter().map(|(path, _)| path.escape_debug().to_string()).take(MOST_CHOICES).collect();
        Ok(Found::Skill(Box::new(Loaded { files, skipped, commit: repo.commit.clone(), license, url: repo.link(folder) })))
    }
}

pub fn license(value: &Value) -> Option<String> {
    value["spdx_id"].as_str().filter(|name| !matches!(*name, "NOASSERTION" | "")).map(str::to_string)
}
