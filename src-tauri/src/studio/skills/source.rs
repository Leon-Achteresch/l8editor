use std::path::{Component, Path, PathBuf, Prefix};

const GITHUB: &str = "github.com";
const RAW: &str = "raw.githubusercontent.com";
const DIRECTORY: [&str; 2] = ["skills.sh", "www.skills.sh"];
const MOST_CHARS: usize = 500;
pub const WRONG_LINK: &str = "Diesen Link kenne ich nicht. Es gehen Links zu GitHub, Links von skills.sh und eigene Ordner.";

#[derive(Clone, Debug, PartialEq)]
pub enum Wanted {
    Folder(String),
    Named(String),
    Any,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Source {
    Remote { owner: String, repo: String, reference: Option<String>, wanted: Wanted },
    Local(PathBuf),
}

fn is_name(part: &str) -> bool {
    !part.is_empty() && part.len() <= 100 && part != "." && part != ".." && part.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
}

fn is_reference(part: &str) -> bool {
    is_name(part) && !part.starts_with('-') && !part.contains("..")
}

fn decoded(part: &str) -> Option<String> {
    let bytes = part.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut at = 0;
    while at < bytes.len() {
        if bytes[at] == b'%' {
            out.push(u8::from_str_radix(part.get(at + 1..at + 3)?, 16).ok()?);
            at += 3;
        } else {
            out.push(bytes[at]);
            at += 1;
        }
    }
    String::from_utf8(out).ok()
}

fn folder(parts: &[String]) -> Option<Wanted> {
    let parts = match parts.split_last() {
        Some((last, above)) if last.eq_ignore_ascii_case(super::package::MAIN) => above,
        _ => parts,
    };
    let fits = parts.iter().all(|part| !part.is_empty() && part != "." && part != ".." && !part.contains(['/', '\\', '\0', '?', '#']));
    fits.then(|| if parts.is_empty() { Wanted::Folder(String::new()) } else { Wanted::Folder(parts.join("/")) })
}

fn climbs(link: &str) -> bool {
    link.to_lowercase().replace("%2e", ".").split(['/', '\\']).any(|part| part == "..")
}

fn remote(link: &str) -> Option<Source> {
    if climbs(link) {
        return None;
    }
    let url = reqwest::Url::parse(link).ok()?;
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() || url.port().is_some() {
        return None;
    }
    let host = url.host_str()?;
    let parts: Vec<String> = url.path_segments()?.filter(|part| !part.is_empty()).map(decoded).collect::<Option<_>>()?;
    let (owner, repo) = (parts.first()?.clone(), parts.get(1)?.trim_end_matches(".git").to_string());
    if !is_name(&owner) || !is_name(&repo) {
        return None;
    }
    let rest = &parts[2..];
    let at = |reference: &String, path: &[String]| Some((Some(reference.clone()).filter(|name| is_reference(name))?, folder(path)?));
    let (reference, wanted) = match host {
        RAW => {
            let (reference, wanted) = at(rest.first()?, &rest[1..])?;
            (Some(reference), wanted)
        }
        GITHUB => match rest {
            [] => (None, Wanted::Any),
            [kind, reference, path @ ..] if kind == "tree" || kind == "blob" => {
                let (reference, wanted) = at(reference, path)?;
                (Some(reference), if path.is_empty() { Wanted::Any } else { wanted })
            }
            _ => return None,
        },
        host if DIRECTORY.contains(&host) => match rest {
            [] => (None, Wanted::Any),
            [skill] if is_name(skill) => (None, Wanted::Named(skill.clone())),
            _ => return None,
        },
        _ => return None,
    };
    Some(Source::Remote { owner, repo, reference, wanted })
}

fn local(text: &str) -> Option<Source> {
    let path = Path::new(text);
    let elsewhere = matches!(path.components().next(), Some(Component::Prefix(prefix)) if !matches!(prefix.kind(), Prefix::Disk(_)));
    if !path.is_absolute() || elsewhere {
        return None;
    }
    let folder = if path.file_name().is_some_and(|name| name.eq_ignore_ascii_case(super::package::MAIN)) { path.parent()? } else { path };
    folder.is_dir().then(|| Source::Local(folder.to_path_buf()))
}

pub fn is_remote(text: &str) -> bool {
    text.chars().count() <= MOST_CHARS && remote(text).is_some()
}

pub fn read(text: &str) -> Result<Source, String> {
    let text = text.trim().trim_matches('"');
    if text.chars().count() > MOST_CHARS {
        return Err(WRONG_LINK.into());
    }
    remote(text).or_else(|| local(text)).ok_or_else(|| WRONG_LINK.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn from(link: &str) -> Option<(Option<String>, Wanted)> {
        match read(link).ok()? {
            Source::Remote { owner, repo, reference, wanted } => {
                assert_eq!((owner.as_str(), repo.as_str()), ("anna", "skills"));
                Some((reference, wanted))
            }
            Source::Local(_) => None,
        }
    }

    #[test]
    fn every_known_link_leads_to_a_skill() {
        let folder = |path: &str| Wanted::Folder(path.into());
        assert_eq!(from("https://github.com/anna/skills.git"), Some((None, Wanted::Any)));
        assert_eq!(from(" https://github.com/anna/skills/tree/main/video/licht/ "), Some((Some("main".into()), folder("video/licht"))));
        assert_eq!(from("https://github.com/anna/skills/blob/main/licht%20neu/SKILL.md"), Some((Some("main".into()), folder("licht neu"))));
        assert_eq!(from("https://github.com/anna/skills/blob/main/SKILL.md?plain=1#kopf"), Some((Some("main".into()), folder(""))));
        assert_eq!(from("https://raw.githubusercontent.com/anna/skills/v1.2/licht/SKILL.md"), Some((Some("v1.2".into()), folder("licht"))));
        assert_eq!(from("https://www.skills.sh/anna/skills/licht"), Some((None, Wanted::Named("licht".into()))));
    }

    #[test]
    fn other_hosts_and_tricks_are_refused() {
        for link in [
            "http://github.com/anna/skills", "https://github.com.evil.example/anna/skills", "https://user@github.com/anna/skills", "https://github.com:8443/anna/skills",
            "https://github.com/anna/skills/tree/main/%2e%2e/x", "https://github.com/anna/skills/tree/main/a%2Fb", "https://github.com/anna", "https://github.com/anna/skills/releases/latest",
            "https://gist.github.com/anna/skills", "file:///c:/x", "ftp://github.com/a/b", "https://skills.sh/a/b/c/d", "skills", "../skills", "https://github.com/anna/skills/tree/..%2f/x", "", "\\\\127.0.0.1\\c$", "//127.0.0.1/c$", "\\\\?\\C:\\Windows", "\\\\.\\C:",
        ] {
            assert_eq!(read(link), Err(WRONG_LINK.into()), "{link}");
        }
    }

    #[test]
    fn an_own_folder_or_its_file_is_fine() {
        let place = tempfile::tempdir().unwrap();
        std::fs::write(place.path().join("SKILL.md"), "").unwrap();
        for path in [place.path().to_path_buf(), place.path().join("SKILL.md")] {
            assert_eq!(read(&path.to_string_lossy()), Ok(Source::Local(place.path().to_path_buf())));
        }
    }
}
