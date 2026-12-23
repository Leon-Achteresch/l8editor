//! N10 files never follow a link and never replace a file: descriptor-relative opens on Unix, and
//! on Windows handles that keep every folder of the path in place until the file exists.
//! The renderer and encoders remain unchanged; this is the guarded branch of their existing
//! shared output-file factory. Directory creation is restricted to the selected root.
use std::io;
#[cfg(any(unix, windows))]
use std::path::{Component, Path};

#[cfg(any(unix, windows))]
fn parts<'a>(root: &Path, path: &'a Path) -> io::Result<Vec<&'a str>> {
    let relative = path.strip_prefix(root).map_err(|_| invalid())?;
    let parts = relative
        .components()
        .map(|part| match part {
            Component::Normal(name) => name.to_str().filter(|name| l8engine_project::render_queue::portable_name(name)).ok_or_else(invalid),
            _ => Err(invalid()),
        })
        .collect::<io::Result<Vec<_>>>()?;
    if root.is_absolute() && !parts.is_empty() { Ok(parts) } else { Err(invalid()) }
}

#[cfg(unix)]
pub(crate) fn create(root: &str, path: &str) -> io::Result<std::fs::File> {
    use rustix::fs::{Mode, OFlags, mkdirat, open, openat};
    let root = Path::new(root);
    let parts = parts(root, Path::new(path))?;
    let directory = OFlags::RDONLY | OFlags::DIRECTORY | OFlags::NOFOLLOW | OFlags::CLOEXEC;
    let mut fd = open("/", directory, Mode::empty())?;
    for part in root.components() {
        match part {
            Component::RootDir => (),
            Component::Normal(name) => fd = openat(&fd, name, directory, Mode::empty())?,
            _ => return Err(invalid()),
        }
    }
    for (index, name) in parts.iter().enumerate() {
        if index + 1 == parts.len() {
            return Ok(
                openat(&fd, *name, OFlags::WRONLY | OFlags::CREATE | OFlags::EXCL | OFlags::NOFOLLOW | OFlags::CLOEXEC, Mode::from_raw_mode(0o644))?.into()
            );
        }
        match mkdirat(&fd, *name, Mode::from_raw_mode(0o755)) {
            Ok(()) | Err(rustix::io::Errno::EXIST) => (),
            Err(error) => return Err(error.into()),
        }
        fd = openat(&fd, *name, directory, Mode::empty())?;
    }
    Err(invalid())
}

#[cfg(windows)]
pub(crate) fn create(root: &str, path: &str) -> io::Result<std::fs::File> {
    use std::os::windows::fs::OpenOptionsExt;
    const TRAVERSE_AND_READ_ATTRIBUTES: u32 = 0x20 | 0x80;
    const SHARE_WITHOUT_DELETE: u32 = 0x1 | 0x2;
    const OPEN_REPARSE_POINT: u32 = 0x0020_0000;
    const BACKUP_SEMANTICS: u32 = 0x0200_0000;
    let hold = |folder: &Path, flags: u32| {
        let handle = std::fs::OpenOptions::new()
            .access_mode(TRAVERSE_AND_READ_ATTRIBUTES)
            .share_mode(SHARE_WITHOUT_DELETE)
            .custom_flags(BACKUP_SEMANTICS | flags)
            .open(folder)?;
        if handle.metadata()?.is_dir() { Ok(handle) } else { Err(invalid()) }
    };
    let parts = parts(Path::new(root), Path::new(path))?;
    let (name, folders) = parts.split_last().ok_or_else(invalid)?;
    let mut place = verbatim(root);
    let mut held = vec![hold(&place, 0)?];
    if !leads_to_itself(&place)? {
        return Err(invalid());
    }
    for folder in folders {
        place.push(folder);
        match std::fs::create_dir(&place) {
            Err(error) if error.kind() != io::ErrorKind::AlreadyExists => return Err(error),
            _ => held.push(hold(&place, OPEN_REPARSE_POINT)?),
        }
    }
    if !leads_to_itself(&place)? {
        return Err(invalid());
    }
    place.push(name);
    let file = std::fs::OpenOptions::new().write(true).create_new(true).custom_flags(OPEN_REPARSE_POINT).open(&place)?;
    let created = same_file::Handle::from_file(file.try_clone()?)?;
    if leads_to_itself(&place)? && same_file::Handle::from_path(&place)? == created { Ok(file) } else { Err(invalid()) }
}

