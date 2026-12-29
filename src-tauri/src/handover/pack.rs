use super::accept::MAX_PROJECT_BYTES;
use super::archive::{Fault, MAX_ENTRIES, Writer};
use super::collect::{Collector, PlannedFile};
use super::manifest::{FileRecord, FontNote, MAX_MANIFEST_BYTES, Manifest, Note};
use super::names::{MANIFEST_ENTRY, PROJECT_ENTRY, file_name, portable};
use super::progress::Progress;
use super::references::{remove_unused, strip_outputs};
use super::{Failure, Outcome, TOO_LARGE, fonts, require_space, write_failure};
use l8engine_engine::Session;
use l8engine_engine::doc_path::StoredPaths;
use l8engine_engine::project::{Project, SavedView};
use std::fs::File;
use std::path::Path;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

pub const TEMPORARY_PREFIX: &str = ".l8-uebergabe-";
const UNNAMED_PROJECT: &str = "Unbenanntes Projekt";
const MIN_HOME_CHARS: usize = 4;
const OWN_ENTRIES: u64 = 2;
const LISTED_BYTES: u64 = 180;

pub struct Source {
    project: Arc<Project>,
    path: Option<String>,
    stored: StoredPaths,
    view: SavedView,
}

impl Source {
    pub fn capture(session: &Session) -> Self {
        Self { project: session.project.clone(), path: session.path.clone(), stored: session.stored_paths.clone(), view: session.saved_view() }
    }

    fn name(&self) -> String {
        let stem = self.path.as_deref().and_then(|path| Path::new(path).file_stem()).map(|stem| stem.to_string_lossy().into_owned());
        portable(stem.as_deref().unwrap_or(UNNAMED_PROJECT))
    }
}

pub struct Plan {
    pub name: String,
    pub files: Vec<PlannedFile>,
    pub missing: Vec<String>,
    pub fonts: Vec<FontNote>,
    pub unused: usize,
    project: String,
}

impl Plan {
    pub fn new(source: &Source, used_only: bool) -> Result<Self, String> {
        let mut project = (*source.project).clone();
        let unused = if used_only { remove_unused(&mut project) } else { 0 };
        let before = project.clone();
        let mut collector = Collector::new(&source.stored);
        collector.collect(&mut project);
        strip_outputs(&mut project);
        let fonts = fonts::collect(&project, &mut collector);
        l8engine_engine::rekey_analyses(&before, &mut project);
        let project = project.to_file_json_with_view(&source.view, true).map_err(|error| error.to_string())?;
        let listed = collector.files.iter().map(|file| file.entry.len() as u64 + LISTED_BYTES).sum();
        if !fits(collector.files.len() as u64, listed, project.len() as u64) {
            return Err(TOO_LARGE.into());
        }
        Ok(Self { name: source.name(), files: collector.files, missing: collector.missing.into_iter().collect(), fonts, unused, project })
    }

    pub fn without_project(mut self) -> Result<Self, String> {
        self.project = Project::default().to_file_json().map_err(|error| error.to_string())?;
        Ok(self)
    }

    pub fn bytes(&self) -> u64 {
        self.files.iter().map(|file| file.size).sum::<u64>() + self.project.len() as u64
    }

    pub fn names_home(&self) -> bool {
        let Some(home) = std::env::home_dir().map(|home| home.to_string_lossy().to_lowercase()) else { return false };
        let project = self.project.to_lowercase();
        home.len() >= MIN_HOME_CHARS && [home.replace('\\', "\\\\"), home.replace('\\', "/")].iter().any(|path| project.contains(path))
    }
}

pub fn fits(files: u64, listed_bytes: u64, project_bytes: u64) -> bool {
    files + OWN_ENTRIES <= MAX_ENTRIES && listed_bytes <= MAX_MANIFEST_BYTES && project_bytes <= MAX_PROJECT_BYTES
}

pub fn pack(plan: &Plan, note: Note, target: &Path, progress: &mut Progress) -> Outcome<u64> {
    let folder = target.parent().filter(|folder| folder.is_dir()).ok_or("Der Zielordner wurde nicht gefunden.")?;
    let folder = &folder.canonicalize().unwrap_or_else(|_| folder.to_path_buf());
    let target = folder.join(target.file_name().unwrap_or_default());
    require_space(folder, plan.bytes())?;
    progress.begin(plan.bytes());
    let mut output = temporary_file(folder).map_err(|error| write_failure(&error))?;
    let mut writer = Writer::new(output.as_file_mut());
    let mut manifest = Manifest::new(plan.name.clone(), now(), note, plan.missing.clone(), plan.fonts.clone());
    for file in &plan.files {
        manifest.files.push(add_file(&mut writer, file, progress)?);
    }
    let size = plan.project.len() as u64;
    let sha256 =
        writer.add(PROJECT_ENTRY, size, &mut plan.project.as_bytes(), &mut |bytes| progress.advance(bytes)).map_err(|fault| explain(fault, PROJECT_ENTRY))?;
    manifest.files.push(FileRecord { path: PROJECT_ENTRY.into(), size, sha256 });
    let description = serde_json::to_vec_pretty(&manifest).map_err(|error| error.to_string())?;
    if description.len() as u64 > MAX_MANIFEST_BYTES {
        return Err(TOO_LARGE.into());
    }
    writer
        .add(MANIFEST_ENTRY, description.len() as u64, &mut description.as_slice(), &mut |_| progress.advance(0))
        .map_err(|fault| explain(fault, MANIFEST_ENTRY))?;
    writer.finish().map_err(|error| write_failure(&error))?;
    output.as_file().sync_all().map_err(|error| write_failure(&error))?;
    let bytes = output.as_file().metadata().map_err(|error| write_failure(&error))?.len();
    output.persist(&target).map_err(|error| write_failure(&error.error))?;
    Ok(bytes)
}

fn temporary_file(folder: &Path) -> std::io::Result<tempfile::NamedTempFile> {
    let mut builder = tempfile::Builder::new();
    builder.prefix(TEMPORARY_PREFIX);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        builder.permissions(std::fs::Permissions::from_mode(0o666));
    }
    builder.tempfile_in(folder)
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |elapsed| elapsed.as_secs())
}

fn add_file(writer: &mut Writer<&mut File>, file: &PlannedFile, progress: &mut Progress) -> Outcome<FileRecord> {
    let label = file_name(&file.entry);
    let unreadable = |error| explain(Fault::Read(error), label);
    let mut input = File::open(&file.source).map_err(unreadable)?;
    let before = input.metadata().map_err(unreadable)?;
    let size = before.len();
    let sha256 = writer.add(&file.entry, size, &mut input, &mut |bytes| progress.advance(bytes)).map_err(|fault| explain(fault, label))?;
    let after = input.metadata().map_err(unreadable)?;
    if after.len() != size || after.modified().ok() != before.modified().ok() {
        return Err(explain(Fault::Changed, label));
    }
    Ok(FileRecord { path: file.entry.clone(), size, sha256 })
}

fn explain(fault: Fault, label: &str) -> Failure {
    match fault {
        Fault::Cancelled => Failure::Cancelled,
        Fault::Read(error) => format!("„{label}“ konnte nicht gelesen werden: {error}").into(),
        Fault::Write(error) => write_failure(&error),
        Fault::Changed | Fault::Damaged => format!("„{label}“ wurde während des Packens geändert. Bitte erneut übergeben.").into(),
    }
}
