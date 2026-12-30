use crate::studio::names::is_invisible;
use std::fmt::Write;

const KEYCAP: char = '\u{20e3}';
const EMOJI_LOOK: char = '\u{fe0f}';
const JOINER: char = '\u{200d}';

fn is_joiner(letter: char) -> bool {
    matches!(letter, '\u{200c}' | JOINER | '\u{fe00}'..=EMOJI_LOOK)
}

pub fn is_hidden(letter: char) -> bool {
    is_invisible(letter)
        || matches!(letter, '\u{ad}' | '\u{34f}' | '\u{61c}' | '\u{115f}' | '\u{1160}' | '\u{17b4}' | '\u{17b5}' | '\u{180b}'..='\u{180f}')
        || matches!(letter, '\u{206a}'..='\u{206f}' | '\u{3164}' | '\u{ffa0}' | '\u{fff0}'..='\u{fffb}' | '\u{1bca0}'..='\u{1bca3}' | '\u{1d173}'..='\u{1d17a}' | '\u{e0000}'..='\u{e0fff}')
}

pub fn hides(name: &str) -> bool {
    name.chars().any(|letter| is_hidden(letter) || is_joiner(letter))
}

pub fn uncovered(text: &str) -> String {
    let mut shown = String::with_capacity(text.len());
    let mut last = ' ';
    let mut letters = text.chars().peekable();
    while let Some(letter) = letters.next() {
        let follows_sign = !last.is_ascii() && !is_hidden(last) && !is_joiner(last);
        let belongs = follows_sign || (letter == JOINER && last == EMOJI_LOOK) || (letter == EMOJI_LOOK && letters.peek() == Some(&KEYCAP));
        let is_covered = if is_joiner(letter) { !belongs } else { is_hidden(letter) && !matches!(letter, '\n' | '\r' | '\t') };
        if is_covered {
            let _ = write!(shown, "[U+{:04X}]", u32::from(letter));
        } else {
            shown.push(letter);
        }
        last = letter;
    }
    shown
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hidden_letters_are_shown_and_emojis_stay_whole() {
        for plain in ["Zeile\r\n\tzwei", "Grün 👩\u{200d}💻 ⚠\u{fe0f} ❤\u{fe0f}\u{200d}🔥 1\u{fe0f}\u{20e3}", "می\u{200c}خواهم"] {
            assert_eq!(uncovered(plain), plain);
        }
        let covered = "a\u{200b}b\u{202e}c\u{e0041}\u{e007f}d\u{200d}e⚠\u{fe0f}\u{fe01}\u{ad}\u{1b}\u{3164}";
        assert_eq!(uncovered(covered), "a[U+200B]b[U+202E]c[U+E0041][U+E007F]d[U+200D]e⚠\u{fe0f}[U+FE01][U+00AD][U+001B][U+3164]");
        assert_eq!(uncovered(&uncovered(covered)), uncovered(covered));
        assert!(hides("a\u{200d}b.md") && hides("a\u{e0020}.md") && !hides("Weiches Licht.md"));
    }
}
