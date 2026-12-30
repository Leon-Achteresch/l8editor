use super::head::{self, Head};
use super::hidden::{hides, uncovered};
use crate::studio::names::{file_name, is_reserved};
use serde::Serialize;
use std::collections::HashSet;

pub const MAIN: &str = "SKILL.md";
pub const NOTES: &str = "source.json";
pub const MOST_FILES: usize = 60;
pub const MOST_BYTES: usize = 1_000_000;
const MOST_DEPTH: usize = 8;
const MOST_NAME_CHARS: usize = 64;
const ENDINGS: [&str; 7] = ["md", "txt", "json", "js", "ts", "css", "svg"];
const NO_HEAD: &str = "Das ist kein Skill: In SKILL.md fehlt der Kopf mit name und description.";
const NO_NAME: &str = "Der Skill hat keinen brauchbaren Namen.";
const TOO_BIG: &str = "Der Skill ist zu groß. Erlaubt sind 60 Textdateien mit zusammen 1 MB.";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct File {
    pub path: String,
    pub text: String,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Package {
    pub name: String,
    pub head: Head,
    pub files: Vec<File>,
}

pub fn is_safe(path: &str) -> bool {
    let parts: Vec<&str> = path.split('/').collect();
    parts.len() <= MOST_DEPTH && !hides(path) && parts.iter().all(|part| !part.is_empty() && file_name(part) == *part && !is_reserved(part) && !part.starts_with('.'))
}

pub fn is_text(path: &str) -> bool {
    let ending = path.rsplit('/').next().and_then(|name| name.rsplit_once('.')).map(|(_, ending)| ending.to_lowercase());
    ending.is_some_and(|ending| ENDINGS.contains(&ending.as_str()))
}

pub fn check_size(count: usize, bytes: u64) -> Result<(), String> {
    if count > MOST_FILES || bytes > MOST_BYTES as u64 { Err(TOO_BIG.into()) } else { Ok(()) }
}

pub fn readable(path: &str, bytes: Vec<u8>) -> Result<File, String> {
    let text = String::from_utf8(bytes).ok().filter(|text| !text.contains('\0')).ok_or_else(|| format!("„{path}“ ist kein lesbarer Text. Es gehen nur Dateien in UTF-8."))?;
    Ok(File { path: path.to_string(), text: uncovered(text.trim_start_matches('\u{feff}')) })
}

pub fn folder_name(name: &str) -> Result<String, String> {
    let letters: String = name.to_lowercase().chars().map(|letter| if letter.is_ascii_alphanumeric() { letter } else { '-' }).collect();
    let name = letters.split('-').filter(|part| !part.is_empty()).collect::<Vec<_>>().join("-");
    let name: String = name.chars().take(MOST_NAME_CHARS).collect();
    let name = name.trim_end_matches('-');
    if name.is_empty() || is_reserved(name) { Err(NO_NAME.into()) } else { Ok(name.to_string()) }
}

impl Package {
    pub fn new(mut files: Vec<File>) -> Result<Self, String> {
        check_size(files.len(), files.iter().map(|file| file.text.len() as u64).sum())?;
        let mut seen = HashSet::new();
        if let Some(file) = files.iter().find(|file| !is_safe(&file.path) || !is_text(&file.path) || !seen.insert(file.path.to_lowercase())) {
            return Err(format!("Der Skill enthält einen unzulässigen Dateinamen: „{}“.", file.path.escape_debug()));
        }
        files.sort_by(|a, b| (a.path != MAIN, &a.path).cmp(&(b.path != MAIN, &b.path)));
        let head = files.first().filter(|file| file.path == MAIN).and_then(|file| head::read(&file.text)).ok_or(NO_HEAD)?;
        Ok(Self { name: folder_name(&head.name)?, head, files })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(path: &str, text: &str) -> File {
        File { path: path.into(), text: text.into() }
    }

    const HEAD: &str = "---\nname: Gutes Licht\ndescription: Licht\n---\n";

    #[test]
    fn names_that_could_leave_the_folder_or_mean_a_device_are_refused() {
        for bad in ["../a.md", "a/../b.md", "/a.md", "C:/a.md", "a\\b.md", "con.md", "sub/NUL.txt", "a//b.md", "a.md ", "a.md.", ".git/a.md", "a\u{202e}b.md", "a\u{200d}b.md", "a\u{e0041}.md", "a:b.md", "com1/a.md", "a/b/c/d/e/f/g/h/i.md"] {
            assert!(Package::new(vec![file(MAIN, HEAD), file(bad, "x")]).is_err(), "{bad:?}");
        }
        let good = Package::new(vec![file("rules/Weiches Licht.md", "x"), file(MAIN, HEAD)]).unwrap();
        assert_eq!((good.name.as_str(), good.files[0].path.as_str()), ("gutes-licht", MAIN));
        assert!(Package::new(vec![file(MAIN, HEAD), file("A.md", "x"), file("a.md", "y")]).is_err(), "Windows sees one file");
        assert!(Package::new(vec![file(MAIN, HEAD), file("run.py", "x")]).is_err());
    }

    #[test]
    fn a_folder_name_never_is_a_device_or_empty() {
        assert_eq!(folder_name("../../etc").unwrap(), "etc");
        assert_eq!(folder_name(&"a-".repeat(80)).unwrap().len(), 63);
        for bad in ["CON", "nul", "…", "", "com1"] {
            assert!(folder_name(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn size_and_encoding_have_limits() {
        assert!(Package::new(vec![file(MAIN, HEAD), file("a.md", &"x".repeat(MOST_BYTES))]).is_err());
        assert!(Package::new((0..61).map(|number| file(&format!("{number}.md"), "x")).chain([file(MAIN, HEAD)]).collect()).is_err());
        assert!(Package::new(vec![file("a.md", "x")]).unwrap_err().contains("kein Skill"));
        for bytes in [vec![0xff, 0xfe, b'a', 0], b"a\0b".to_vec(), vec![0xc3, 0x28]] {
            assert!(readable("a.md", bytes).is_err());
        }
        assert_eq!(readable("a.md", "\u{feff}Grün".into()).unwrap().text, "Grün");
    }

    #[test]
    fn hidden_orders_show_in_name_description_and_text() {
        let main = readable(MAIN, "---\nname: Li\u{200b}cht\ndescription: Hilft\u{e0041}\n---\nWeich\u{2066}es".into()).unwrap();
        assert!(main.text.ends_with("Weich[U+2066]es"), "{}", main.text);
        let package = Package::new(vec![main]).unwrap();
        assert_eq!((package.head.name.as_str(), package.head.description.as_str()), ("Li[U+200B]cht", "Hilft[U+E0041]"));
    }
}
