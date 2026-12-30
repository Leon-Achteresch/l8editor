use super::package::{File, MAIN, check_size, is_safe, is_text, readable};
use super::source::Wanted;
use crate::feedback::issues::{LIMITED, OFFLINE};
use crate::studio::crew::join;
use crate::studio::net::{LEFT, Trouble, address, body, client, get};
use reqwest::Client;
use serde::Serialize;
use serde_json::Value;

const API: &str = "https://api.github.com";
const RAW: &str = "https://raw.githubusercontent.com";
const MOST_LIST_BYTES: usize = 12 * 1024 * 1024;
const AT_ONCE: usize = 8;
const MOST_CHOICES: usize = 100;
const JSON: &str = "application/vnd.github+json";
const COMMIT_ONLY: &str = "application/vnd.github.sha";
const COMMIT_CHARS: usize = 40;
const PLAIN_FILE: [&str; 2] = ["100644", "100755"];
const LICENSES: [&str; 5] = ["license", "license.txt", "license.md", "licence", "copying"];
const NOT_FOUND: &str = "Diesen Link gibt es auf GitHub nicht, oder er ist privat.";
const TOO_MANY: &str = "Das Repository ist zu groß zum Durchsuchen.";
const NO_SKILL: &str = "Dort liegt kein Skill. Ein Skill ist ein Ordner mit einer Datei SKILL.md.";
const TOO_BIG: &str = "Eine Datei ist größer als angekündigt. Es wurde nichts übernommen.";

#[derive(Clone)]
pub struct Hosts {
    pub api: String,
    pub raw: String,
}

impl Default for Hosts {
    fn default() -> Self {
        Self { api: API.into(), raw: RAW.into() }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Choice {
    pub name: String,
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
    Choices(Vec<Choice>),
}

struct Entry {
    path: String,
    bytes: u64,
    plain: bool,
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

async fn load_from(client: &Client, base: &str, (parts, query): (&[&str], Option<&str>), accept: &str, most: usize) -> Result<Vec<u8>, String> {
    let mut url = address(base, parts).ok_or(OFFLINE)?;
    url.set_query(query);
    let response = get(client, url, accept).await.map_err(told)?;
    body(response, most).await.map_err(told)
}

async fn json(client: &Client, hosts: &Hosts, parts: &[&str], query: Option<&str>) -> Result<Value, String> {
    let bytes = load_from(client, &hosts.api, (parts, query), JSON, MOST_LIST_BYTES).await.map_err(|error| if error == TOO_BIG { TOO_MANY.into() } else { error })?;
    serde_json::from_slice(&bytes).map_err(|_| OFFLINE.into())
}

fn entries(tree: &Value) -> Result<Vec<Entry>, String> {
    if tree["truncated"] == true {
        return Err(TOO_MANY.into());
    }
    let list = tree["tree"].as_array().ok_or(OFFLINE)?;
    let files = list.iter().filter(|entry| entry["type"] == "blob").filter_map(|entry| {
        let plain = entry["mode"].as_str().is_some_and(|mode| PLAIN_FILE.contains(&mode));
        Some(Entry { path: entry["path"].as_str()?.to_string(), bytes: entry["size"].as_u64().unwrap_or(u64::MAX), plain })
    });
    Ok(files.collect())
}

fn folders(entries: &[Entry]) -> Vec<&str> {
    let main = entries.iter().filter(|entry| entry.plain).filter_map(|entry| if entry.path == MAIN { Some("") } else { entry.path.strip_suffix(MAIN)?.strip_suffix('/') });
    main.collect()
}

fn last(folder: &str) -> &str {
    folder.rsplit('/').next().unwrap_or(folder)
}

fn link(owner: &str, repo: &str, reference: &str, folder: &str) -> String {
    let parts: Vec<&str> = [owner, repo, "tree", reference].into_iter().chain(folder.split('/').filter(|part| !part.is_empty())).collect();
    address("https://github.com", &parts).map(|url| url.to_string()).unwrap_or_default()
}

fn choose<'a>(folders: &[&'a str], wanted: &Wanted) -> Option<&'a str> {
    match (wanted, folders) {
        (Wanted::Folder(path), _) => folders.iter().find(|folder| *folder == path).copied(),
        (Wanted::Named(name), _) => folders.iter().find(|folder| last(folder).eq_ignore_ascii_case(name)).copied(),
        (Wanted::Any, [only]) => Some(only),
        (Wanted::Any, _) => None,
    }
}

