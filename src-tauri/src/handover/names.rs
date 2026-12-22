use std::path::Path;

pub const PROJECT_ENTRY: &str = "project.ecproj";
pub const MANIFEST_ENTRY: &str = "handover.json";
pub const MEDIA_FOLDER: &str = "Medien";
pub const FONTS_FOLDER: &str = l8engine_engine::PROJECT_FONTS_FOLDER;

const MAX_NAME_BYTES: usize = 255;
const MAX_PACKED_NAME_BYTES: usize = 120;
const KEPT_END_BYTES: usize = 24;
const MAX_PACKED_EXTENSION_BYTES: usize = 12;
const MAX_ENTRY_BYTES: usize = 1024;
const MAX_ENTRY_SEGMENTS: usize = 16;
const FALLBACK_NAME: &str = "Datei";
const FORBIDDEN: &str = "/\\:*?\"<>|\u{2215}\u{29F5}\u{FF0F}\u{FF3C}";
const DEVICES: [&str; 6] = ["CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$"];
const FONT_EXTENSIONS: [&str; 4] = ["ttf", "otf", "ttc", "otc"];
const SIDE_EXTENSIONS: [&str; 15] = ["json", "csv", "tsv", "bin", "mtl", "cube", "3dl", "csp", "cc", "ccc", "cdl", "spi1d", "spi3d", "spimtx", "ocio"];

fn is_device(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or_default().trim_end().to_uppercase();
    let numbered = ["COM", "LPT"].iter().any(|port| {
        stem.strip_prefix(port).is_some_and(|rest| {
            let mut digits = rest.chars();
            matches!((digits.next(), digits.next()), (Some('0'..='9' | '¹' | '²' | '³'), None))
        })
    });
    numbered || DEVICES.contains(&stem.as_str())
}

pub fn is_portable(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= MAX_NAME_BYTES
        && !name.starts_with(' ')
        && !name.ends_with(['.', ' '])
        && !is_device(name)
        && !name.chars().any(|c| c.is_control() || FORBIDDEN.contains(c))
}

fn shorten(text: &str) -> String {
    if text.len() <= MAX_PACKED_NAME_BYTES {
        return text.into();
    }
    let start = &text[..text.floor_char_boundary(MAX_PACKED_NAME_BYTES - KEPT_END_BYTES)];
    let end = &text[text.ceil_char_boundary(text.len() - KEPT_END_BYTES)..];
    format!("{start}{end}")
}

pub fn portable(name: &str) -> String {
    let clean: String = name.chars().map(|c| if c.is_control() || FORBIDDEN.contains(c) { '_' } else { c }).collect();
    let clean = clean.trim_start().trim_end_matches(['.', ' ']);
    let (stem, extension) = match clean.rsplit_once('.') {
        Some((stem, extension)) if !stem.is_empty() && extension.len() <= MAX_PACKED_EXTENSION_BYTES => (stem, format!(".{extension}")),
        _ => (clean, String::new()),
    };
    let stem = shorten(stem.trim_end_matches(['.', ' ']));
    let stem = if stem.is_empty() { FALLBACK_NAME } else { &stem };
    let name = format!("{stem}{extension}");
    if is_device(&name) { format!("_{name}") } else { name }
}

pub fn file_name(path: &str) -> &str {
    path.rsplit(['/', '\\', ':']).next().unwrap_or_default()
}

fn extension(name: &str) -> String {
    Path::new(name).extension().and_then(|extension| extension.to_str()).unwrap_or_default().to_ascii_lowercase()
}

pub fn is_font(name: &str) -> bool {
    FONT_EXTENSIONS.contains(&extension(name).as_str())
}

pub fn is_media(name: &str) -> bool {
    l8engine_host::is_importable(Path::new(name)) || SIDE_EXTENSIONS.contains(&extension(name).as_str())
}

pub fn is_entry(path: &str) -> bool {
    if path == PROJECT_ENTRY {
        return true;
    }
    let segments: Vec<&str> = path.split('/').collect();
    let accepted = match (segments.first(), segments.last()) {
        (Some(&MEDIA_FOLDER), Some(name)) => is_media(name),
        (Some(&FONTS_FOLDER), Some(name)) => is_font(name),
        _ => false,
    };
    accepted && path.len() <= MAX_ENTRY_BYTES && (3..=MAX_ENTRY_SEGMENTS).contains(&segments.len()) && segments.iter().all(|segment| is_portable(segment))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn portable_names_survive_every_platform_and_keep_umlauts() {
        for (name, expected) in [
            ("Müller Größe.mp4", "Müller Größe.mp4"),
            ("a:b?.mp4", "a_b_.mp4"),
            ("con.png", "_con.png"),
            ("LPT1", "_LPT1"),
            ("name. ", "name"),
            ("..", "Datei"),
            ("", "Datei"),
            ("a/b\\c.wav", "a_b_c.wav"),
        ] {
            assert_eq!(portable(name), expected, "{name:?}");
            assert!(is_portable(&portable(name)), "{name:?}");
        }
        let long = portable(&format!("{}.mov", "ä".repeat(400)));
        assert!(long.ends_with(".mov") && long.len() <= MAX_PACKED_NAME_BYTES + 4 && is_portable(&long));
        assert!(portable(&format!("{}_00042.png", "Einstellung ".repeat(20))).ends_with("_00042.png"));
        assert_eq!(portable("Kunde\u{FF0F}Film"), "Kunde_Film");
    }

    #[test]
    fn entries_only_name_known_files_inside_their_folder() {
        for path in ["project.ecproj", "Medien/1/clip.mp4", "Medien/2/0/tex/Holz.png", "Schriften/1/Font.ttf"] {
            assert!(is_entry(path), "{path}");
        }
        for path in [
            "../evil.mp4",
            "Medien/../evil.mp4",
            "Medien/1/../../evil.mp4",
            "Medien\\1\\evil.mp4",
            "Medien/1/..\\..\\evil.mp4",
            "/Medien/1/evil.mp4",
            "C:/Medien/1/evil.mp4",
            "Medien/C:/evil.mp4",
            "Medien/1/clip.mp4:stream.mp4",
            "Medien/1/CON.mp4",
            "Medien/1/com¹.mp4",
            "Medien/aux/clip.mp4",
            "Medien/1/clip.mp4.",
            "Medien/1/clip.mp4 ",
            "Medien//clip.mp4",
            "Medien/clip.mp4",
            "Medien/1/evil.exe",
            "Medien/1/evil.lnk",
            "Medien/1/desktop.ini",
            "Medien/1/evil.ttf",
            "Schriften/1/evil.dll",
            "handover.json",
            "Start.ecproj",
            "Medien/1/a\u{0}.mp4",
            "",
        ] {
            assert!(!is_entry(path), "{path:?}");
        }
        assert!(!is_entry(&format!("Medien/1/{}.mp4", "a".repeat(300))));
        assert!(!is_entry(&format!("Medien/{}clip.mp4", "1/".repeat(40))));
    }
}
