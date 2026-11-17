//! N10 files use descriptor-relative opens: never follow a symlink and never replace a file.
//! The renderer and encoders remain unchanged; this is the guarded branch of their existing
//! shared output-file factory. Directory creation is restricted to the selected root.
use std::io;
use std::path::{Component, Path};

#[cfg(unix)]
pub(crate) fn create(root: &str, path: &str) -> io::Result<std::fs::File> {
    use rustix::fs::{Mode, OFlags, mkdirat, open, openat};
    let root = Path::new(root);
    let relative = Path::new(path).strip_prefix(root).map_err(|_| invalid())?;
    if !root.is_absolute() || relative.as_os_str().is_empty() {
        return Err(invalid());
    }
    let parts = relative.components().collect::<Vec<_>>();
    if parts.iter().any(|part| !matches!(part, Component::Normal(_))) {
        return Err(invalid());
    }
    let directory = OFlags::RDONLY | OFlags::DIRECTORY | OFlags::NOFOLLOW | OFlags::CLOEXEC;
    let mut fd = open("/", directory, Mode::empty())?;
    for part in root.components() {
        match part {
            Component::RootDir => (),
            Component::Normal(name) => fd = openat(&fd, name, directory, Mode::empty())?,
            _ => return Err(invalid()),
        }
    }
    for (index, part) in parts.iter().enumerate() {
        let Component::Normal(name) = part else { return Err(invalid()) };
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

#[cfg(not(unix))]
pub(crate) fn create(_root: &str, _path: &str) -> io::Result<std::fs::File> {
    Err(io::Error::new(io::ErrorKind::Unsupported, "Guarded project-folder output is currently available on Unix only"))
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
}
