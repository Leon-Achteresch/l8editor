use super::input::{comp, flag, list, number, one_of, seconds, text};
use super::speech::{NO_SPEECH, Segment, Speech, Word, recognise};
use super::takes::{fillers, plain};
use super::transcript::target;
use crate::ai::agent::ToolOutput;
use crate::studio::host::{StudioHost, read};
use l8engine_automation::Backend;
use l8engine_engine::Session;
use l8engine_engine::project::{ItemId, LayerSource};
use serde_json::{Map, Value, json};

const ADDON: &str = "karaoke";
const DEFAULT_WORDS: usize = 4;
const MOST_WORDS: usize = 8;
const WIDE_CHARS: usize = 38;
const NARROW_CHARS: usize = 22;
const LARGE_SHARE: f64 = 0.8;
const PHRASE_PAUSE: f64 = 0.35;
const HELD_GAP: f64 = 0.6;
const TOLERANCE: f64 = 0.15;
const SHORTEST: f64 = 0.24;
const CUES_PER_ADDON: usize = 150;
const FAST_READING: f64 = 25.0;
const DEFAULT_COLOR: &str = "#ffd84a";

#[derive(Clone, Debug, PartialEq)]
pub struct Cue {
    pub start: f64,
    pub end: f64,
    pub text: String,
}

fn ends_sentence(word: &str) -> bool {
    word.trim_end_matches(['"', '“', '”', '»', '\'', ')']).ends_with(['.', '!', '?', '…', ':'])
}

fn weight(word: &str) -> f64 {
    let letters = word.chars().filter(|letter| letter.is_alphanumeric()).count() as f64;
    let pause = if ends_sentence(word) {
        5.0
    } else if word.ends_with([',', ';']) {
        2.0
    } else {
        0.0
    };
    letters.max(1.0) + 1.5 + pause
}

fn worst(words: &[Word], end: f64) -> (usize, f64) {
    let start = words[0].start;
    let total: f64 = words.iter().map(|word| weight(&word.text)).sum();
    let mut done = 0.0;
    let mut found = (0, 0.0);
    for (index, word) in words.iter().enumerate() {
        let off = (start + (end - start) * done / total - word.start).abs();
        if off > found.1 {
            found = (index, off);
        }
        done += weight(&word.text);
    }
    found
}

fn phrases(words: &[Word]) -> Vec<&[Word]> {
    words.chunk_by(|word, next| next.start - word.end <= PHRASE_PAUSE && !ends_sentence(&word.text)).collect()
}

fn parts(words: &[Word], most: usize, most_chars: usize) -> Vec<&[Word]> {
    let letters: usize = words.iter().map(|word| word.text.chars().count() + 1).sum();
    let count = words.len().div_ceil(most).max(letters.div_ceil(most_chars)).clamp(1, words.len());
    (0..count).map(|part| &words[words.len() * part / count..words.len() * (part + 1) / count]).filter(|part| !part.is_empty()).collect()
}

fn timed(words: &[Word], next: f64, out: &mut Vec<Cue>) {
    let (Some(first), Some(last)) = (words.first(), words.last()) else { return };
    let own = last.end.max(first.start + SHORTEST).min(next.max(last.end));
    let held = if next - last.end <= HELD_GAP { next.max(own) } else { own };
    let fits = [held, own].into_iter().find(|end| worst(words, *end).1 <= TOLERANCE);
    match fits {
        Some(end) => out.push(Cue { start: first.start, end, text: words.iter().map(|word| word.text.as_str()).collect::<Vec<_>>().join(" ") }),
        None => {
            let (at, _) = worst(words, own);
            timed(&words[..at], words[at].start, out);
            timed(&words[at..], next, out);
        }
    }
}

pub fn cues(words: &[Word], (most, most_chars): (usize, usize), duration: f64) -> Vec<Cue> {
    let groups: Vec<&[Word]> = phrases(words).into_iter().flat_map(|phrase| parts(phrase, most, most_chars)).collect();
    let mut out = Vec::new();
    for (index, group) in groups.iter().enumerate() {
        let next = groups.get(index + 1).map_or(duration, |next| next[0].start);
        timed(group, next, &mut out);
    }
    out
}

