//! File access confinement for automation (`l8engine-cli mcp --automation-read-root DIR
//! --automation-write-root DIR`, as in PhotoCraft): an agent may only read files under a read
//! root (or a write root) and only write under a write root.
//!
//! Every engine command an agent runs ([`crate::Backend::exec`], also each step of an
//! `engine.batch`) is checked before it runs: its file parameters must be absolute paths inside
//! the roots (symbolic links resolved, no `..`), any other absolute path in its parameters too,
//! and commands that write to a file they are not given (Save, Increment and Save, rendering the
//! Render Queue) are checked against where they would write. Queueing a render without naming
//! its output needs a saved project, because the default output of an unsaved one is the home
//! folder. In a headless session the footage and other files a project or an imported file names
//! are read only inside the roots ([`ConfinedFootage`], [`ConfinedServices`]). Commands that run
//! code or open other applications (scripts, ScriptUI panels and the events that reach them,
//! Execute File, Reveal in Finder…) are refused while confined, as is granting scripts the file
//! and network access the user withheld.

use std::path::{Component, Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use l8engine_engine::Services;
use l8engine_engine::commands::scripts::windows_unsafe_name;
use l8engine_engine::project::render_queue::{OutputFormat, TemplateVars, expand_template};
use l8engine_engine::project::{Footage, ItemId};
use l8engine_engine::raster::{AuxChannels, Image};
use l8engine_engine::render::{FloatCurve, FootageSource};
use l8engine_engine::time::Tick;
use serde_json::Value;

use crate::{Error, Result};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Access {
    Read,
    Write,
}

/// The folders an agent may read and write.
#[derive(Clone, Debug)]
pub struct Confinement {
    read: Vec<PathBuf>,
    write: Vec<PathBuf>,
    named_read: Vec<PathBuf>,
    named_write: Vec<PathBuf>,
    by_name: bool,
}

/// Commands that run code, act outside the project or open other applications, besides the
/// commands that run scripts ([`l8engine_engine::commands::scripts::RUNS_SCRIPTS`]).
const REFUSED: &[&str] = &[
    "file.installScript",
    "file.installScriptUIPanel",
    "file.uninstallScript",
    // A ScriptUI panel's script runs when the panel opens, when an event reaches one of its
    // controls, and when one of its `app.scheduleTask` tasks comes due.
    "window.scriptPanel",
    "window.restoreScriptPanels",
    "script.runTasks",
    "scriptui.click",
    "scriptui.set",
    "scriptui.mouse",
    "scriptui.close",
    "file.executeFile",
    "file.revealInFinder",
    "file.watchFolder",
    "file.watchFolder.poll",
    "layer.openSource",
    "help.revealLogFile",
    "file.autoSave",
];

/// Commands that read files named by these parameters.
const READS: &[(&str, &[&str])] = &[
    ("file.open", &["path"]),
    ("file.openRecent", &["path"]),
    ("file.import", &["path", "paths"]),
    ("file.importMultiple", &["paths"]),
    ("file.importRecent", &["path"]),
    ("file.importLottie", &["path"]),
    ("file.importTimeline", &["path"]),
    ("file.replaceFootage", &["path"]),
    ("file.relinkFootage", &["folder"]),
    ("file.setProxy", &["path"]),
    ("anim.applyPreset", &["path"]),
    ("anim.applyRecentPreset", &["path"]),
    ("keys.rpfCameraImport", &["path"]),
    ("view.importGuides", &["path"]),
    ("shortcuts.import", &["path"]),
    ("effect.plugins.load", &["path", "folder"]),
    ("mediaBrowser.go", &["path"]),
    ("mediaBrowser.addFavorite", &["path"]),
    // #1243: these read the files they are given but were missing, so a relative path went
    // unchecked.
    ("essential.templateInfo", &["path"]),
    ("file.importProject", &["path"]),
    ("footage.relink", &["path"]),
    ("layer.newModel", &["path"]),
    ("color.adjust", &["lut"]),
    ("mediaBrowser.fileInfo", &["path"]),
    ("mediaBrowser.list", &["path"]),
    ("mediaBrowser.import", &["paths"]),
    ("mediaBrowser.removeFavorite", &["path"]),
    ("face.model.install", &["path"]),
    ("roto.model.install", &["path"]),
    // Looks up what the file at `path` is (writable roots are readable too).
    ("file.checkOutput", &["path"]),
    // Reads the template at `path`; what it writes is in `MIXED_WRITES`.
    ("templates.create", &["path"]),
    ("variants.plan", &["folder"]),
    ("scene3d.model", &["path"]),
    ("scene3d.template", &["path"]),
    ("view.customRgb", &["icc"]),
];

/// Commands that read some parameters (listed in [`READS`]) and write others.
const MIXED_WRITES: &[(&str, &[&str])] = &[("templates.create", &["projectPath", "footageDir"])];

/// Commands that write files named by these parameters.
const WRITES: &[(&str, &[&str])] = &[
    ("audio.speechMix", &["path"]),
    ("camera.exportBlender", &["path"]),
    ("file.save", &["path"]),
    ("file.saveAs", &["path"]),
    ("file.saveCopy", &["path"]),
    ("file.saveCopyAsXml", &["path"]),
    ("file.collectFiles", &["folder"]),
    // This query checks a proposed write destination, so it follows write confinement.
    ("file.checkOutput", &["path"]),
    ("file.exportLottie", &["path"]),
    ("comp.saveFrameAs", &["path"]),
    ("comp.saveFrameAsPsd", &["path"]),
    ("comp.saveFrameAsExr", &["path"]),
    ("anim.savePreset", &["path"]),
    ("view.exportGuides", &["path"]),
    ("render.saveCurrentPreview", &["path"]),
    ("render.preRender", &["output"]),
    ("essential.exportTemplate", &["path"]),
    ("shortcuts.export", &["path"]),
    ("renderQueue.add", &["output", "path"]),
    ("file.exportTimeline", &["path"]),
    // `path` / `output` may also be a file-name template, as for render.preRender.
    ("file.createProxy", &["path", "output"]),
    ("anim.saveEffectValues", &["path"]),
    ("variants.queue", &["folder"]),
    ("contentFill.generate", &["outputDir"]),
    ("layer.newContentAwareFill", &["outputDir"]),
    ("essential.importTemplate", &["path"]),
    ("renderQueue.setOverflowFolders", &["folders"]),
];

/// Commands that write where they are not told: the project's file, the Render Queue's outputs.
const IMPLICIT_WRITES: &[&str] = &["file.save", "file.incrementAndSave", "renderQueue.render", "render.preRender"];

const EXPORT: &str = "renderQueue.export";
const OUTSIDE: &str = "it is outside the automation roots";
const UNRESOLVED: &str = "it can't be resolved";

const WRITES_BESIDE_THE_PROJECT: &[&str] = &["contentFill.generate", "layer.newContentAwareFill"];

/// Commands that queue a render, whose output defaults to the project's folder when not given.
const QUEUES_AN_OUTPUT: &[&str] = &["renderQueue.add", "render.preRender", "file.createProxy"];

/// What must be looked up before an implicitly writing command may run.
#[derive(Debug, PartialEq, Eq)]
pub enum Lookup {
    /// The open project's file (`project.summary` → `path`).
    ProjectFile,
    /// Every output of the queued Render Queue items (`renderQueue.list`).
    RenderOutputs,
    /// Whether the open project has a file (`project.summary` → `path`): a render queued without
    /// `output` (Render Queue, Pre-render, Create Proxy) writes beside it, or to the home folder
    /// before the first save.
    QueueDefault,
}

impl Confinement {
    /// Roots that must exist (each resolved to its real path). With no write root nothing may be
    /// written; write roots may also be read.
    pub fn new(given_read: &[PathBuf], given_write: &[PathBuf]) -> Result<Self> {
        let real = |p: &PathBuf| p.canonicalize().map_err(|e| Error::BadArgs(format!("automation root {}: {e}", p.display())));
        let read = given_read.iter().map(real).collect::<Result<Vec<_>>>()?;
        let write = given_write.iter().map(real).collect::<Result<Vec<_>>>()?;
        let named = |given: &[PathBuf], real: &[PathBuf]| given.iter().chain(real).map(|p| spelling(p)).collect();
        Ok(Self { named_read: named(given_read, &read), named_write: named(given_write, &write), read, write, by_name: false })
    }

    pub fn by_name(self) -> Self {
        Self { by_name: true, ..self }
    }

    fn roots(&self, access: Access) -> impl Iterator<Item = &PathBuf> {
        let read = if access == Access::Read { &self.read[..] } else { &[] };
        read.iter().chain(&self.write)
    }

    fn named_roots(&self, access: Access) -> impl Iterator<Item = &PathBuf> {
        let read = if access == Access::Read { &self.named_read[..] } else { &[] };
        read.iter().chain(&self.named_write)
    }

    /// `path` resolved, if it is inside the roots for `access`.
    pub fn check(&self, path: &str, access: Access) -> Result<PathBuf> {
        let denied = |why: &str| {
            let kind = if access == Access::Read { "read" } else { "write" };
            let roots: Vec<String> = self.roots(access).map(|r| r.display().to_string()).collect();
            let roots = if roots.is_empty() { "none".to_string() } else { roots.join(", ") };
            Error::BadArgs(format!("cannot {kind} `{path}`: {why} (automation {kind} roots: {roots})"))
        };
        let p = Path::new(path);
        if !p.is_absolute() {
            return Err(denied("give an absolute path"));
        }
        let named = spelling(p);
        if p.components().chain(named.components()).any(|c| matches!(c, Component::ParentDir)) {
            return Err(denied("`..` is not allowed"));
        }
        if !self.named_roots(access).any(|r| named.starts_with(r)) {
            return Err(denied(OUTSIDE));
        }
        if cfg!(windows) && named.components().any(|c| matches!(c, Component::Normal(name) if windows_unsafe_name(&name.to_string_lossy()))) {
            return Err(denied(UNRESOLVED));
        }
        if self.by_name {
            return Ok(named);
        }
        let real = resolve(p).ok_or_else(|| denied(UNRESOLVED))?;
        if self.roots(access).any(|r| real.starts_with(r)) { Ok(real) } else { Err(denied(OUTSIDE)) }
    }

    /// Check engine command `id` with `params` before it runs. Returns what must still be looked
    /// up and passed to [`Confinement::check_lookup`] for commands that write implicitly.
    pub fn check_command(&self, id: &str, params: &Value) -> Result<Vec<Lookup>> {
        if REFUSED.contains(&id) || l8engine_engine::commands::scripts::RUNS_SCRIPTS.contains(&id) {
            return Err(Error::BadArgs(format!("`{id}` is not available while file access is confined (--automation-read-root/--automation-write-root)")));
        }
        // Scripts can't grant themselves the access the user withheld
        // (`l8engine_engine::prefs::Scripting::same_permissions`), and neither may a confined
        // agent: `prefs.set` saves the settings file, so a script run long after this session
        // would still have it. (`prefs.reset` only puts the defaults back, which grant nothing.)
        if id == "prefs.set" && prefs_keys(params).iter().any(|k| is_scripting_pref(k)) {
            return Err(Error::BadArgs(
                "`prefs.set`: the Scripting settings decide what a script may do, so they can't be changed while file access is confined".into(),
            ));
        }
        if id == "engine.batch" {
            for step in params.get("steps").and_then(Value::as_array).into_iter().flatten() {
                let Some(inner) = step.get("command").or_else(|| step.get("id")).and_then(Value::as_str) else { continue };
                let inner_params = step.get("params").cloned().unwrap_or(Value::Null);
                let named = keys_of(READS, inner).or_else(|| keys_of(WRITES, inner)).unwrap_or(&[]);
                let mixed = keys_of(MIXED_WRITES, inner).unwrap_or(&[]);
                // A step's `$N` reference is resolved only as the batch runs: never for a file.
                if has_reference(&inner_params) || named.iter().chain(mixed).filter_map(|k| inner_params.get(*k)).any(has_reference) {
                    return Err(Error::BadArgs(format!("`{inner}` in a batch: file paths can't be `$N` references while file access is confined")));
                }
                if !self.check_command(inner, &inner_params)?.is_empty() {
                    return Err(Error::BadArgs(format!("`{inner}` writes to its project's or queue's files: run it on its own while file access is confined")));
                }
            }
            return Ok(vec![]);
        }
        if id == EXPORT {
            let jobs = match params.get("jobs") {
                Some(jobs) => jobs.as_array().ok_or_else(|| Error::BadArgs(format!("`{id}`: `jobs` must be a list of exports")))?.iter().collect(),
                None => vec![params],
            };
            for job in jobs {
                self.check_export(id, job)?;
            }
        }
        let (named, access) = match (keys_of(WRITES, id), keys_of(READS, id)) {
            (Some(k), _) => (k, Access::Write),
            (None, Some(k)) => (k, Access::Read),
            (None, None) if id.starts_with("renderQueue.") || id == "prefs.set" => (&[][..], Access::Write),
            (None, None) => (&[][..], Access::Read),
        };
        // Whether one of them is a file: not a Render Queue template, whose own output is relative
        // and resolved like one the agent never gave, and not an array, which the commands that
        // take a single output read as nothing at all.
        let mut gave_a_file = false;
        for key in named {
            let Some(v) = params.get(*key).filter(|v| !v.is_null()) else { continue };
            let paths: Vec<&Value> = match v {
                Value::Array(a) => a.iter().collect(),
                v => vec![v],
            };
            for p in paths {
                // A Render Queue output may name a template instead of a file.
                match p.as_str() {
                    Some(s) if matches!(id, "render.preRender" | "file.createProxy") && !looks_like_path(s) => {}
                    Some(s) if id == "view.customRgb" && s.trim().is_empty() => {}
                    Some(s) => {
                        gave_a_file |= v.is_string();
                        self.check(s, access)?;
                    }
                    None => return Err(Error::BadArgs(format!("`{id}`: `{key}` must be a path"))),
                }
            }
        }
        // Parameters of a reading command that it writes to.
        let mixed = keys_of(MIXED_WRITES, id).unwrap_or(&[]);
        for key in mixed {
            if let Some(p) = params.get(*key).filter(|v| !v.is_null()) {
                let p = p.as_str().ok_or_else(|| Error::BadArgs(format!("`{id}`: `{key}` must be a path")))?;
                self.check(p, Access::Write)?;
            }
        }
        // Any other absolute path the command is given.
        let named: Vec<&str> = named.iter().chain(mixed).copied().collect();
        let mut other = vec![];
        absolute_strings(params, &named, &mut other);
        for s in other {
            self.check(&s, access)?;
        }
        // An entry of a recent list by index is a path the agent didn't give.
        if matches!(id, "file.openRecent" | "file.importRecent" | "anim.applyRecentPreset" | "mediaBrowser.go" | "mediaBrowser.list") && !gave_a_file {
            return Err(Error::BadArgs(format!("`{id}`: give `path` while file access is confined")));
        }
        let mut lookups = vec![];
        // An output the agent did not name is derived from where the project sits: the Default
        // Output Folder preference when that is set, beside the project file otherwise — and the
        // home folder when the project has never been saved, outside every root (#2479). Only
        // that last case is certainly outside, and reading the preference here would duplicate
        // the engine's precedence, so an unsaved project is told to name its output instead.
        if QUEUES_AN_OUTPUT.contains(&id) && !gave_a_file {
            lookups.push(Lookup::QueueDefault);
        }
        if IMPLICIT_WRITES.contains(&id) && !(gave_a_file && id == "file.save") {
            lookups.push(if id == "file.save" || id == "file.incrementAndSave" { Lookup::ProjectFile } else { Lookup::RenderOutputs });
        }
        if WRITES_BESIDE_THE_PROJECT.contains(&id) && !gave_a_file {
            lookups.push(Lookup::ProjectFile);
        }
        Ok(lookups)
    }

    fn check_export(&self, id: &str, job: &Value) -> Result<()> {
        let outputs = job.get("outputs").and_then(Value::as_array).ok_or_else(|| Error::BadArgs(format!("`{id}`: `outputs` must be a list of files")))?;
        for output in outputs {
            let path = output.get("output").and_then(Value::as_str).ok_or_else(|| Error::BadArgs(format!("`{id}`: every output needs a file")))?;
            if has_placeholder(path) {
                return Err(Error::BadArgs(format!("cannot write `{path}`: name the file without placeholders while file access is confined")));
            }
            self.check(path, Access::Write)?;
        }
        Ok(())
    }

    /// Check what a [`Lookup`] found: `project.summary` or `renderQueue.list`'s result.
    pub fn check_lookup(&self, lookup: &Lookup, found: &Value) -> Result<()> {
        match lookup {
            Lookup::ProjectFile => match found.get("path").and_then(Value::as_str) {
                // Increment and Save writes beside it.
                Some(p) => self.check(p, Access::Write).map(drop),
                None => Err(Error::BadArgs("the project has no file yet: give `path` (Save As) inside an automation write root".into())),
            },
            // A saved project's default output sits beside it, and rendering checks it then.
            Lookup::QueueDefault => match found.get("path").and_then(Value::as_str) {
                Some(_) => Ok(()),
                None => Err(Error::BadArgs(
                    "the project has no file yet, so the default output would go to the home folder: give `output` inside an automation write root, or save the project inside one first".into(),
                )),
            },
            Lookup::RenderOutputs => {
                let items = found.get("items").or(Some(found)).and_then(Value::as_array).cloned().unwrap_or_default();
                for it in items.iter().filter(|it| it.get("render").and_then(Value::as_bool) != Some(false)) {
                    let extra = it.get("extraOutputs").and_then(Value::as_array).into_iter().flatten().map(|o| o.get("outputPath"));
                    for p in std::iter::once(it.get("outputPath")).chain(extra).chain([it.get("logPath")]).flatten() {
                        if let Some(p) = p.as_str() {
                            self.check(p, Access::Write)?;
                        }
                    }
                }
                Ok(())
            }
        }
    }
}

/// The session's footage, read only inside the read roots (#2131 F-11, "Indirect reads"). The
/// commands an agent runs are checked by the paths they are given, but a project opened or
/// imported from a read root names its own footage, which is read when it renders: a file
/// outside the roots shows as missing footage instead.
pub struct ConfinedFootage {
    inner: Arc<dyn FootageSource>,
    confinement: Confinement,
}

impl ConfinedFootage {
    pub fn new(inner: Arc<dyn FootageSource>, confinement: Confinement) -> Self {
        Self { inner, confinement }
    }

    /// Whether every file of `f` (its file and each frame of a sequence) is inside the roots.
    /// Checked on every read, not remembered: a symbolic link inside a root can be pointed
    /// elsewhere after it was first read.
    fn inside(&self, f: &Footage) -> bool {
        std::iter::once(&f.path).chain(&f.sequence).filter(|p| !p.is_empty()).all(|p| self.confinement.check(p, Access::Read).is_ok())
    }
}

impl FootageSource for ConfinedFootage {
    fn frame(&self, item: ItemId, footage: &Footage, t: Tick) -> Option<Arc<Image>> {
        self.inside(footage).then(|| self.inner.frame(item, footage, t)).flatten()
    }
    fn frame_at_size(&self, item: ItemId, footage: &Footage, t: Tick, width: u32, height: u32) -> Option<Arc<Image>> {
        self.inside(footage).then(|| self.inner.frame_at_size(item, footage, t, width, height)).flatten()
    }
    fn frame_with(&self, item: ItemId, footage: &Footage, t: Tick, size: Option<(u32, u32)>, float: FloatCurve) -> Option<Arc<Image>> {
        self.inside(footage).then(|| self.inner.frame_with(item, footage, t, size, float)).flatten()
    }
    fn audio(&self, item: ItemId, footage: &Footage, t: Tick, frames: usize, rate: u32) -> Option<Vec<f32>> {
        self.inside(footage).then(|| self.inner.audio(item, footage, t, frames, rate)).flatten()
    }
    fn aux(&self, item: ItemId, footage: &Footage, t: Tick) -> Option<Arc<AuxChannels>> {
        self.inside(footage).then(|| self.inner.aux(item, footage, t)).flatten()
    }
    fn model(&self, item: ItemId, footage: &Footage) -> Option<Arc<l8engine_model::Model>> {
        self.inside(footage).then(|| self.inner.model(item, footage)).flatten()
    }
    fn vector_frame(&self, item: ItemId, footage: &Footage, scale: f64) -> Option<Arc<Image>> {
        self.inside(footage).then(|| self.inner.vector_frame(item, footage, scale)).flatten()
    }
    /// Says why footage outside the roots shows nothing, so the agent can act on it.
    fn problem(&self, footage: &Footage) -> Option<String> {
        if !self.inside(footage) {
            return Some(format!("{} is outside the automation read roots, so it is not read", footage.path));
        }
        self.inner.problem(footage)
    }
    fn set_cache_budget(&self, bytes: usize) {
        self.inner.set_cache_budget(bytes)
    }
    fn purge(&self) {
        self.inner.purge()
    }
    fn forget(&self, path: &str) {
        self.inner.forget(path)
    }
    fn set_conform_folder(&self, folder: Option<PathBuf>) {
        self.inner.set_conform_folder(folder)
    }
    fn cache_budget(&self) -> Option<usize> {
        self.inner.cache_budget()
    }
    fn cancellable(&self, cancel: &Arc<AtomicBool>, f: &mut dyn FnMut()) {
        self.inner.cancellable(cancel, f)
    }
    fn called_off(&self) -> bool {
        self.inner.called_off()
    }
}

/// The session's file reads, only inside the read roots: what a project or an imported file
/// pulls in by itself (an SVG's or Lottie's images, a timeline's media) is checked like a path
/// the agent gives. Its file writes stay inside the write roots, whichever command makes them.
pub struct ConfinedServices {
    inner: Arc<dyn Services>,
    confinement: Confinement,
    confines_reads: bool,
}

impl ConfinedServices {
    pub fn new(inner: Arc<dyn Services>, confinement: Confinement) -> Self {
        Self { inner, confinement, confines_reads: true }
    }

    pub fn writes_only(inner: Arc<dyn Services>, confinement: Confinement) -> Self {
        Self { inner, confinement, confines_reads: false }
    }

    fn inside(&self, path: &str) -> bool {
        !self.confines_reads || self.confinement.check(path, Access::Read).is_ok()
    }

    fn permit(&self, path: &str, access: Access) -> std::io::Result<()> {
        self.confinement.check(path, access).map(drop).map_err(|e| std::io::Error::new(std::io::ErrorKind::PermissionDenied, e.to_string()))
    }
}

impl Services for ConfinedServices {
    fn read_file(&self, path: &str) -> std::io::Result<Vec<u8>> {
        if self.confines_reads {
            self.permit(path, Access::Read)?;
        }
        self.inner.read_file(path)
    }
    fn write_file(&self, path: &str, data: &[u8]) -> std::io::Result<()> {
        self.permit(path, Access::Write)?;
        self.inner.write_file(path, data)
    }
    fn exists(&self, path: &str) -> bool {
        self.inside(path) && self.inner.exists(path)
    }
    fn stamp(&self, path: &str) -> Option<(u64, u128)> {
        if self.inside(path) { self.inner.stamp(path) } else { None }
    }
    fn store_file(&self, path: &str, data: &[u8]) -> std::io::Result<()> {
        self.permit(path, Access::Write)?;
        self.inner.store_file(path, data)
    }
    fn list_dir(&self, dir: &str) -> Vec<String> {
        if self.inside(dir) { self.inner.list_dir(dir) } else { vec![] }
    }
    fn is_dir(&self, path: &str) -> bool {
        self.inside(path) && self.inner.is_dir(path)
    }
    fn full_path(&self, path: &str) -> Option<String> {
        self.inner.full_path(path)
    }
    fn allows_reference(&self, value: &Value) -> bool {
        !names_files(value)
    }
}

/// Whether a `prefs.set` key reaches the Scripting page. `Prefs::set` turns the key into a JSON
/// pointer (`key.replace('.', "/")`), so `scripting/allowScriptsWriteFiles` resolves as well as
/// the dotted spelling, and the page on its own replaces every setting on it.
fn is_scripting_pref(key: &str) -> bool {
    key.split(['.', '/']).next().is_some_and(|page| page.eq_ignore_ascii_case("scripting"))
}

/// The settings `prefs.set` is given: `key`, and the keys of `values`.
fn prefs_keys(params: &Value) -> Vec<&str> {
    let mut keys: Vec<&str> = params.get("key").and_then(Value::as_str).into_iter().collect();
    if let Some(Value::Object(m)) = params.get("values") {
        keys.extend(m.keys().map(String::as_str));
    }
    keys
}

pub fn writes_files(id: &str) -> bool {
    keys_of(WRITES, id).is_some() || keys_of(MIXED_WRITES, id).is_some() || IMPLICIT_WRITES.contains(&id) || id == EXPORT
}

pub fn names_files(params: &Value) -> bool {
    let mut found = vec![];
    absolute_strings(params, &[], &mut found);
    !found.is_empty()
}

fn keys_of(table: &[(&str, &'static [&'static str])], id: &str) -> Option<&'static [&'static str]> {
    table.iter().find(|(c, _)| *c == id).map(|(_, k)| *k)
}

