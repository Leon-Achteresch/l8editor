//! N10 files never follow a link and never replace a file: descriptor-relative opens on Unix, and
//! on Windows handles that keep every folder of the path in place until the file exists.
//! The renderer and encoders remain unchanged; this is the guarded branch of their existing
//! shared output-file factory. Directory creation is restricted to the selected root, and
//! so is the staging folder a finished file is moved from.
use std::io;
#[cfg(any(unix, windows))]
use std::path::Component;
use std::path::Path;

#[cfg(windows)]
use crate::staging::move_new;
#[cfg(unix)]
use crate::staging::patiently;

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
fn folder(root: &str, path: &Path) -> io::Result<(std::os::fd::OwnedFd, String)> {
    use rustix::fs::{Mode, OFlags, mkdirat, open, openat};
    let root = Path::new(root);
    let parts = parts(root, path)?;
    let directory = OFlags::RDONLY | OFlags::DIRECTORY | OFlags::NOFOLLOW | OFlags::CLOEXEC;
    let mut fd = open("/", directory, Mode::empty())?;
    for part in root.components() {
        match part {
            Component::RootDir => (),
            Component::Normal(name) => fd = openat(&fd, name, directory, Mode::empty())?,
            _ => return Err(invalid()),
        }
    }
    let (name, folders) = parts.split_last().ok_or_else(invalid)?;
    for name in folders {
        match mkdirat(&fd, *name, Mode::from_raw_mode(0o755)) {
            Ok(()) | Err(rustix::io::Errno::EXIST) => (),
            Err(error) => return Err(error.into()),
        }
        fd = openat(&fd, *name, directory, Mode::empty())?;
    }
    Ok((fd, (*name).to_string()))
}

#[cfg(unix)]
fn create_at(folder: &std::os::fd::OwnedFd, name: &str) -> io::Result<std::fs::File> {
    use rustix::fs::{Mode, OFlags, openat};
    let new = OFlags::WRONLY | OFlags::CREATE | OFlags::EXCL | OFlags::NOFOLLOW | OFlags::CLOEXEC;
    Ok(openat(folder, name, new, Mode::from_raw_mode(0o644))?.into())
}

#[cfg(unix)]
pub(crate) fn create(root: &str, path: &Path) -> io::Result<std::fs::File> {
    let (folder, name) = folder(root, path)?;
    create_at(&folder, &name)
}

#[cfg(unix)]
pub(crate) fn publish(root: &str, source: &Path, destination: &Path) -> io::Result<()> {
    let (from, source) = folder(root, source)?;
    let (to, name) = folder(root, destination)?;
    match rustix::fs::linkat(&from, source.as_str(), &to, name.as_str(), rustix::fs::AtFlags::empty()) {
        Ok(()) => {
            let _ = rustix::fs::unlinkat(&from, source.as_str(), rustix::fs::AtFlags::empty());
            return Ok(());
        }
        Err(rustix::io::Errno::EXIST) => return Err(rustix::io::Errno::EXIST.into()),
        Err(_) => drop(create_at(&to, &name)?),
    }
    patiently(|| Ok(rustix::fs::renameat(&from, source.as_str(), &to, name.as_str())?)).inspect_err(|_| {
        if rustix::fs::statat(&to, name.as_str(), rustix::fs::AtFlags::SYMLINK_NOFOLLOW).is_ok_and(|found| found.st_size == 0) {
            let _ = rustix::fs::unlinkat(&to, name.as_str(), rustix::fs::AtFlags::empty());
        }
    })
}

#[cfg(windows)]
const OPEN_REPARSE_POINT: u32 = 0x0020_0000;

#[cfg(windows)]
fn folder(root: &str, path: &Path) -> io::Result<(Vec<std::fs::File>, std::path::PathBuf)> {
    use std::os::windows::fs::OpenOptionsExt;
    const TRAVERSE_AND_READ_ATTRIBUTES: u32 = 0x20 | 0x80;
    const SHARE_WITHOUT_DELETE: u32 = 0x1 | 0x2;
    const BACKUP_SEMANTICS: u32 = 0x0200_0000;
    let hold = |folder: &Path, flags: u32| {
        let handle = std::fs::OpenOptions::new()
            .access_mode(TRAVERSE_AND_READ_ATTRIBUTES)
            .share_mode(SHARE_WITHOUT_DELETE)
            .custom_flags(BACKUP_SEMANTICS | flags)
            .open(folder)?;
        if handle.metadata()?.is_dir() { Ok(handle) } else { Err(invalid()) }
    };
    let parts = parts(Path::new(root), path)?;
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
    Ok((held, place))
}