fn replaced(words: Vec<Word>, changes: &Map<String, Value>) -> Vec<Word> {
    let mut words = words;
    for (from, to) in changes {
        let wanted: Vec<String> = from.split_whitespace().map(plain).filter(|part| !part.is_empty()).collect();
        let Some(to) = to.as_str().map(str::trim).filter(|to| !to.is_empty() && !wanted.is_empty()) else { continue };
        let mut index = 0;
        while index + wanted.len() <= words.len() {
            let part = &words[index..index + wanted.len()];
            if !part.iter().zip(&wanted).all(|(word, wanted)| plain(&word.text) == *wanted) {
                index += 1;
                continue;
            }
            let tail: String = part[part.len() - 1].text.chars().rev().take_while(|letter| !letter.is_alphanumeric()).collect::<Vec<_>>().into_iter().rev().collect();
            let text = if to.ends_with(|letter: char| letter.is_alphanumeric()) { format!("{to}{tail}") } else { to.to_string() };
            let segment = Segment { start: part[0].start, end: part[part.len() - 1].end, text, words: Vec::new() };
            let new = Speech { segments: vec![segment], ..Speech::default() }.words();
            let step = new.len().max(1);
            words.splice(index..index + wanted.len(), new);
            index += step;
        }
    }
    words
}

fn own_words(input: &Value) -> Result<Vec<Word>, String> {
    let mut segments = Vec::new();
    for (index, cue) in list(input, "cues").iter().enumerate() {
        let (Some(start), Some(end), Some(text)) = (number(cue, "start"), number(cue, "end"), text(cue, "text")) else {
            return Err(format!("cues[{index}] braucht start, end und text."));
        };
        if start < 0.0 || end <= start {
            return Err(format!("cues[{index}]: end muss nach start liegen."));
        }
        segments.push(Segment { start, end, text: text.into(), words: Vec::new() });
    }
    segments.sort_by(|a, b| a.start.total_cmp(&b.start));
    Ok(Speech { segments, ..Speech::default() }.words())
}

fn values(input: &Value) -> Result<Value, String> {
    let mut values = json!({
        "style": one_of(input, "style", &["box", "color", "grow"])?,
        "size": one_of(input, "size", &["medium", "small", "large"])?,
        "place": one_of(input, "place", &["bottom", "middle", "top"])?,
        "backing": one_of(input, "backing", &["shadow", "panel", "none"])?,
        "color": text(input, "color").unwrap_or(DEFAULT_COLOR),
        "caps": flag(input, "caps").unwrap_or(false),
        "words": MOST_WORDS + 4,
    });
    for (key, field) in [("text_color", "textColor"), ("font", "font")] {
        if let Some(value) = text(input, key) {
            values[field] = json!(value);
        }
    }
    Ok(values)
}

pub fn earlier(session: &Session, comp: ItemId) -> Vec<u64> {
    let is_caption = |source: &LayerSource| match source {
        LayerSource::Comp { item } => session.project.comp(*item).and_then(|comp| comp.addon.as_ref()).is_some_and(|addon| addon.id == ADDON),
        _ => false,
    };
    session.project.comp(comp).into_iter().flat_map(|comp| comp.layers.iter()).filter(|layer| is_caption(&layer.source)).map(|layer| layer.id.0).collect()
}

