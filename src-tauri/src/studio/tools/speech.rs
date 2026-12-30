use super::look::MISSING;
use crate::agent_wait::{self, Call};
use crate::studio::host::{SPEECH_MODEL_MISSING, StudioHost};
use l8engine_automation::tools::Reply;
use serde::Deserialize;
use serde_json::{Value, json};
use std::sync::Arc;

const MISSING_MEDIA: &str = "missing media: ";
const TRANSCRIBE: &str = "speech.transcribe";
const NOT_BUILT: &str = "Diese Version erkennt noch keine Sprache. Frag den Nutzer nach dem Text oder arbeite ohne Untertitel.";
const UNREADABLE: &str = "Die Spracherkennung hat kein lesbares Ergebnis geliefert.";
pub const NO_SPEECH: &str = "Keine Sprache gefunden.";

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Word {
    pub start: f64,
    pub end: f64,
    pub text: String,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Segment {
    pub start: f64,
    pub end: f64,
    pub text: String,
    pub words: Vec<Word>,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Speech {
    pub language: Option<String>,
    pub duration: f64,
    pub segments: Vec<Segment>,
}

impl Speech {
    pub fn words(&self) -> Vec<Word> {
        self.segments.iter().flat_map(Segment::spoken).collect()
    }
}

impl Segment {
    fn spoken(&self) -> Vec<Word> {
        if !self.words.is_empty() {
            return self.words.iter().map(|word| Word { text: word.text.trim().to_string(), ..*word }).filter(|word| !word.text.is_empty()).collect();
        }
        let texts: Vec<&str> = self.text.split_whitespace().collect();
        let letters: usize = texts.iter().map(|text| text.chars().count()).sum();
        let mut at = self.start;
        texts
            .into_iter()
            .map(|text| {
                let start = at;
                at += (self.end - self.start) * text.chars().count() as f64 / letters.max(1) as f64;
                Word { start, end: at, text: text.into() }
            })
            .collect()
    }
}

pub fn explain(error: &str) -> String {
    let lower = error.to_lowercase();
    if lower.contains("no speech model") {
        return SPEECH_MODEL_MISSING.into();
    }
    if lower.contains("unknown command") || lower.contains("no command") {
        return NOT_BUILT.into();
    }
    if let Some((_, names)) = error.split_once(MISSING_MEDIA) {
        return format!("Diese Medien fehlen: {names}. Nur der Nutzer kann sie neu verknüpfen.");
    }
    if lower.contains("missing") || lower.contains("offline") {
        return MISSING.into();
    }
    if lower.contains("no sound") || lower.contains("no audio") || lower.contains("silent") {
        return format!("{NO_SPEECH} Das Medium hat keinen Ton.");
    }
    error.to_string()
}

pub async fn recognise(host: &StudioHost<'_>, target: Value, language: Option<&str>) -> Result<Speech, String> {
    let mut params = target;
    params["wait"] = json!(true);
    if let Some(language) = language {
        params["language"] = json!(language);
    }
    let call = Call { name: "command_run".into(), args: json!({"id": TRANSCRIBE, "params": params}), undo: None, epoch: host.epoch, stopped: Arc::new(|| false) };
    let reply = agent_wait::run(host.engine(), call).await.map_err(|error| explain(&error))?;
    let Reply::Json(mut value) = reply else { return Err(UNREADABLE.into()) };
    let result = if value.get("segments").is_some() { value } else { value["result"].take() };
    let speech: Speech = serde_json::from_value(result).map_err(|_| UNREADABLE.to_string())?;
    if speech.words().is_empty() { Err(NO_SPEECH.into()) } else { Ok(speech) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn engine_errors_become_advice() {
        let error = explain("speech.transcribe: no speech model is installed. Download one first with speech.model.download {\"id\": \"whisper-small\"} (466 MB)");
        assert!(error.contains("Sprachmodell") && !error.contains("download"), "{error}");
        assert_eq!(explain("unknown command `speech.transcribe`"), NOT_BUILT);
        assert_eq!(explain("etwas anderes"), "etwas anderes");
        let gone = explain("speech.transcribe: missing media: Interview.mp4, Musik.wav");
        assert!(gone.starts_with("Diese Medien fehlen: Interview.mp4, Musik.wav."), "{gone}");
    }

    #[test]
    fn a_segment_without_words_gets_even_ones() {
        let speech = Speech { segments: vec![Segment { start: 1.0, end: 3.0, text: " Ganz gut ".into(), words: vec![] }], ..Speech::default() };
        let words = speech.words();
        assert_eq!(words.len(), 2);
        assert_eq!((words[0].start, words[1].end), (1.0, 3.0));
        assert!((words[1].start - (1.0 + 2.0 * 4.0 / 7.0)).abs() < 1e-9);
    }
}