#[cfg(windows)]
fn create_at(place: &Path) -> io::Result<std::fs::File> {
    use std::os::windows::fs::OpenOptionsExt;
    let file = std::fs::OpenOptions::new().write(true).create_new(true).custom_flags(OPEN_REPARSE_POINT).open(place)?;
    let created = same_file::Handle::from_file(file.try_clone()?)?;
    if leads_to_itself(place)? && same_file::Handle::from_path(place)? == created { Ok(file) } else { Err(invalid()) }
}

#[cfg(windows)]
pub(crate) fn create(root: &str, path: &Path) -> io::Result<std::fs::File> {
    let (_held, place) = folder(root, path)?;
    create_at(&place)
}

#[cfg(windows)]
pub(crate) fn publish(root: &str, source: &Path, destination: &Path) -> io::Result<()> {
    let (_held_source, source) = folder(root, source)?;
    let (_held_destination, place) = folder(root, destination)?;
    move_new(&source, &place)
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

#[cfg(any(unix, windows))]
pub(crate) fn prepare(root: &str, path: &Path) -> io::Result<()> {
    folder(root, path)?;
    match std::fs::symlink_metadata(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
        Ok(_) => Err(io::Error::new(io::ErrorKind::AlreadyExists, format!("{} already exists", path.display()))),
    }
}

#[cfg(not(any(unix, windows)))]
pub(crate) fn prepare(_root: &str, _path: &Path) -> io::Result<()> {
    Err(io::Error::new(io::ErrorKind::Unsupported, "Guarded project-folder output needs a local filesystem"))
}

#[cfg(not(any(unix, windows)))]
pub(crate) fn create(root: &str, path: &Path) -> io::Result<std::fs::File> {
    prepare(root, path).and_then(|()| Err(invalid()))
}

#[cfg(not(any(unix, windows)))]
pub(crate) fn publish(root: &str, _source: &Path, destination: &Path) -> io::Result<()> {
    prepare(root, destination)
}

fn invalid() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, "Invalid guarded output path")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_finished_file_moves_to_its_place_but_never_onto_another_file() {
        let base = std::env::temp_dir().canonicalize().unwrap();
        let base = Path::new(base.to_str().unwrap().trim_start_matches(r"\\?\")).join(format!("l8-guarded-publish-{}", std::process::id()));
        std::fs::create_dir(&base).unwrap();
        let root = base.to_str().unwrap();
        for text in [b"one", b"two"] {
            use std::io::Write;
            create(root, &base.join("staging/1")).unwrap().write_all(text).unwrap();
            let moved = publish(root, &base.join("staging/1"), &base.join("titles/de/title.png"));
            assert_eq!(moved.is_ok(), text == b"one");
        }
        assert_eq!(std::fs::read(base.join("titles/de/title.png")).unwrap(), b"one");
        assert_eq!(std::fs::read(base.join("staging/1")).unwrap(), b"two");
        assert!(publish(root, &base.join("staging/1"), &base.join("../escape.png")).is_err());
        assert!(publish(root, &base.join("staging/2"), &base.join("missing.png")).is_err());
        assert!(!base.join("missing.png").exists());
        std::fs::remove_dir_all(base).unwrap();
    }

    #[test]
    #[cfg(unix)]
    fn creates_only_new_files_and_refuses_symlinked_parents_and_traversal() {
        let root = std::env::temp_dir().canonicalize().unwrap().join(format!("l8-guarded-output-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let path = root.join("titles/de/title.png");
        let root_text = root.to_str().unwrap();
        use std::io::Write;
        create(root_text, &path).unwrap().write_all(b"original").unwrap();
        assert!(create(root_text, &path).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"original");
        std::os::unix::fs::symlink(root.join("titles"), root.join("alias")).unwrap();
        assert!(create(root_text, &root.join("alias/escape.png")).is_err());
        assert!(create(root_text, &root.join("../escape.png")).is_err());
        assert!(create(root_text, &root.join("new/../escape.png")).is_err());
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
        let at = |relative: &str| create(root_text, &root.join(relative));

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
        assert!(create("relative", Path::new(r"relative\title.png")).is_err());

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