fn place(backend: &mut Backend, comp: ItemId, cues: &[Cue], values: &Value) -> Result<Vec<u64>, String> {
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    let old = earlier(session, comp);
    let mut steps = Vec::new();
    if !old.is_empty() {
        steps.push(json!({"command": "edit.clear", "params": {"comp": comp.0, "layers": old}}));
    }
    let first = steps.len();
    for part in cues.chunks(CUES_PER_ADDON) {
        let mut values = values.clone();
        values["cues"] = part.iter().map(|cue| json!({"text": cue.text, "start": cue.start, "end": cue.end})).collect();
        steps.push(json!({"command": "addon.create", "params": {"id": ADDON, "comp": comp.0, "at": 0, "extend": false, "values": values}}));
    }
    let done = backend.exec("engine.batch", json!({"steps": steps, "label": "Untertitel"})).map_err(|error| error.to_string())?;
    Ok(list(&done, "results").iter().skip(first).filter_map(|made| made["layer"].as_u64()).collect())
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let values = values(input)?;
    let most = number(input, "words").map_or(DEFAULT_WORDS, |words| words.round().clamp(1.0, MOST_WORDS as f64) as usize);
    let wanted = json!({"comp": input.get("comp")});
    let (id, duration, wide, heard) = read(host.engine(), move |session| {
        let (id, comp) = comp(session, &wanted)?;
        Ok((id, comp.duration.seconds(), comp.width > comp.height, target(session, &wanted)?))
    })
    .await?;
    let given = own_words(input)?;
    let words = if given.is_empty() {
        let speech = recognise(host.engine(), heard.target, text(input, "language")).await?;
        let words = speech.words();
        let skipped = fillers(&words, speech.language.as_deref());
        words.into_iter().filter(|word| !skipped.iter().any(|span| span.from == word.start && span.to == word.end)).collect()
    } else {
        given
    };
    let words = match input.get("replace_words").and_then(Value::as_object) {
        Some(changes) => replaced(words, changes),
        None => words,
    };
    let words: Vec<Word> = words.into_iter().filter(|word| word.start < duration).map(|word| Word { end: word.end.min(duration), ..word }).collect();
    let letters = if wide { WIDE_CHARS } else { NARROW_CHARS } as f64 * if values["size"] == "large" { LARGE_SHARE } else { 1.0 };
    let cues = cues(&words, (most, letters as usize), duration);
    let (Some(first), Some(last)) = (cues.first(), cues.last()) else { return Err(NO_SPEECH.into()) };
    let fast: Vec<String> = cues.iter().filter(|cue| cue.text.chars().count() as f64 / (cue.end - cue.start) > FAST_READING).take(8).map(|cue| seconds(cue.start)).collect();
    let mut report = format!("{} Gruppen von {} bis {} s", cues.len(), seconds(first.start), seconds(last.end));
    let layers = host.change(move |backend| place(backend, id, &cues, &values)).await?;
    report.push_str(&format!(", Ebene {}. Prüfe die Schreibweise von Namen und das Bild mit look.", layers.iter().map(u64::to_string).collect::<Vec<_>>().join(", ")));
    if !fast.is_empty() {
        report.push_str(&format!(" Sehr schnell gesprochen bei {} s.", fast.join(", ")));
    }
    Ok(report.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn word(text: &str, start: f64, end: f64) -> Word {
        Word { start, end, text: text.into() }
    }

    #[test]
    fn groups_follow_pauses_sentences_and_real_times() {
        let words = [
            word("Guten", 0.2, 0.5), word("Morgen.", 0.5, 1.0),
            word("Heute", 1.1, 1.4), word("gibt", 1.4, 1.6), word("es", 1.6, 1.7), word("frischen", 1.7, 2.1), word("Kaffee", 2.1, 2.6),
            word("und", 4.0, 4.2), word("Kuchen.", 4.2, 4.9),
        ];
        let made = cues(&words, (4, WIDE_CHARS), 6.0);
        let texts: Vec<&str> = made.iter().map(|cue| cue.text.as_str()).collect();
        assert_eq!(texts, ["Guten Morgen.", "Heute gibt", "es frischen Kaffee", "und Kuchen."]);
        assert_eq!(made[0].end, 1.1);
        assert!(made[2].end < 3.0, "a long pause shows nothing");
        assert!(made.windows(2).all(|pair| pair[0].end <= pair[1].start + 1e-9));
    }

    #[test]
    fn highlighted_words_stay_close_to_the_voice() {
        let words = [word("a", 0.0, 0.1), word("unglaublich", 1.0, 1.2), word("b", 1.3, 1.35), word("c", 1.4, 2.6)];
        let made = cues(&words, (8, WIDE_CHARS), 3.0);
        for cue in &made {
            let inside: Vec<Word> = words.iter().filter(|word| word.start >= cue.start && word.start < cue.end).cloned().collect();
            assert!(worst(&inside, cue.end).1 <= TOLERANCE + 1e-9, "{cue:?}");
        }
        assert_eq!(made.iter().flat_map(|cue| cue.text.split(' ')).count(), 4);
    }

    #[test]
    fn wrong_words_are_replaced_with_their_times() {
        let words = vec![word("Café", 0.0, 0.4), word("Morgen", 0.4, 0.8), word("rot,", 0.8, 1.2), word("hier", 1.3, 1.5)];
        let changes = json!({"morgen rot": "Morgenrot", "hier": "genau hier", "": "x"});
        let fixed = replaced(words, changes.as_object().unwrap());
        let texts: Vec<&str> = fixed.iter().map(|word| word.text.as_str()).collect();
        assert_eq!(texts, ["Café", "Morgenrot,", "genau", "hier"]);
        assert_eq!((fixed[1].start, fixed[1].end, fixed[3].end), (0.4, 1.2, 1.5));
    }

    #[test]
    fn own_cues_are_checked() {
        assert_eq!(own_words(&json!({"cues": [{"start": 1, "end": 2, "text": "Zwei Worte"}]})).unwrap().len(), 2);
        assert!(own_words(&json!({"cues": [{"start": 2, "end": 1, "text": "x"}]})).unwrap_err().contains("cues[0]"));
        assert!(own_words(&json!({"cues": [{"start": 2, "text": "x"}]})).is_err());
        assert!(own_words(&json!({})).unwrap().is_empty());
        assert!(cues(&[], (4, WIDE_CHARS), 5.0).is_empty());
        let long = [word("Donaudampfschiff", 0.0, 1.0), word("Kapitänsmütze", 1.0, 2.0)];
        assert_eq!((cues(&long, (4, WIDE_CHARS), 2.0).len(), cues(&long, (4, NARROW_CHARS), 2.0).len()), (1, 2));
    }
}