fn has_reference(v: &Value) -> bool {
    match v {
        Value::String(s) => s.starts_with('$'),
        Value::Array(a) => a.iter().any(has_reference),
        _ => false,
    }
}

fn has_placeholder(path: &str) -> bool {
    let unnamed = TemplateVars { comp_name: "", project_name: "", width: 0, height: 0, frame_rate: 0.0, start_frame: 0, end_frame: 0 };
    !expand_template(path, OutputFormat::Gif, &unnamed).is_ok_and(|expanded| expanded == path)
}

/// A file path rather than a template name: has a separator or an extension.
fn looks_like_path(s: &str) -> bool {
    s.contains(['/', '\\']) || Path::new(s).extension().is_some()
}

/// Strings in `v` (recursively, except under the top-level `skip` keys) that are absolute paths,
/// `~` paths, `file:` URLs or lead out of their folder with `..`.
fn absolute_strings(v: &Value, skip: &[&str], out: &mut Vec<String>) {
    fn walk(v: &Value, out: &mut Vec<String>, depth: usize) {
        if depth > 64 {
            return;
        }
        match v {
            Value::String(s) => {
                let t = s.trim();
                let drive = t.len() > 2 && t.as_bytes().get(1) == Some(&b':') && t.as_bytes().first().is_some_and(u8::is_ascii_alphabetic);
                let leaves = t.contains(['/', '\\']) && t.split(['/', '\\']).any(|part| part == "..");
                if t.starts_with('/') || t.starts_with('\\') || t.starts_with('~') || drive || leaves || t.to_ascii_lowercase().starts_with("file:") {
                    out.push(t.to_string());
                }
            }
            Value::Array(a) => a.iter().for_each(|x| walk(x, out, depth + 1)),
            Value::Object(o) => o.values().for_each(|x| walk(x, out, depth + 1)),
            _ => {}
        }
    }
    match v {
        Value::Object(o) => o.iter().filter(|(k, _)| !skip.contains(&k.as_str())).for_each(|(_, x)| walk(x, out, 0)),
        v => walk(v, out, 0),
    }
}

