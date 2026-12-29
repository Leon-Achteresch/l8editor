use super::archive::{Archive, Fault};
use super::manifest::Manifest;
use super::names::{MANIFEST_ENTRY, PROJECT_ENTRY, portable};
use super::pack::TEMPORARY_PREFIX;
use super::progress::Progress;
use super::references::localize;
use super::{DAMAGED, Failure, Outcome, require_space, write_failure};
use l8engine_engine::project::{Project, SavedView, saved_view};
use std::collections::HashSet;
use std::fs::{self, File, OpenOptions};
use std::io;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub const MAX_PROJECT_BYTES: u64 = 512 << 20;
const MAX_VERSIONS: usize = 1000;
const RENAME_ATTEMPTS: usize = 20;
const RENAME_PAUSE: Duration = Duration::from_millis(100);

pub struct Package {
    archive: Archive<File>,
    pub manifest: Manifest,
}

impl Package {
    pub fn open(path: &Path) -> Result<Self, String> {
        let file = File::open(path).map_err(|error| format!("Das Paket konnte nicht gelesen werden: {error}"))?;
        let mut archive = Archive::open(file).ok_or(DAMAGED)?;
        let manifest = Manifest::read(&mut archive)?;
        Ok(Self { archive, manifest })
    }

    pub fn accept(mut self, folder: &Path, progress: &mut Progress) -> Outcome<PathBuf> {
        let folder = std::path::absolute(folder).ok().filter(|folder| folder.is_dir()).ok_or("Der Zielordner wurde nicht gefunden.")?;
        let (project, view) = self.project()?;
        require_space(&folder, self.manifest.bytes())?;
        progress.begin(self.manifest.bytes());
        let staging = temporary_folder(&folder).map_err(|error| write_failure(&error))?;
        self.extract(staging.path(), progress)?;
        self.publish(&project, &view, staging.path(), &folder)
    }

    fn project(&mut self) -> Result<(Project, SavedView), String> {
        let (data, sha256) = self.archive.read(PROJECT_ENTRY, MAX_PROJECT_BYTES).map_err(|_| DAMAGED)?;
        let intact = self.manifest.files.iter().any(|file| file.path == PROJECT_ENTRY && file.sha256 == sha256);
        let text = String::from_utf8(data).ok().filter(|_| intact).ok_or(DAMAGED)?;
        let (mut project, _) = Project::from_json_repaired(&text).map_err(|error| format!("Das Projekt im Paket kann nicht geöffnet werden: {error}"))?;
        l8engine_engine::upgrade_effects(&mut project);
        Ok((project, saved_view(&text)))
    }

    fn extract(&mut self, root: &Path, progress: &mut Progress) -> Outcome<()> {
        for file in self.manifest.files.iter().filter(|file| file.path != PROJECT_ENTRY) {
            let target = file.path.split('/').fold(root.to_path_buf(), |path, segment| path.join(segment));
            if let Some(folder) = target.parent() {
                fs::create_dir_all(folder).map_err(|error| write_failure(&error))?;
            }
            let mut output = OpenOptions::new().write(true).create_new(true).open(&target).map_err(|error| write_failure(&error))?;
            let sha256 = self.archive.extract(&file.path, &mut output, &mut |bytes| progress.advance(bytes)).map_err(explain)?;
            if sha256 != file.sha256 {
                return Err(DAMAGED.into());
            }
        }
        Ok(())
    }

    fn publish(&self, project: &Project, view: &SavedView, staging: &Path, folder: &Path) -> Outcome<PathBuf> {
        let name = portable(&self.manifest.name);
        let packed: HashSet<&str> = self.manifest.files.iter().map(|file| file.path.as_str()).collect();
        let description = serde_json::to_vec_pretty(&self.manifest.without_files()).map_err(|error| error.to_string())?;
        let document_name = format!("{name}.ecproj");
        write(&staging.join(MANIFEST_ENTRY), &description)?;
        for version in 1..=MAX_VERSIONS {
            let root = folder.join(if version == 1 { name.clone() } else { format!("{name} {version}") });
            if fs::symlink_metadata(&root).is_ok() {
                continue;
            }
            let document = root.join(&document_name);
            let mut placed = project.clone();
            localize(&mut placed, &packed, &root, &document);
            l8engine_engine::rekey_analyses(project, &mut placed);
            let text = placed.to_file_json_with_view(view, false).map_err(|error| error.to_string())?;
            write(&staging.join(&document_name), text.as_bytes())?;
            match rename(staging, &root) {
                Ok(()) => return Ok(document),
                Err(_) if fs::symlink_metadata(&root).is_ok() => {}
                Err(error) => return Err(write_failure(&error)),
            }
        }
        Err("Im Zielordner liegen schon zu viele Fassungen dieses Projekts.".into())
    }
}

fn write(path: &Path, data: &[u8]) -> Outcome<()> {
    fs::write(path, data).map_err(|error| write_failure(&error))
}

fn temporary_folder(folder: &Path) -> io::Result<tempfile::TempDir> {
    let mut builder = tempfile::Builder::new();
    builder.prefix(TEMPORARY_PREFIX);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        builder.permissions(fs::Permissions::from_mode(0o777));
    }
    builder.tempdir_in(folder)
}

fn rename(from: &Path, to: &Path) -> io::Result<()> {
    let mut attempt = 1;
    loop {
        match fs::rename(from, to) {
            Err(error) if error.kind() == io::ErrorKind::PermissionDenied && attempt < RENAME_ATTEMPTS && fs::symlink_metadata(to).is_err() => {
                attempt += 1;
                std::thread::sleep(RENAME_PAUSE);
            }
            result => return result,
        }
    }
}

fn explain(fault: Fault) -> Failure {
    match fault {
        Fault::Cancelled => Failure::Cancelled,
        Fault::Read(error) => format!("Das Paket konnte nicht gelesen werden: {error}").into(),
        Fault::Write(error) => write_failure(&error),
        Fault::Changed | Fault::Damaged => DAMAGED.into(),
    }
}
