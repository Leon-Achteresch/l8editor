use std::path::{Path, PathBuf};

pub use craft_docpath::Refused;

const LOOKALIKES: [(char, &str); 4] = [('\u{FF3C}', "%EF%BC%BC"), ('\u{FF0F}', "%EF%BC%8F"), ('\u{2215}', "%E2%88%95"), ('\u{29F5}', "%E2%A7%B5")];
const PRIVATE_USE: std::ops::RangeInclusive<char> = '\u{E000}'..='\u{F8FF}';

pub fn resolve(stored: &str, document: Option<&Path>) -> Result<PathBuf, Refused> {
    let folder = document.map(Path::to_string_lossy).unwrap_or_default();
    let free = PRIVATE_USE.filter(|c| !stored.contains(*c) && !folder.contains(*c));
    let stand_ins: Vec<_> = LOOKALIKES.into_iter().zip(free).collect();
    let is_url = stored.get(..5).is_some_and(|scheme| scheme.eq_ignore_ascii_case("file:"));
    let mut plain = stored.to_string();
    for ((lookalike, escaped), stand_in) in &stand_ins {
        plain = plain.replace(*lookalike, &stand_in.to_string());
        if is_url {
            plain = plain.replace(escaped, &stand_in.to_string()).replace(&escaped.to_ascii_lowercase(), &stand_in.to_string());
        }
    }
    let resolved = craft_docpath::resolve(&plain, document)?;
    if plain == stored {
        return Ok(resolved);
    }
    let resolved = resolved.into_os_string().into_string().map_err(|_| Refused::Invalid)?;
    let named = stand_ins.iter().fold(resolved, |path, ((lookalike, _), stand_in)| path.replace(*stand_in, &lookalike.to_string()));
    Ok(PathBuf::from(named))
}

pub fn resolve_absolute(stored: &str, document: Option<&Path>) -> Result<PathBuf, Refused> {
    resolve(stored, document).and_then(|path| if path.is_absolute() { Ok(path) } else { Err(Refused::Invalid) })
}

pub fn leaves_this_computer(stored: &str) -> bool {
    let stored = stored.trim();
    let rooted = stored.replace('\\', "/");
    match resolve(stored, None) {
        Ok(_) => false,
        Err(Refused::Network | Refused::Device) => true,
        Err(_) => rooted.starts_with("//") || rooted.starts_with("/??/"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn characters_that_only_look_like_separators_are_part_of_a_name() {
        let document = Path::new(if cfg!(windows) { r"C:\曲／集\p.ecproj" } else { "/曲／集/p.ecproj" });
        let folder = document.parent().unwrap();
        for name in ["曲／歌手.png", "a＼b.png", "1∕2.png", "x⧵y.png", "AC⧸DC.png", "eins：zwei？.png", "\u{E000}／\u{E001}.png"] {
            assert_eq!(resolve_absolute(name, Some(document)), Ok(folder.join(name)), "{name}");
            let full = folder.join(name);
            assert_eq!(resolve_absolute(&full.to_string_lossy(), None), Ok(full.clone()), "{name}");
        }
        let url = if cfg!(windows) { "file:///C:/x/a%EF%BC%8Fb%ef%bc%8fc.png" } else { "file:///x/a%EF%BC%8Fb%ef%bc%8fc.png" };
        assert_eq!(resolve_absolute(url, None).unwrap().file_name().unwrap(), "a／b／c.png");
    }

    #[test]
    fn they_open_no_way_to_another_computer() {
        for stored in [
            r"\\ser／ver\share\a.png",
            r"\\ server\share\a.png",
            "// server/share/a.png",
            r"\\?\UNC\server\share\a.png",
            r"\\.\server\a.png",
            " \\\\server\\share\\a.png",
        ] {
            assert!(leaves_this_computer(stored), "{stored}");
        }
        for stored in [
            r"\\server\share\..\a.png",
            r"\\server\share\x\..\..\a.png",
            r"\/server\share\..\a.png",
            "//server/share/../a.png",
            "\\\\server\\share\\a\u{7f}.png",
            "\\\\server\\share\\a\u{1}.png",
            r"\\server\share\a.png::$DATA",
            r"\\ server\share\..\a.png",
            r"\\?\UNC\server\share\..\a.png",
            r"\??\UNC\server\share\a.png",
        ] {
            assert!(resolve(stored, None).is_err() && leaves_this_computer(stored), "{stored:?}");
        }
        for stored in [
            "C:/x/../a.png",
            r"\\?\D:\x\a.png",
            "../a.png",
            "a.png::$DATA",
            "／／server／share／a.png",
            "＼＼server＼share＼a.png",
            "a.png",
            "C:/x/a.png",
            "TITLE \"x\"\n// text",
        ] {
            assert!(!leaves_this_computer(stored), "{stored}");
        }
        let document = Path::new(if cfg!(windows) { r"C:\x\p.ecproj" } else { "/x/p.ecproj" });
        let named = resolve_absolute("／／server／share／a.png", Some(document)).unwrap();
        assert_eq!(named.parent(), document.parent());
    }
}
