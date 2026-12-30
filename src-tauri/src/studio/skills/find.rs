use super::Shelf;
use super::github::license;
use super::head::visible;
use super::source::is_remote;
use crate::feedback::issues::OFFLINE;
use crate::studio::crew::join;
use crate::studio::net::{LEFT, Trouble};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::sync::PoisonError;
use std::time::{Duration, Instant};

const TOPICS: [&str; 3] = ["agent-skills", "claude-skills", "claude-code-skills"];
const OPERATORS: [&str; 3] = ["AND", "OR", "NOT"];
const MOST_FOUND: usize = 30;
const PER_TOPIC: &str = "30";
const MOST_WORDS: usize = 8;
const MOST_CHARS: usize = 100;
const MOST_DESCRIPTION: usize = 300;
const MOST_KNOWN: usize = 8;
const KNOWN_FOR: Duration = Duration::from_secs(600);
const DATE_CHARS: usize = 10;
const NO_WORDS: &str = "Schreib erst, wonach du suchst.";
const NOTHING: &str = "Nichts gefunden. Englische Wörter finden mehr, zum Beispiel subtitles statt Untertitel.";
const PARTLY: &str = "GitHub hat nur einen Teil geliefert. Fehlt etwas, such in einer Minute noch einmal.";
const BUSY: &str = "GitHub erlaubt ohne Anmeldung nur wenige Suchen je Minute. Versuch es in einer Minute noch einmal.";
const NOT_UNDERSTOOD: &str = "Damit kann GitHub nichts anfangen. Such mit anderen Wörtern.";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Repository {
    pub repository: String,
    pub description: String,
    pub stars: u64,
    pub license: Option<String>,
    pub updated: String,
    pub url: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Online {
    pub repositories: Vec<Repository>,
    pub message: Option<String>,
}

fn told(trouble: &Trouble) -> &'static str {
    match trouble {
        Trouble::Left => LEFT,
        Trouble::Status(403 | 429) => BUSY,
        Trouble::Status(422) => NOT_UNDERSTOOD,
        _ => OFFLINE,
    }
}

fn plain(text: &str) -> String {
    let word = |word: &str| {
        let letters: String = word.chars().filter(|letter| letter.is_alphanumeric() || matches!(letter, '-' | '_' | '.' | '+' | '#')).collect();
        let letters = letters.trim_start_matches('-');
        if OPERATORS.contains(&letters) { letters.to_lowercase() } else { letters.to_string() }
    };
    let words: Vec<String> = text.split(|letter: char| letter.is_whitespace() || letter == ':').map(word).filter(|word| !word.is_empty()).take(MOST_WORDS).collect();
    words.join(" ").chars().take(MOST_CHARS).collect::<String>().trim().to_string()
}

fn repository(item: &Value) -> Option<Repository> {
    let name = item["full_name"].as_str()?;
    let url = format!("https://github.com/{name}");
    let description: String = visible(item["description"].as_str().unwrap_or_default()).chars().take(MOST_DESCRIPTION).collect();
    let updated = item["pushed_at"].as_str().unwrap_or_default().chars().take(DATE_CHARS).collect();
    is_remote(&url).then(|| Repository { repository: name.to_string(), description, stars: item["stargazers_count"].as_u64().unwrap_or_default(), license: license(&item["license"]), updated, url })
}

fn merged(pages: &[Value]) -> Vec<Repository> {
    let mut seen = HashSet::new();
    let items = pages.iter().flat_map(|page| page["items"].as_array().into_iter().flatten());
    let mut found: Vec<Repository> = items.filter_map(repository).filter(|found| seen.insert(found.repository.to_lowercase())).collect();
    found.sort_by(|a, b| (b.stars, &a.repository).cmp(&(a.stars, &b.repository)));
    found.truncate(MOST_FOUND);
    found
}

impl Shelf {
    pub async fn find(&self, text: &str) -> Result<Online, String> {
        let words = plain(text);
        if words.is_empty() {
            return Err(NO_WORDS.into());
        }
        let key = words.to_lowercase();
        let known = self.found.lock().unwrap_or_else(PoisonError::into_inner).iter().find(|(known, since, _)| *known == key && since.elapsed() < KNOWN_FOR).map(|(.., online)| online.clone());
        if let Some(online) = known {
            return Ok(online);
        }
        let client = self.github.client().map_err(|trouble| told(&trouble))?;
        let queries = TOPICS.map(|topic| format!("{words} topic:{topic} archived:false"));
        let work = queries.iter().map(|query| {
            let client = &client;
            Box::pin(async move { self.github.json(client, &["search", "repositories"], &[("q", query), ("sort", "stars"), ("order", "desc"), ("per_page", PER_TOPIC)]).await }) as join::Work<'_, Result<Value, Trouble>>
        });
        let (pages, troubles): (Vec<_>, Vec<_>) = join::all(work.collect()).await.into_iter().partition(Result::is_ok);
        let pages: Vec<Value> = pages.into_iter().flatten().collect();
        let trouble = troubles.into_iter().find_map(Result::err);
        let repositories = merged(&pages);
        if let Some(trouble) = trouble.as_ref().filter(|_| repositories.is_empty()) {
            return Err(told(trouble).into());
        }
        let is_whole = trouble.is_none() && pages.iter().all(|page| page["incomplete_results"] != true);
        let message = match (is_whole, repositories.is_empty()) {
            (false, _) => Some(PARTLY),
            (true, true) => Some(NOTHING),
            (true, false) => None,
        };
        let online = Online { repositories, message: message.map(str::to_string) };
        if is_whole {
            let mut found = self.found.lock().unwrap_or_else(PoisonError::into_inner);
            found.retain(|(known, ..)| *known != key);
            found.push((key, Instant::now(), online.clone()));
            let old = found.len().saturating_sub(MOST_KNOWN);
            found.drain(..old);
        }
        Ok(online)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_plain_words_reach_the_search() {
        assert_eq!(plain("  Motion   design "), "Motion design");
        assert_eq!(plain("a OR topic:evil NOT -b \"user:x\" stars:>5"), "a or topic evil not b user x");
        assert_eq!(plain("C++ c# three.js"), "C++ c# three.js");
        assert_eq!(plain("::: \"\" --"), "");
        assert_eq!(plain(&"wort ".repeat(30)).split(' ').count(), MOST_WORDS);
        assert!(plain(&"x".repeat(900)).len() <= MOST_CHARS);
    }
}
