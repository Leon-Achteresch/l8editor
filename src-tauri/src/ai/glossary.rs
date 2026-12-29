use super::provider::Tool;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::sync::OnceLock;

pub const EXPLAIN_TERM_TOOL: &str = "explain_term";
const SOURCE: &str = include_str!("../../../src/components/glossary/lib/glossary.json");
const MAX_ENTRIES: usize = 5;
const MIN_PART_CHARS: usize = 4;

#[derive(Deserialize, Serialize)]
pub struct Entry {
    term: String,
    english: String,
    text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    canva: Option<String>,
    #[serde(skip_serializing)]
    keywords: Vec<String>,
}

impl Entry {
    fn names(&self) -> impl Iterator<Item = String> {
        [&self.term, &self.english].into_iter().chain(&self.keywords).map(|name| name.to_lowercase())
    }
}

fn entries() -> &'static BTreeMap<String, Entry> {
    static ENTRIES: OnceLock<BTreeMap<String, Entry>> = OnceLock::new();
    ENTRIES.get_or_init(|| serde_json::from_str(SOURCE).unwrap_or_default())
}

pub fn explain_term_tool() -> Tool {
    Tool {
        name: EXPLAIN_TERM_TOOL.to_string(),
        description: "Erklärt Fachbegriffe der Oberfläche in einfachen Worten, oft mit einem Canva-Vergleich. Nutze es, wenn der Nutzer fragt, was ein Begriff bedeutet, und antworte mit diesen Worten. Ohne term kommt die Liste aller Begriffe.".to_string(),
        input_schema: json!({
            "type": "object",
            "properties": {"term": {"type": "string", "description": "Begriff auf Deutsch oder Englisch, z. B. Ankerpunkt oder Easing"}}
        }),
    }
}

pub fn explain_term(input: &Value) -> Result<Value, String> {
    let query = input.get("term").and_then(Value::as_str).unwrap_or_default().trim().to_lowercase();
    if query.is_empty() {
        return Ok(json!({ "terms": entries().values().map(|entry| &entry.term).collect::<Vec<_>>() }));
    }
    let sentence = words(&query);
    let found = [
        matching(|name| name == query),
        matching(|name| sentence.contains(&words(name))),
        matching(|name| name.contains(&query) || (name.chars().count() >= MIN_PART_CHARS && sentence.contains(words(name).trim_end()))),
    ]
    .into_iter()
    .find(|entries| !entries.is_empty())
    .ok_or_else(|| format!("Das Glossar kennt „{query}“ nicht. Erkläre den Begriff selbst in einfachen Worten."))?;
    Ok(json!({ "entries": found.into_iter().take(MAX_ENTRIES).collect::<Vec<_>>() }))
}

fn matching(accepts: impl Fn(&str) -> bool) -> Vec<&'static Entry> {
    entries().values().filter(|entry| entry.names().any(|name| accepts(&name))).collect()
}

fn words(text: &str) -> String {
    let words: Vec<&str> = text.split(|letter: char| !letter.is_alphanumeric()).filter(|word| !word.is_empty()).collect();
    format!(" {} ", words.join(" "))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn terms(query: &str) -> Vec<String> {
        let result = explain_term(&json!({ "term": query })).unwrap();
        result["entries"].as_array().unwrap().iter().map(|entry| entry["term"].as_str().unwrap().to_string()).collect()
    }

    #[test]
    fn finds_terms_by_german_english_and_everyday_words() {
        assert_eq!(terms("Ankerpunkt"), ["Ankerpunkt"]);
        assert_eq!(terms(" anchor point "), ["Ankerpunkt"]);
        assert_eq!(terms("mischmodus"), ["Füllmethode"]);
        assert_eq!(terms("Was ist ein Keyframe?"), ["Keyframe"]);
        assert_eq!(terms("Was ist MCP?"), ["MCP"]);
        assert_eq!(terms("was heißt anchor point"), ["Ankerpunkt"]);
        assert_eq!(terms("Wozu sind Ankerpunkte da?"), ["Ankerpunkt"]);
    }

    #[test]
    fn lists_all_terms_without_a_query_and_reports_unknown_ones() {
        let result = explain_term(&json!({})).unwrap();
        assert_eq!(result["terms"].as_array().unwrap().len(), entries().len());
        assert!(entries().len() > 80);
        assert!(explain_term(&json!({ "term": "xyzxyz" })).is_err());
        assert!(explain_term(&json!({ "term": "Welche Begriffe gibt es?" })).is_err());
    }

    #[test]
    fn answers_stay_small() {
        let result = explain_term(&json!({ "term": "e" })).unwrap();
        assert!(result["entries"].as_array().unwrap().len() <= MAX_ENTRIES);
    }
}