fn spelling(p: &Path) -> PathBuf {
    let text = p.to_string_lossy();
    let text = match text.strip_prefix(r"\\?\UNC\") {
        Some(share) => format!(r"\\{share}"),
        None => text.strip_prefix(r"\\?\").unwrap_or(&text).to_string(),
    };
    PathBuf::from(if cfg!(any(windows, target_os = "macos")) { text.to_lowercase() } else { text })
}

/// `p` with symbolic links resolved: its longest existing ancestor's real path plus the rest
/// (which doesn't exist yet, so can't be a link).
fn resolve(p: &Path) -> Option<PathBuf> {
    let mut rest = vec![];
    let mut at = p;
    loop {
        if let Ok(real) = at.canonicalize() {
            return Some(rest.iter().rev().fold(real, |acc: PathBuf, c| acc.join(c)));
        }
        if at.symlink_metadata().is_ok_and(|found| found.file_type().is_symlink()) {
            return None;
        }
        rest.push(at.file_name()?.to_os_string());
        at = at.parent()?;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn limits_by_name_agree_with_the_real_ones_and_never_look_at_the_disk() {
        let dir = std::env::temp_dir().join(format!("ec-confine-by-name-{}", std::process::id()));
        let root = dir.join("Projekt");
        std::fs::create_dir_all(&root).unwrap();
        let roots = [root.clone()];
        let real = Confinement::new(&roots, &roots).unwrap();
        let named = real.clone().by_name();
        let inside = root.join("neu").join("clip.mp4");
        let beside = dir.join("Projekt 2").join("clip.mp4");
        for limits in [&real, &named] {
            assert!(limits.check(&inside.to_string_lossy(), Access::Write).is_ok());
            assert!(limits.check(&beside.to_string_lossy(), Access::Read).is_err());
            assert!(limits.check("clip.mp4", Access::Read).is_err());
            assert!(limits.check(&root.join("..").join("x").to_string_lossy(), Access::Read).is_err());
        }
        #[cfg(windows)]
        for limits in [&real, &named] {
            let spelled = inside.to_string_lossy();
            for same in [spelled.to_uppercase().replace('\\', "/"), format!(r"\\?\{spelled}")] {
                assert!(limits.check(&same, Access::Read).is_ok(), "{same}");
            }
            let within = |name: &str| root.join(name).to_string_lossy().into_owned();
            let refused = [
                r"\\192.0.2.1\share\clip.mp4".to_string(),
                "//192.0.2.1/share/clip.mp4".to_string(),
                r"\\?\UNC\192.0.2.1\share\clip.mp4".to_string(),
                r"\\.\UNC\192.0.2.1\share\clip.mp4".to_string(),
                format!(r"\\192.0.2.1\{}", spelled.replace(':', "$")),
                format!(r"\\.\{spelled}"),
                format!("{}{}", &spelled[..2], "clip.mp4"),
                r"\\?\C:\a/../b".to_string(),
                r"\\.\COM1".to_string(),
                within("NUL"),
                within("com1.mp4"),
                within("clip.mp4:hidden"),
                within("clip.mp4."),
                within("clip.mp4 "),
            ];
            let started = std::time::Instant::now();
            for path in &refused {
                assert!(limits.check(path, Access::Read).is_err() && limits.check(path, Access::Write).is_err(), "{path}");
            }
            assert!(started.elapsed() < std::time::Duration::from_millis(500), "a refused path was looked up");
        }
        std::fs::remove_dir_all(dir).unwrap();
    }

    fn link(target: &Path, at: &Path) -> bool {
        #[cfg(windows)]
        return std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(at).arg(target).output().is_ok_and(|made| made.status.success());
        #[cfg(unix)]
        return std::os::unix::fs::symlink(target, at).is_ok();
    }

    #[test]
    fn a_root_reached_by_another_name_works_by_both_names() {
        let dir = std::env::temp_dir().join(format!("ec-confine-named-root-{}", std::process::id()));
        let (real, drive, outside) = (dir.join("server"), dir.join("laufwerk"), dir.join("elsewhere"));
        for folder in [&real, &outside] {
            std::fs::create_dir_all(folder).unwrap();
        }
        assert!(link(&real, &drive));
        let limits = Confinement::new(&[], std::slice::from_ref(&drive)).unwrap();
        for folder in [&drive, &real.canonicalize().unwrap()] {
            assert!(limits.check(&folder.join("neu.mp4").to_string_lossy(), Access::Write).is_ok(), "{folder:?}");
        }
        let (gone, leads_out) = (drive.join("weg"), drive.join("raus"));
        assert!(link(&outside, &leads_out) && link(&dir.join("fehlt"), &gone));
        for path in [leads_out.join("a.mp4"), gone.join("a.mp4"), gone.clone(), outside.join("a.mp4")] {
            assert!(limits.check(&path.to_string_lossy(), Access::Write).is_err(), "{path:?}");
        }
        for at in [&leads_out, &gone, &drive] {
            let _ = std::fs::remove_dir(at).or_else(|_| std::fs::remove_file(at));
        }
        std::fs::remove_dir_all(dir).unwrap();
    }

    /// Commands whose parameters are named like files but aren't: property paths
    /// (`path|prop`), project folders, layers to track or target.
    const NOT_FILES: &[&str] = &[
        "anim.applyPeakPattern",
        "anim.peakPlan",
        "audio.fadeState",
        "audio.normalize",
        "audio.setFades",
        "camera.createFromSolve",
        "color.rolePlan",
        "color.roles",
        "edit.label",
        "edit.pasteReversedKeyframes",
        "effect.editDropdown",
        "essential.addProperty",
        "essential.canAdd",
        "essential.linkProperty",
        "essential.unlinkProperty",
        "expr.reveal",
        "keys.loopPlan",
        "keys.paste",
        "keys.set",
        "keys.setEase",
        "keys.setSpatialTangents",
        "keys.setupLoop",
        "layer.autoTrace",
        "paths.nullsFollowPoints",
        "paths.pointsFollowNulls",
        "paths.tracePath",
        "project.move",
        "project.variantTree",
        "prop.addKey",
        "prop.convertExpressionToKeyframes",
        "prop.deselect",
        "prop.editGradient",
        "prop.get",
        "prop.pickWhip",
        "prop.reset",
        "prop.select",
        "prop.set",
        "prop.setExpression",
        "prop.toggleAnimation",
        "prop.toggleKey",
        "track.new",
        "track.property",
        "track.setTarget",
    ];

    const CHECKED_WHEN_RENDERED: &[&str] =
        &["render.addOutputModule", "renderQueue.previewProjectFolders", "renderQueue.setOutput", "renderQueue.setOutputModule"];

    /// Every engine command with a parameter named like a file is classified, so a new one
    /// can't silently skip confinement (#1243): it reads or writes the files it is given, is
    /// refused, writes where it isn't told (checked by a lookup), sets Render Queue outputs
    /// (checked when the queue renders), or is listed in `NOT_FILES`.
    #[test]
    fn every_command_with_file_parameters_is_classified() {
        const FILE_KEYS: &[&str] = &[
            "path",
            "paths",
            "folder",
            "folders",
            "root",
            "file",
            "files",
            "dir",
            "directory",
            "output",
            "outputs",
            "outputDir",
            "source",
            "target",
            "projectPath",
            "footageDir",
            "icc",
        ];
        let mut missing = vec![];
        for spec in l8engine_engine::command_specs() {
            let Some(params) = l8engine_engine::commands::accepted_params(spec.params) else { continue };
            let id = spec.id;
            let classified = keys_of(READS, id).is_some()
                || keys_of(WRITES, id).is_some()
                || REFUSED.contains(&id)
                || l8engine_engine::commands::scripts::RUNS_SCRIPTS.contains(&id)
                || IMPLICIT_WRITES.contains(&id)
                || CHECKED_WHEN_RENDERED.contains(&id)
                || id == EXPORT
                || NOT_FILES.contains(&id);
            if params.iter().any(|p| FILE_KEYS.contains(&p.as_str())) && !classified {
                missing.push(format!("{id} {}", spec.params));
            }
        }
        assert!(missing.is_empty(), "add these to READS / WRITES / REFUSED or NOT_FILES:\n{}", missing.join("\n"));
        // And every listed command exists.
        for id in READS.iter().chain(WRITES).chain(MIXED_WRITES).map(|(c, _)| *c).chain(NOT_FILES.iter().copied()) {
            assert!(l8engine_engine::command_specs().iter().any(|s| s.id == id), "{id} is not a command");
        }
    }

    #[test]
    fn relative_and_outside_paths_of_newly_listed_commands_are_refused() {
        let base = std::env::temp_dir().join(format!("ec-confine-1243-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let (read, write, outside) = (base.join("in"), base.join("out"), base.join("elsewhere"));
        for d in [&read, &write, &outside] {
            std::fs::create_dir_all(d).unwrap();
        }
        let c = Confinement::new(std::slice::from_ref(&read), std::slice::from_ref(&write)).unwrap();
        let p = |d: &std::path::Path, f: &str| d.join(f).to_string_lossy().into_owned();
        let up = format!("{}/../elsewhere/t.ectemplate", read.display());
        for (id, key) in [
            ("essential.templateInfo", "path"),
            ("file.importProject", "path"),
            ("footage.relink", "path"),
            ("layer.newModel", "path"),
            ("mediaBrowser.fileInfo", "path"),
            ("mediaBrowser.list", "path"),
            ("face.model.install", "path"),
            ("scene3d.model", "path"),
            ("scene3d.template", "path"),
            ("templates.create", "path"),
            ("variants.plan", "folder"),
            ("view.customRgb", "icc"),
        ] {
            for bad in ["t.ectemplate".to_string(), "../elsewhere/t.ectemplate".to_string(), up.clone(), p(&outside, "t.ectemplate")] {
                assert!(c.check_command(id, &serde_json::json!({key: bad})).is_err(), "{id} {key}={bad}");
            }
            assert!(c.check_command(id, &serde_json::json!({key: p(&read, "t.ectemplate")})).is_ok(), "{id} in a read root");
        }
        // Batched too.
        let steps = serde_json::json!({"steps": [{"command": "essential.templateInfo", "params": {"path": "t.ectemplate"}}]});
        assert!(c.check_command("engine.batch", &steps).is_err());
        // Writes: into a write root only.
        let into_output = |path: String| serde_json::json!({"outputs": [{"format": "h264", "output": p(&write, "ok.mp4")}, {"format": "gif", "output": path}]});
        let into = |key: &'static str| move |path: String| serde_json::json!({key: path});
        let writes: [(&str, &dyn Fn(String) -> Value); 8] = [
            ("file.exportTimeline", &into("path")),
            ("file.checkOutput", &into("path")),
            ("anim.saveEffectValues", &into("path")),
            ("variants.queue", &into("folder")),
            ("contentFill.generate", &into("outputDir")),
            ("layer.newContentAwareFill", &into("outputDir")),
            ("essential.importTemplate", &into("path")),
            ("renderQueue.export", &into_output),
        ];
        for (id, params) in writes {
            for bad in
                ["cut.xml".to_string(), "../elsewhere/cut.xml".to_string(), p(&write, "../elsewhere/cut.xml"), p(&read, "cut.xml"), p(&outside, "cut.xml")]
            {
                assert!(c.check_command(id, &params(bad.clone())).is_err(), "{id} {bad}");
                let steps = serde_json::json!({"steps": [{"command": id, "params": params(bad.clone())}]});
                assert!(c.check_command("engine.batch", &steps).is_err(), "{id} {bad} in a batch");
            }
            assert!(c.check_command(id, &params(p(&write, "cut.xml"))).is_ok(), "{id} in a write root");
            assert!(writes_files(id), "{id} writes files");
        }
        assert!(c.check_command("renderQueue.export", &serde_json::json!({"outputs": [{"format": "gif"}]})).is_err(), "an export without a file");
        for placeholder in ["[compName]/elsewhere/x.gif", "x_[projectName].gif", ".[compName]./x.gif", "[projectVersion]/x.gif"] {
            assert!(c.check_command("renderQueue.export", &into_output(p(&write, placeholder))).is_err(), "{placeholder}");
        }
        for name in ["x_[#####].png", "Client [2026]/x.gif"] {
            assert!(c.check_command("renderQueue.export", &into_output(p(&write, name))).is_ok(), "{name}");
        }
        for outputs in [Value::Null, serde_json::json!("$1.items.0.extra_outputs"), serde_json::json!(["$1.path"]), serde_json::json!([{"output": "$1.path"}])]
        {
            let steps = serde_json::json!({"steps": [{"command": "renderQueue.export", "params": {"outputs": outputs}}]});
            assert!(c.check_command("engine.batch", &steps).is_err(), "{steps}");
        }
        let beside = serde_json::json!({"outputs": [{"format": "gif", "output": p(&write, "ok.gif"), "path": p(&outside, "x.gif")}]});
        assert!(c.check_command("renderQueue.export", &beside).is_err(), "any other path of an output");
        for id in ["contentFill.generate", "layer.newContentAwareFill"] {
            assert_eq!(c.check_command(id, &serde_json::json!({})).unwrap(), [Lookup::ProjectFile], "{id} writes beside the project");
        }
        for id in ["mediaBrowser.list", "mediaBrowser.go", "file.openRecent"] {
            for unnamed in [serde_json::json!({}), serde_json::json!({"path": []})] {
                assert!(c.check_command(id, &unnamed).is_err(), "{id} {unnamed} picks a path the agent didn't give");
            }
        }
        assert_eq!(c.check_command("file.save", &serde_json::json!({"path": []})).unwrap(), [Lookup::ProjectFile], "saves the project's own file");
        assert!(c.check_command("view.customRgb", &serde_json::json!({"icc": ""})).is_ok(), "clears the profile");
        for id in ["file.watchFolder", "file.watchFolder.poll"] {
            assert!(c.check_command(id, &serde_json::json!({"folder": p(&write, "watch")})).is_err(), "{id} renders whatever the projects in the folder name");
        }
        let create = |project: String| serde_json::json!({"path": p(&read, "t.ectemplate"), "projectPath": project});
        assert!(c.check_command("templates.create", &create(p(&read, "new.ecproj"))).is_err(), "templates.create writes projectPath");
        assert!(c.check_command("templates.create", &create(p(&write, "new.ecproj"))).is_ok());
        assert!(c.check_command("file.createProxy", &serde_json::json!({"output": "[compName]_proxy"})).is_ok(), "a template name");
        assert!(c.check_command("file.createProxy", &serde_json::json!({"output": p(&outside, "proxy.mov")})).is_err());
        let single = |output: String| serde_json::json!({"outputs": [{"format": "h264", "output": output}]});
        for bad in ["film.mp4".to_string(), "../elsewhere/film.mp4".to_string(), p(&read, "film.mp4"), p(&outside, "film.mp4")] {
            assert!(c.check_command("renderQueue.export", &single(bad.clone())).is_err(), "{bad}");
            let jobs = serde_json::json!({"jobs": [single(p(&write, "a.mp4")), single(bad.clone())]});
            assert!(c.check_command("renderQueue.export", &jobs).is_err(), "job {bad}");
        }
        for vague in [serde_json::json!({"jobs": "$1"}), serde_json::json!({"outputs": "$1"}), serde_json::json!({"outputs": [{"output": 3}]})] {
            assert!(c.check_command("renderQueue.export", &vague).is_err(), "{vague}");
        }
        let vague = serde_json::json!({"jobs": [single(p(&write, "a.mp4")), single(p(&write, "[compName]/x.mp4"))]});
        assert!(c.check_command("renderQueue.export", &vague).is_err(), "a composition can be named `..`");
        let jobs = serde_json::json!({"jobs": [single(p(&write, "a.mp4")), single(p(&write, "b.mp4"))]});
        assert!(c.check_command("renderQueue.export", &jobs).is_ok());
        let _ = std::fs::remove_dir_all(&base);
    }
}
