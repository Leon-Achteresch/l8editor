use super::context::MARK;
use super::files::valid_id;
use super::threads;
use super::types::ThreadMeta;
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::path::Path;

const CHAT: &str = "chat.json";
const MOST_HITS: usize = 50;
const MOST_PER_CHAT: usize = 3;
const MOST_WORDS: usize = 8;
const BEFORE: usize = 30;
const EXCERPT: usize = 120;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Hit {
    pub thread: String,
    pub position: Option<usize>,
    pub excerpt: String,
}

#[derive(Deserialize)]
struct Part<'a> {
    #[serde(borrow, default)]
    r#type: Cow<'a, str>,
    #[serde(borrow, default)]
    text: Option<Cow<'a, str>>,
}

#[derive(Deserialize)]
struct Said<'a> {
    #[serde(borrow, default)]
    content: Vec<Part<'a>>,
}

#[derive(Default, Deserialize)]
struct Talk<'a> {
    #[serde(borrow, default)]
    messages: Vec<Said<'a>>,
}

#[derive(Deserialize)]
struct Chat<'a> {
    #[serde(borrow, default)]
    transcript: Talk<'a>,
}

fn excerpt(text: &str, word: &str) -> String {
    let lower = text.to_lowercase();
    let at = lower.find(word).map_or(0, |place| lower[..place].chars().count());
    let from = at.saturating_sub(BEFORE);
    let part: String = text.chars().skip(from).take(EXCERPT).collect();
    let more = text.chars().nth(from + EXCERPT).is_some();
    let part = part.split_whitespace().collect::<Vec<_>>().join(" ");
    format!("{}{part}{}", if from > 0 { "… " } else { "" }, if more { " …" } else { "" })
}

fn hit(text: &str, words: &[String]) -> Option<String> {
    let lower = text.to_lowercase();
    words.iter().all(|word| lower.contains(word.as_str())).then(|| excerpt(text, &words[0]))
}

fn in_chat(root: &Path, meta: &ThreadMeta, words: &[String]) -> Vec<Hit> {
    let named = hit(&meta.title, words).map(|excerpt| Hit { thread: meta.id.clone(), position: None, excerpt });
    let bytes = threads::folder(root, &meta.id).ok().and_then(|folder| std::fs::read(folder.join(CHAT)).ok()).unwrap_or_default();
    let messages = serde_json::from_slice::<Chat>(&bytes).map(|chat| chat.transcript.messages).unwrap_or_default();
    let said = messages.iter().enumerate().rev().filter_map(|(position, message)| {
        let texts = message.content.iter().filter(|part| part.r#type == "text").filter_map(|part| part.text.as_deref());
        let excerpt = texts.filter(|text| !text.starts_with(MARK)).find_map(|text| hit(text, words))?;
        Some(Hit { thread: meta.id.clone(), position: Some(position), excerpt })
    });
    named.into_iter().chain(said).take(MOST_PER_CHAT).collect()
}

pub fn find(root: &Path, text: &str) -> Vec<Hit> {
    let words: Vec<String> = text.to_lowercase().split_whitespace().take(MOST_WORDS).map(str::to_string).collect();
    if words.is_empty() {
        return Vec::new();
    }
    let mut chats = threads::all(root);
    chats.retain(|chat| valid_id(&chat.id).is_ok());
    chats.sort_by_key(|chat| std::cmp::Reverse(chat.updated_at));
    let found: Vec<Vec<Hit>> = chats.par_iter().map(|chat| in_chat(root, chat, &words)).collect();
    found.into_iter().flatten().take(MOST_HITS).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::provider::{Block, Message, Role};
    use crate::studio::types::{Talk, Thread};
    use serde_json::json;
    use std::time::{Duration, Instant};

    fn chat(root: &Path, id: &str, title: &str, updated_at: u64, content: Vec<Vec<Block>>) {
        let messages = content.into_iter().map(|content| Message { role: Role::User, content }).collect();
        let meta = ThreadMeta { id: id.into(), title: title.into(), updated_at, ..ThreadMeta::default() };
        threads::save(root, Thread { meta, transcript: Talk { messages, ..Talk::default() }, ..Thread::default() }).unwrap();
    }

    fn words(text: &str) -> Block {
        Block::Text { text: text.into() }
    }

    #[test]
    fn words_are_found_in_titles_and_messages_but_not_in_tool_data() {
        let root = tempfile::tempdir().unwrap();
        let root = root.path();
        let tool = vec![Block::ToolUse { id: "a".into(), name: "look".into(), input: json!({"text": "Geheimwort"}) }, Block::ToolResult { tool_use_id: "a".into(), content: "Geheimwort".into(), is_error: false, image: None }];
        chat(root, "alt", "Bäckerei Film", 1, vec![vec![words("Studio-Kontext:\n{\"media\": \"Geheimwort\"}"), words("Mach den \"Übergang\"\nweicher bitte")], tool]);
        chat(root, "neu", "Zweiter", 2, vec![vec![words(&format!("{} übergang WEICHER {}", "x ".repeat(80), "y ".repeat(200)))]]);
        let hits = find(root, "weicher Übergang");
        assert_eq!(hits.iter().map(|hit| (hit.thread.as_str(), hit.position)).collect::<Vec<_>>(), [("neu", Some(0)), ("alt", Some(0))]);
        assert!(hits[0].excerpt.starts_with("… x") && hits[0].excerpt.ends_with('…') && hits[0].excerpt.contains("WEICHER"), "{:?}", hits[0]);
        assert_eq!(find(root, "bäckerei"), [Hit { thread: "alt".into(), position: None, excerpt: "Bäckerei Film".into() }]);
        assert!(find(root, "Geheimwort").is_empty() && find(root, "  ").is_empty());
    }

    #[test]
    fn five_hundred_chats_are_searched_quickly() {
        let root = tempfile::tempdir().unwrap();
        let root = root.path();
        let result = |number: usize| vec![Block::ToolResult { tool_use_id: number.to_string(), content: "z".repeat(4_000), is_error: false, image: None }];
        for number in 0..500 {
            let content = (0..20).map(result).chain([vec![words(if number % 5 == 0 { "Hier ist die Nadel" } else { "Heu" })]]).collect();
            chat(root, &format!("c{number}"), "Chat", number as u64, content);
        }
        std::fs::write(root.join("threads/c7/chat.json"), "kaputt").unwrap();
        let search = |_| {
            let begun = Instant::now();
            assert_eq!(find(root, "nadel").len(), MOST_HITS);
            begun.elapsed()
        };
        let quickest = (0..3).map(search).min().unwrap();
        assert!(quickest < Duration::from_secs(2), "{quickest:?}");
    }
}
