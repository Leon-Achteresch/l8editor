//! From Whisper's token ids back to text (byte-level BPE), and grouping tokens into words.

use std::collections::HashMap;

use crate::{Error, Result};

const UNSPACED: &[&str] = &["zh", "ja", "th", "lo", "my", "yue"];

pub struct Tokenizer {
    bytes: Vec<Vec<u8>>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Group {
    pub text: String,
    pub tokens: usize,
}

fn byte_of(c: char) -> Option<u8> {
    let direct = |b: u32| matches!(b, 0x21..=0x7e | 0xa1..=0xac | 0xae..=0xff);
    let code = c as u32;
    if direct(code) {
        return u8::try_from(code).ok();
    }
    (0..=255u8).filter(|b| !direct(u32::from(*b))).nth(code.checked_sub(256)? as usize)
}

fn is_punctuation(text: &str) -> bool {
    !text.chars().any(char::is_alphanumeric)
}

impl Tokenizer {
    pub fn parse(vocabulary: &[u8], end: u32) -> Result<Tokenizer> {
        let map: HashMap<String, u32> = serde_json::from_slice(vocabulary).map_err(|e| Error::Weights(format!("vocab.json: {e}")))?;
        let codes: HashMap<char, u8> = (0..512).filter_map(char::from_u32).filter_map(|c| Some((c, byte_of(c)?))).collect();
        let mut bytes = vec![vec![]; end as usize];
        for (text, id) in map {
            if let Some(slot) = bytes.get_mut(id as usize) {
                *slot = text.chars().filter_map(|c| codes.get(&c).copied()).collect();
            }
        }
        Ok(Tokenizer { bytes })
    }

    fn bytes(&self, token: u32) -> &[u8] {
        self.bytes.get(token as usize).map_or(&[], Vec::as_slice)
    }

    pub fn text(&self, tokens: &[u32]) -> String {
        let bytes: Vec<u8> = tokens.iter().flat_map(|t| self.bytes(*t)).copied().collect();
        String::from_utf8_lossy(&bytes).into_owned()
    }

    fn characters(&self, tokens: &[u32]) -> Vec<Group> {
        let mut out: Vec<Group> = vec![];
        let (mut pending, mut count) = (vec![], 0);
        for token in tokens {
            pending.extend_from_slice(self.bytes(*token));
            count += 1;
            let unfinished = std::str::from_utf8(&pending).is_err_and(|e| e.error_len().is_none());
            if !unfinished {
                out.push(Group { text: String::from_utf8_lossy(&pending).into_owned(), tokens: count });
                (pending, count) = (vec![], 0);
            }
        }
        if count > 0 {
            out.push(Group { text: String::from_utf8_lossy(&pending).into_owned(), tokens: count });
        }
        out
    }

    pub fn words(&self, tokens: &[u32], language: &str) -> Vec<Group> {
        let spaced = !UNSPACED.contains(&language);
        let mut out: Vec<Group> = vec![];
        for part in self.characters(tokens) {
            let starts = if spaced { part.text.starts_with(' ') } else { true };
            match out.last_mut() {
                Some(last) if !starts || is_punctuation(&part.text) || is_punctuation(&last.text) => {
                    last.text.push_str(&part.text);
                    last.tokens += part.tokens;
                }
                _ => out.push(part),
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tokenizer() -> Tokenizer {
        let vocabulary = r#"{"ĠGr": 0, "Ã¼": 1, "ÃŁe": 2, "Ġ": 3, "Ġ-": 4, "Ġja": 5, ",": 6, "ð": 7, "Ł": 8, "ĺ": 9, "Ģ": 10, "ĠE": 11, "-": 12, "Mail": 13, "æĹ": 14, "¥": 15, "<|end|>": 16}"#;
        Tokenizer::parse(vocabulary.as_bytes(), 16).unwrap()
    }

    #[test]
    fn bytes_become_text_with_umlauts_and_split_characters() {
        let t = tokenizer();
        assert_eq!(t.text(&[0, 1, 2]), " Grüße");
        assert_eq!(t.text(&[7, 8, 9, 10]), "😀");
        assert_eq!(t.text(&[5, 16, 900]), " ja");
        assert_eq!(t.text(&[7]), "\u{fffd}");
    }

    #[test]
    fn every_byte_has_exactly_one_character() {
        let mut bytes: Vec<u8> = (0..512).filter_map(char::from_u32).filter_map(byte_of).collect();
        bytes.sort_unstable();
        assert_eq!(bytes, (0..=255).collect::<Vec<u8>>());
        assert_eq!((byte_of('Ġ'), byte_of('Ċ'), byte_of('A')), (Some(b' '), Some(b'\n'), Some(b'A')));
    }

    #[test]
    fn tokens_group_into_words() {
        let t = tokenizer();
        let words = |tokens: &[u32], language: &str| t.words(tokens, language).into_iter().map(|g| (g.text, g.tokens)).collect::<Vec<_>>();
        assert_eq!(words(&[0, 1, 2, 6, 5, 4, 11, 12, 13], "de"), [(" Grüße,".to_string(), 4), (" ja -".into(), 2), (" E-Mail".into(), 3)]);
        assert_eq!(words(&[4, 5], "de"), [(" - ja".to_string(), 2)]);
        assert_eq!(words(&[14, 15, 14, 15], "ja"), [("日".to_string(), 2), ("日".into(), 2)]);
        assert!(words(&[], "de").is_empty());
    }
}
