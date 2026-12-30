use super::speech::Word;

const FILLERS: [&str; 13] = ["äh", "ähm", "ähh", "öh", "öhm", "hm", "hmm", "mhm", "uh", "uhm", "um", "er", "erm"];
const GERMAN_ONLY: [&str; 2] = ["um", "er"];
const PREFIX: usize = 3;
const LOOK_AHEAD: usize = 40;
const LONGEST_RETAKE: f64 = 25.0;

#[derive(Clone, Debug, PartialEq)]
pub struct Span {
    pub from: f64,
    pub to: f64,
    pub text: String,
}

pub fn plain(text: &str) -> String {
    text.chars().filter(|letter| letter.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

pub fn pauses(words: &[Word], duration: f64, shortest: f64) -> Vec<Span> {
    let starts = words.iter().map(|word| word.start).chain([duration]);
    let ends = [0.0].into_iter().chain(words.iter().map(|word| word.end));
    ends.zip(starts).filter(|(from, to)| to - from >= shortest).map(|(from, to)| Span { from, to, text: String::new() }).collect()
}

pub fn fillers(words: &[Word], language: Option<&str>) -> Vec<Span> {
    let german = language.is_none_or(|language| language.starts_with("de"));
    let is_filler = |word: &&Word| {
        let text = plain(&word.text);
        FILLERS.contains(&text.as_str()) && !(german && GERMAN_ONLY.contains(&text.as_str()))
    };
    words.iter().filter(is_filler).map(|word| Span { from: word.start, to: word.end, text: word.text.clone() }).collect()
}

fn same_start(a: &[String], b: &[String]) -> usize {
    a.iter().zip(b).take_while(|(a, b)| a == b && !a.is_empty()).count()
}

pub fn retakes(words: &[Word]) -> Vec<Span> {
    let texts: Vec<String> = words.iter().map(|word| plain(&word.text)).collect();
    let mut found: Vec<Span> = Vec::new();
    let mut index = 0;
    while index + PREFIX < words.len() {
        let again = (index + 1..(index + LOOK_AHEAD).min(words.len()))
            .rev()
            .filter(|next| words[*next].start - words[index].start <= LONGEST_RETAKE)
            .find(|next| same_start(&texts[index..*next], &texts[*next..]) >= PREFIX.min(next - index).max(2));
        match again {
            Some(next) => {
                let text = words[index..next].iter().map(|word| word.text.as_str()).collect::<Vec<_>>().join(" ");
                found.push(Span { from: words[index].start, to: words[next].start, text });
                index = next;
            }
            None => index += 1,
        }
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(text: &str) -> Vec<Word> {
        text.split_whitespace().enumerate().map(|(index, text)| Word { start: index as f64, end: index as f64 + 0.8, text: text.into() }).collect()
    }

    #[test]
    fn a_new_attempt_marks_the_broken_one() {
        let found = retakes(&words("Hallo heute zeige ich euch den heute zeige ich euch den neuen Kaffee"));
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].from, found[0].to), (1.0, 6.0));
        assert_eq!(found[0].text, "heute zeige ich euch den");
    }

    #[test]
    fn the_last_of_several_attempts_stays() {
        let found = retakes(&words("Wir haben offen wir haben offen wir haben offen bis acht"));
        assert_eq!(found.last().unwrap().to, 6.0);
        assert!(found.iter().map(|span| span.to - span.from).sum::<f64>() >= 6.0);
    }

    #[test]
    fn ordinary_speech_has_no_retakes() {
        assert!(retakes(&words("Der Kaffee ist gut und der Kuchen ist auch gut weil der Bäcker früh aufsteht")).is_empty());
        assert!(retakes(&words("ja ja ja")).len() <= 1);
        assert!(retakes(&[]).is_empty());
    }

    #[test]
    fn pauses_and_fillers_are_found_in_their_language() {
        let mut spoken = words("Also ähm um acht er");
        spoken[4].start = 6.0;
        spoken[4].end = 6.5;
        assert_eq!(fillers(&spoken, Some("de")).len(), 1);
        assert_eq!(fillers(&spoken, Some("en")).len(), 3);
        let quiet = pauses(&spoken, 9.0, 0.4);
        assert_eq!(quiet.iter().map(|span| (span.from, span.to)).collect::<Vec<_>>(), [(3.8, 6.0), (6.5, 9.0)]);
    }
}