#[cfg(windows)]
fn leads_to_itself(place: &Path) -> io::Result<bool> {
    let name = |path: &Path| path.to_string_lossy().trim_end_matches('\\').to_lowercase();
    Ok(name(&place.canonicalize()?) == name(place))
}

#[cfg(windows)]
fn verbatim(root: &str) -> std::path::PathBuf {
    match root.strip_prefix(r"\\") {
        Some(share) => format!(r"\\?\UNC\{share}").into(),
        None => format!(r"\\?\{root}").into(),
    }
}

#[cfg(not(any(unix, windows)))]
pub(crate) fn create(_root: &str, _path: &str) -> io::Result<std::fs::File> {
    Err(io::Error::new(io::ErrorKind::Unsupported, "Guarded project-folder output needs a local filesystem"))
}

fn invalid() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, "Invalid guarded output path")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[cfg(unix)]
    fn creates_only_new_files_and_refuses_symlinked_parents_and_traversal() {
        let root = std::env::temp_dir().canonicalize().unwrap().join(format!("l8-guarded-output-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let path = root.join("titles/de/title.png");
        let root_text = root.to_str().unwrap();
        use std::io::Write;
        create(root_text, path.to_str().unwrap()).unwrap().write_all(b"original").unwrap();
        assert!(create(root_text, path.to_str().unwrap()).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"original");
        std::os::unix::fs::symlink(root.join("titles"), root.join("alias")).unwrap();
        assert!(create(root_text, root.join("alias/escape.png").to_str().unwrap()).is_err());
        assert!(create(root_text, root.join("../escape.png").to_str().unwrap()).is_err());
        assert!(create(root_text, root.join("new/../escape.png").to_str().unwrap()).is_err());
        assert!(!root.join("new").exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[cfg(windows)]
    fn creates_only_new_files_and_refuses_junctions_traversal_streams_and_devices() {
        use std::io::Write;
        let junction = |link: &Path, target: &Path| {
            let made = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(link).arg(target).output().unwrap();
            assert!(made.status.success(), "{}", String::from_utf8_lossy(&made.stderr));
        };
        let temp = std::env::temp_dir().canonicalize().unwrap();
        let base = Path::new(temp.to_str().unwrap().trim_start_matches(r"\\?\")).join(format!("l8-guarded-output-{}", std::process::id()));
        let root = base.join("root");
        std::fs::create_dir_all(&root).unwrap();
        let root_text = root.to_str().unwrap();
        let at = |relative: &str| create(root_text, root.join(relative).to_str().unwrap());

        at(r"titles\de\title.png").unwrap().write_all(b"original").unwrap();
        assert!(at(r"titles\de\title.png").is_err());
        assert!(at(r"titles\de\TITLE.png").is_err());
        assert_eq!(std::fs::read(root.join(r"titles\de\title.png")).unwrap(), b"original");
        at(r"TITLES\De\second.png").unwrap();
        assert!(root.join(r"titles\de\second.png").is_file());
        let deep = format!(r"{0}\{0}\{0}\last.png", "n".repeat(120));
        at(&deep).unwrap();

        junction(&root.join("alias"), &root.join("titles"));
        assert!(at(r"alias\escape.png").is_err());
        assert!(!root.join(r"titles\escape.png").exists());
        for name in [r"..\escape.png", r"new\..\escape.png", r"new\title.png:stream", r"new\CON", r"new\nul.png", r"new\com1.txt", r"new\dot.", r"new\space "] {
            assert!(at(name).is_err(), "{name}");
        }
        assert!(!root.join("new").exists() && !base.join("escape.png").exists());
        assert!(at(r"titles\de\title.png:stream").is_err());
        assert!(create("relative", r"relative\title.png").is_err());

        let short = root.join("LONGFO~1");
        std::fs::create_dir(root.join("Long folder name")).unwrap();
        if short.is_dir() {
            assert!(at(r"LONGFO~1\title.png").is_err());
            assert_eq!(std::fs::read_dir(&short).unwrap().count(), 0);
        }

        let moved = base.join("moved");
        std::fs::rename(&root, &moved).unwrap();
        junction(&root, &moved);
        assert!(at("redirected.png").is_err());
        assert!(!moved.join("redirected.png").exists());
        std::fs::remove_dir(&root).unwrap();
        std::fs::remove_dir_all(base).unwrap();
    }
}