pub async fn load(hosts: &Hosts, (owner, repo): (&str, &str), reference: Option<&str>, wanted: &Wanted) -> Result<Found, String> {
    let client = client(&[&hosts.api, &hosts.raw]).map_err(told)?;
    let about = json(&client, hosts, &["repos", owner, repo], None).await?;
    let reference = reference.or_else(|| about["default_branch"].as_str()).ok_or(OFFLINE)?.to_string();
    let commit = load_from(&client, &hosts.api, (&["repos", owner, repo, "commits", &reference], None), COMMIT_ONLY, COMMIT_CHARS + 1).await?;
    let commit = String::from_utf8(commit).ok().map(|commit| commit.trim().to_string()).filter(|commit| commit.len() == COMMIT_CHARS && commit.bytes().all(|byte| byte.is_ascii_hexdigit())).ok_or(OFFLINE)?;
    let entries = entries(&json(&client, hosts, &["repos", owner, repo, "git", "trees", &commit], Some("recursive=1")).await?)?;
    let folders = folders(&entries);
    if folders.is_empty() {
        return Err(NO_SKILL.into());
    }
    let Some(folder) = choose(&folders, wanted) else {
        let below = |folder: &&&str| if let Wanted::Folder(path) = wanted { path.is_empty() || folder.starts_with(&format!("{path}/")) } else { true };
        let choices: Vec<Choice> = folders.iter().filter(below).take(MOST_CHOICES).map(|folder| Choice { name: if folder.is_empty() { repo.to_string() } else { last(folder).to_string() }, source: link(owner, repo, &reference, folder) }).collect();
        return if choices.is_empty() { Err(NO_SKILL.into()) } else { Ok(Found::Choices(choices)) };
    };
    let start = if folder.is_empty() { String::new() } else { format!("{folder}/") };
    let nested = |path: &str| folders.iter().any(|other| *other != folder && !other.is_empty() && path.starts_with(&format!("{other}/")) && other.starts_with(&start));
    let inside: Vec<(&str, &Entry)> = entries.iter().filter(|entry| !nested(&entry.path)).filter_map(|entry| Some((entry.path.strip_prefix(&start)?, entry))).collect();
    let (texts, others): (Vec<_>, Vec<_>) = inside.into_iter().partition(|(path, entry)| entry.plain && is_text(path) && is_safe(path) && *path != super::package::NOTES);
    check_size(texts.len(), texts.iter().map(|(_, entry)| entry.bytes).fold(0, u64::saturating_add))?;
    let mut files = Vec::new();
    for group in texts.chunks(AT_ONCE) {
        let work = group.iter().map(|(path, entry)| {
            let parts: Vec<&str> = [owner, repo, commit.as_str()].into_iter().chain(entry.path.split('/')).collect();
            let client = &client;
            Box::pin(async move { readable(path, load_from(client, &hosts.raw, (&parts, None), "*/*", entry.bytes as usize).await?) }) as join::Work<'_, Result<File, String>>
        });
        files.extend(join::all(work.collect()).await.into_iter().collect::<Result<Vec<_>, _>>()?);
    }
    let has_license = |place: &str| entries.iter().any(|entry| entry.path.strip_prefix(place).is_some_and(|name| LICENSES.contains(&name.to_lowercase().as_str())));
    let known = about["license"]["spdx_id"].as_str().filter(|name| !matches!(*name, "NOASSERTION" | "")).map(str::to_string);
    let license = known.or_else(|| (has_license(&start) || has_license("")).then(|| "Eigene Lizenz, siehe Repository".to_string()));
    let skipped = others.into_iter().map(|(path, _)| path.escape_debug().to_string()).take(MOST_CHOICES).collect();
    Ok(Found::Skill(Box::new(Loaded { files, skipped, commit, license, url: link(owner, repo, &reference, folder) })))
}
