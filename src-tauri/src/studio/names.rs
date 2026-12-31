use std::io::ErrorKind;
use std::path::{Path, PathBuf};

pub const FALLBACK: &str = "Neues Video";
const MAX_CHARS: usize = 60;
const MAX_BYTES: usize = 120;
const PROJECT_CHARS: usize = 40;
const PUNCTUATION: &str = "…–—-.,;:!?·„“”‚‘’'\"";
const MAX_COPIES: u32 = 9_999;
const FORBIDDEN: &str = "<>:\"/\\|?*";
const RESERVED: [&str; 6] = ["con", "prn", "aux", "nul", "conin$", "conout$"];

pub fn is_reserved(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or_default().trim().to_lowercase();
    let port = |prefix: &str| stem.strip_prefix(prefix).is_some_and(|rest| rest.chars().count() == 1 && rest.chars().all(|digit| "123456789¹²³".contains(digit)));
    RESERVED.contains(&stem.as_str()) || port("com") || port("lpt")
}

pub fn is_invisible(letter: char) -> bool {
    letter.is_control() || matches!(letter, '\u{200b}' | '\u{200e}' | '\u{200f}' | '\u{2028}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{feff}')
}

pub fn file_name(name: &str) -> String {
    let spaced: String = name.chars().map(|letter| if FORBIDDEN.contains(letter) || is_invisible(letter) { ' ' } else { letter }).collect();
    let words = spaced.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut short = String::new();
    for letter in words.trim_start_matches(['.', ' ']).chars().take(MAX_CHARS) {
        if short.len() + letter.len_utf8() > MAX_BYTES {
            break;
        }
        short.push(letter);
    }
    let short = short.trim_end_matches(['.', ' ', '\u{200d}']);
    if short.is_empty() {
        FALLBACK.into()
    } else if is_reserved(short) {
        format!("{FALLBACK} {short}")
    } else {
        short.into()
    }
}

pub fn project_name(name: &str) -> String {
    let whole = file_name(name);
    let mut short = String::new();
    for word in whole.split(' ') {
        if !short.is_empty() && short.chars().count() + 1 + word.chars().count() > PROJECT_CHARS {
            break;
        }
        if !short.is_empty() {
            short.push(' ');
        }
        short.extend(word.chars().take(PROJECT_CHARS));
    }
    let short = short.trim_end_matches(|letter: char| letter.is_whitespace() || PUNCTUATION.contains(letter));
    if short.is_empty() { FALLBACK.into() } else { file_name(short) }
}

pub fn first_free(folder: &Path, name: &str, extension: &str, mut claim: impl FnMut(&Path) -> std::io::Result<()>) -> std::io::Result<PathBuf> {
    for number in 1..=MAX_COPIES {
        let numbered = if number == 1 { name.to_string() } else { format!("{name} {number}") };
        let path = folder.join(format!("{numbered}{extension}"));
        match claim(&path) {
            Ok(()) => return Ok(path),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
    Err(ErrorKind::AlreadyExists.into())
}

pub fn claim_file(path: &Path) -> std::io::Result<()> {
    std::fs::OpenOptions::new().write(true).create_new(true).open(path).map(drop)
}

pub fn same_file(a: &str, b: &str) -> bool {
    key(a) == key(b)
}

pub fn same_name(open: &str, given: &str) -> bool {
    let given = spelled(given.to_string());
    given == spelled(open.to_string()) || given == key(open)
}

pub fn key(path: &str) -> String {
    let given = Path::new(path);
    let real = given.canonicalize().ok().or_else(|| Some(given.parent()?.canonicalize().ok()?.join(given.file_name()?)));
    spelled(real.map_or_else(|| path.to_string(), |path| path.to_string_lossy().into_owned()))
}

fn spelled(text: String) -> String {
    if !cfg!(windows) {
        return text;
    }
    let slashes = text.replace('/', "\\");
    let network = slashes.strip_prefix("\\\\?\\UNC\\").map(|rest| format!("\\\\{rest}"));
    network.unwrap_or_else(|| slashes.trim_start_matches("\\\\?\\").to_string()).to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_become_folders_every_system_accepts() {
        for (given, expected) in [
            ("Café Morgenrot", "Café Morgenrot"),
            ("  Sommer / Herbst: \"Aktion\"?  ", "Sommer Herbst Aktion"),
            ("../../Windows/System32", "Windows System32"),
            ("..", FALLBACK),
            ("", FALLBACK),
            ("\u{202e}\u{200b}\n", FALLBACK),
            ("Ende...", "Ende"),
            (".versteckt", "versteckt"),
            ("CON", "Neues Video CON"),
            ("com1.txt", "Neues Video com1.txt"),
            ("Lpt9", "Neues Video Lpt9"),
            ("Computer", "Computer"),
            ("🎬 Trailer 🎉", "🎬 Trailer 🎉"),
        ] {
            assert_eq!(file_name(given), expected, "{given:?}");
        }
    }

    #[test]
    fn project_folders_get_short_whole_words() {
        for (given, expected) in [
            ("Mach daraus ein Reel für Instagram Pausen und …", "Mach daraus ein Reel für Instagram"),
            ("Café Morgenrot …", "Café Morgenrot"),
            ("Was kostet das?", "Was kostet das"),
            ("Teil 1 – ", "Teil 1"),
            ("…", FALLBACK),
            ("NUL.", "Neues Video NUL"),
            ("🎬 Trailer 🎉", "🎬 Trailer 🎉"),
        ] {
            assert_eq!(project_name(given), expected, "{given}");
        }
        assert_eq!(project_name(&"x".repeat(200)).chars().count(), PROJECT_CHARS);
    }

    #[test]
    fn long_names_stay_short_and_whole() {
        assert_eq!(file_name(&"a".repeat(200)).chars().count(), MAX_CHARS);
        let emoji = file_name(&"👩‍🚀".repeat(200));
        assert!(emoji.len() <= MAX_BYTES && !emoji.ends_with('\u{200d}'));
        assert!(!file_name(&format!("{}. x", "b".repeat(MAX_CHARS - 1))).ends_with('.'));
    }

    #[test]
    fn spellings_of_one_file_are_equal() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("Mein Video.ecproj");
        let text = file.to_string_lossy().into_owned();
        assert!(same_file(&text, &text));
        std::fs::write(&file, "x").unwrap();
        assert!(same_file(&text, &folder.path().join("./Mein Video.ecproj").to_string_lossy()));
        assert!(!same_file(&text, &folder.path().join("Anderes.ecproj").to_string_lossy()));
        if cfg!(windows) {
            assert!(same_file(&text, &text.to_uppercase()));
            assert!(same_file(&text, &text.replace('\\', "/")));
            assert!(same_file("Z:\\weg\\a.ecproj", "z:/weg/A.ecproj"));
        }
    }
}
