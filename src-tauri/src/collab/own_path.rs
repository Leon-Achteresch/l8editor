use l8engine_engine::project::Project;
use serde_json::Value;

pub const OWN_FILE: &str = "Diese Änderung nennt eine Datei auf deinem Rechner. Dateien fügt in der Sitzung nur ein, wer sie gestartet hat.";
const FILE_LINK: &str = "file:/";
const PERSONAL_FOLDERS: [&str; 12] = ["/users/", "/home/", "/volumes/", "/private/", "/root/", "/mnt/", "/media/", "/run/", "/tmp/", "/var/", "/opt/", "/srv/"];
const ENDS_A_PATH: [char; 8] = ['"', '<', '>', '|', '*', '?', '\n', '\r'];

pub fn names_own_file(params: &Value, shared: impl FnOnce() -> Project) -> bool {
    let mut found = vec![];
    collect(params, &mut found);
    if found.is_empty() {
        return false;
    }
    let shared = serde_json::to_string(&shared()).unwrap_or_default();
    found.iter().any(|path| !(shared.contains(*path) || shared.contains(escaped(path).trim_matches('"'))))
}

fn escaped(text: &str) -> String {
    serde_json::to_string(text).unwrap_or_default()
}

fn collect<'a>(value: &'a Value, found: &mut Vec<&'a str>) {
    match value {
        Value::String(text) => found.extend(full_paths(text)),
        Value::Array(values) => values.iter().for_each(|value| collect(value, found)),
        Value::Object(fields) => fields.iter().for_each(|(name, value)| {
            found.extend(full_paths(name));
            collect(value, found);
        }),
        _ => {}
    }
}

fn full_paths(text: &str) -> impl Iterator<Item = &str> {
    text.char_indices().filter(|(at, _)| begins_a_path(&text[..*at], &text[*at..])).map(|(at, _)| {
        let path = &text[at..];
        path[..path.find(ENDS_A_PATH).unwrap_or(path.len())].trim_end_matches(['\\', ' '])
    })
}

fn begins_a_path(before: &str, text: &str) -> bool {
    let previous = before.chars().next_back();
    if previous.is_some_and(char::is_alphanumeric) {
        return false;
    }
    let bytes = text.as_bytes();
    let slash = |at: usize| matches!(bytes.get(at), Some(b'/' | b'\\'));
    let named = |at: usize| text.get(at..).and_then(|rest| rest.chars().next()).is_some_and(|letter| letter.is_alphanumeric() || "._-$?".contains(letter));
    let begins = |start: &str| text.get(..start.len()).is_some_and(|head| head.eq_ignore_ascii_case(start));
    if bytes[0].is_ascii_alphabetic() {
        return bytes.get(1) == Some(&b':') && slash(2) || begins(FILE_LINK);
    }
    let alone = before.trim_end().is_empty() || previous.is_some_and(|letter| "\"'`([{=,;".contains(letter));
    let folder = |at: usize| {
        text.get(at..).and_then(|rest| rest.split_once(['/', '\\'])).is_some_and(|(name, _)| !name.is_empty() && !name.contains(char::is_whitespace))
    };
    match bytes[0] {
        b'~' => slash(1) && named(2),
        b'\\' => slash(1) && named(2) || alone && named(1) && folder(1),
        b'/' if slash(1) => alone && named(2) && folder(2),
        b'/' => PERSONAL_FOLDERS.iter().any(|folder| begins(folder)) || alone && named(1) && folder(1),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use l8engine_engine::project::{Item, ItemId, ItemKind};
    use serde_json::json;

    #[test]
    fn every_full_path_is_found_wherever_it_stands() {
        let nested = json!({"path":"C:\\Users\\anna\\look.cube"}).to_string();
        let texts = [
            r"C:\Users\anna\look.cube",
            "d:/Filme/a.mov",
            r"\\server\share\a.png",
            "//server/share/a.png",
            r"\\?\C:\a.png",
            "file:///Users/anna/a.png",
            "FILE://server/a.png",
            "~/Bilder/a.png",
            "/Users/anna/a.png",
            "/srv/a.png",
            "/daten/anna/a.png",
            r"\Daten\a.png",
            "siehe C:\\Users\\anna\\a.png",
            "siehe /home/anna/a.png",
            "a = \"//server/share/a.png\"",
            "footage('/daten/a.png')",
            nested.as_str(),
        ];
        for text in texts {
            assert!(names_own_file(&json!(text), Project::default), "{text}");
            assert!(names_own_file(&json!({"steps":[{"params":{"values":[1, {"value":text}]}}]}), Project::default), "{text}");
            assert!(names_own_file(&json!({ text: 1 }), Project::default), "{text}");
        }
    }

    #[test]
    fn everything_else_a_guest_writes_goes_through() {
        let texts = [
            "",
            "transform/opacity",
            "effects/ec.color.lut/lut",
            "look.cube",
            "https://example.com/a/b",
            "Preis: 5 € / Stück",
            "und/oder",
            "und / oder / nie",
            "// wackelt nur am Anfang\nwiggle(2, 30) // a/b",
            "a / b / c",
            "time * 2 / 3 / 4",
            "Seite 1/2",
            "Zeile\\nZeile",
            "Verhältnis 16:9",
            "ä~ö",
            "/",
            "//",
            "\\",
        ];
        for text in texts {
            assert!(!names_own_file(&json!({ "value": text }), || unreachable!()), "{text}");
        }
    }

    #[test]
    fn a_path_the_shared_project_already_contains_may_be_named_again() {
        let shared = || {
            let mut project = Project::default();
            let item = Item {
                id: ItemId(1),
                name: r"Aus C:\Projekt neu\a.png".into(),
                label: Default::default(),
                comment: String::new(),
                parent: None,
                kind: ItemKind::Folder,
                proxy: None,
            };
            project.items.insert(item.id, item);
            project
        };
        let nested = json!({"value":r"C:\Projekt neu\a.png"}).to_string();
        for known in [r"C:\Projekt neu\a.png", r"Jetzt aus C:\Projekt neu\a.png", nested.as_str()] {
            assert!(!names_own_file(&json!(known), shared), "{known}");
        }
        for own in [r"C:\Projekt neu\b.png", r"C:\Projekt neu\a.png und C:\Projekt neu\b.png", r"D:\Projekt neu\a.png"] {
            assert!(names_own_file(&json!(own), shared), "{own}");
        }
    }
}
