//! What a checkpoint's `generation_config.json` says about its special tokens.

use std::collections::BTreeMap;

use serde::Deserialize;

use crate::{Error, Result};

#[derive(Deserialize)]
struct Tasks {
    transcribe: u32,
}

#[derive(Deserialize)]
pub struct Generation {
    pub(crate) alignment_heads: Vec<[usize; 2]>,
    pub(crate) begin_suppress_tokens: Vec<u32>,
    pub(crate) suppress_tokens: Vec<u32>,
    #[serde(rename = "decoder_start_token_id")]
    pub(crate) start: u32,
    #[serde(rename = "eos_token_id")]
    pub(crate) end: u32,
    #[serde(rename = "no_timestamps_token_id")]
    pub(crate) no_timestamps: u32,
    #[serde(rename = "max_initial_timestamp_index")]
    pub(crate) latest_start: u32,
    lang_to_id: BTreeMap<String, u32>,
    task_to_id: Tasks,
}

impl Generation {
    pub fn parse(json: &[u8]) -> Result<Generation> {
        let g: Generation = serde_json::from_slice(json).map_err(|e| Error::Weights(format!("generation_config.json: {e}")))?;
        if g.alignment_heads.is_empty() || g.lang_to_id.is_empty() || g.end >= g.start || g.start >= g.no_timestamps {
            return Err(Error::Weights("generation_config.json does not describe a multilingual Whisper model".into()));
        }
        Ok(g)
    }

    pub fn language(&self, code: &str) -> Option<u32> {
        self.lang_to_id.get(&format!("<|{code}|>")).copied()
    }

    pub(crate) fn languages(&self) -> impl Iterator<Item = (&str, u32)> {
        self.lang_to_id.iter().map(|(name, id)| (name.trim_start_matches("<|").trim_end_matches("|>"), *id))
    }

    pub(crate) fn transcribe(&self) -> u32 {
        self.task_to_id.transcribe
    }

    pub(crate) fn no_speech(&self) -> u32 {
        self.no_timestamps - 1
    }

    pub(crate) fn first_timestamp(&self) -> u32 {
        self.no_timestamps + 1
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub(crate) fn sample() -> Generation {
        Generation::parse(
            br#"{"alignment_heads": [[1, 0]], "begin_suppress_tokens": [220, 50257], "suppress_tokens": [1, 2, 50258],
                "decoder_start_token_id": 50258, "eos_token_id": 50257, "no_timestamps_token_id": 50363, "max_initial_timestamp_index": 50,
                "lang_to_id": {"<|en|>": 50259, "<|de|>": 50261}, "task_to_id": {"transcribe": 50359, "translate": 50358}}"#,
        )
        .unwrap()
    }

    #[test]
    fn special_tokens_come_from_the_file() {
        let g = sample();
        assert_eq!((g.language("de"), g.language("xx")), (Some(50261), None));
        assert_eq!((g.no_speech(), g.first_timestamp(), g.transcribe()), (50362, 50364, 50359));
        assert_eq!(g.languages().collect::<Vec<_>>(), [("de", 50261), ("en", 50259)]);
        assert!(Generation::parse(b"{}").is_err());
    }
}
