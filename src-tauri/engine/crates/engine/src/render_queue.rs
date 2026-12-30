//! Render Queue runtime: the [`Exporter`] hook (implemented by `l8engine-export`, wired by
//! `l8engine-host`), output path resolution, and the render job that works through the queued
//! items, in the background (desktop UI) or blocking (CLI, agents, tests).
//!
//! The queue itself (items, Render Settings, Output Modules, status) lives in the project
//! (`project.render_queue`) so it is saved with it. A running job owns a snapshot of the project;
//! it reports progress through [`JobShared`], and [`Session::poll_render`] copies item status /
//! start time / render time back into the project.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use l8engine_project::render_queue::{
    KeptOutput, OutputFormat, OutputModule, PostRenderAction, RenderQueueItem, RenderStatus, TemplateVars, expand_template, validate_project_version,
};
use l8engine_project::{ItemId, ItemKind, LayerSource, Project};
use l8engine_render::{ExprHost, FootageSource};
use serde::{Deserialize, Serialize};

use crate::{Event, Session};

mod export_modules;

/// One export handed to the [`Exporter`].
pub struct ExportJob<'a> {
    pub project: &'a Project,
    pub footage: &'a dyn FootageSource,
    pub expr: Option<&'a dyn ExprHost>,
    pub item: &'a RenderQueueItem,
    /// GPU compositor to render with when the project's renderer is Mercury GPU Acceleration.
    pub accel: Option<&'a dyn l8engine_render::Accelerator>,
    /// Resolved output path (templates expanded except the `#` frame-number run).
    pub path: &'a str,
    /// Free-space hook (Use Storage Overflow).
    pub storage: Option<&'a dyn l8engine_project::render_queue::StorageQuota>,
    /// "#n Comp Name", for the render log.
    pub label: String,
    /// Settings ▸ General ▸ Switches Affect Nested Comps.
    pub nested_switches: bool,
    pub planned: &'a [String],
    /// Memory-bounded layer buffers shared by the output modules of one item.
    pub cache: Option<Arc<l8engine_render::LayerCache>>,
}

/// What an export wrote.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct ExportResult {
    pub path: String,
    pub frames: u64,
    pub width: u32,
    pub height: u32,
    pub bytes: u64,
    pub seconds: f64,
    pub audio: bool,
    /// The render log written next to the output, if any.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub log: Option<String>,
    /// Files that went to storage overflow folders.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub overflow: Vec<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub kept: Vec<KeptOutput>,
}

/// Encodes render queue items (implemented by the export layer).
pub trait Exporter: Send + Sync {
    /// Formats this build can write.
    fn formats(&self) -> Vec<OutputFormat>;
    /// Whether Skip Existing Files preserves sequence frames written by earlier items. Exporters
    /// without an existence check (such as memory sinks) must keep the conservative default.
    /// The check must cover the final destination for these settings, including any overflow.
    fn supports_skip_existing(&self, _settings: &l8engine_project::render_queue::RenderSettings) -> bool {
        false
    }
    /// Render and write one item (blocking). `progress(done, total)` returns `false` to cancel;
    /// a cancelled export removes the files it opened for that output and returns `Err("cancelled")`.
    /// Completed earlier queue items, the files at the destination and unrelated files must be
    /// preserved: a file is only replaced by a complete one.
    fn export(&self, job: &ExportJob, progress: &mut dyn FnMut(u64, u64) -> bool) -> Result<ExportResult, String>;
    /// [`Exporter::export`] as a future: renders whose GPU readbacks are deferred (a browser
    /// job worker's WebGPU device) await the device between a frame's passes. The default runs
    /// the blocking export.
    fn export_async<'a>(&'a self, job: &'a ExportJob<'a>, progress: &'a mut dyn FnMut(u64, u64) -> bool) -> LocalFuture<'a, Result<ExportResult, String>> {
        Box::pin(async move { self.export(job, progress) })
    }
}

/// A boxed future that stays on its thread.
pub type LocalFuture<'a, T> = std::pin::Pin<Box<dyn std::future::Future<Output = T> + 'a>>;

/// The error string an [`Exporter`] returns when cancelled.
pub const CANCELLED: &str = "cancelled";

/// Live progress of a render job (serde for agents / the control channel).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct JobState {
    /// Item being rendered.
    pub current: Option<u64>,
    /// Frames done / total of the current item.
    pub done: u64,
    pub total: u64,
    /// Seconds since the job started / since the current item started.
    pub elapsed: f64,
    pub item_elapsed: f64,
    /// Estimated seconds left for the current item.
    pub remaining: Option<f64>,
    /// Items rendered so far / items in this job.
    pub items_done: usize,
    pub items_total: usize,
    pub finished: bool,
}

/// Per-item status changes from the job thread, applied to the project by `poll_render`.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "camelCase")]
pub enum ItemUpdate {
    Started {
        id: u64,
        unix: u64,
    },
    Finished {
        id: u64,
        status: RenderStatus,
        seconds: f64,
        output: Option<String>,
        #[serde(default)]
        kept: Vec<KeptOutput>,
    },
}

#[derive(Default)]
pub struct JobShared {
    pub cancel: AtomicBool,
    pub state: Mutex<JobState>,
    pub updates: Mutex<Vec<ItemUpdate>>,
}

pub(crate) fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

impl JobShared {
    pub fn snapshot(&self) -> JobState {
        lock(&self.state).clone()
    }
}

/// A running (or finished, not yet polled) render job.
pub struct RenderJob {
    pub shared: Arc<JobShared>,
    thread: Option<std::thread::JoinHandle<()>>,
    outcome: RenderOutcome,
    /// Rendering in a worker ([`crate::offload`]).
    pub remote: Option<crate::offload::RemoteRender>,
}

/// Kept by the polling session because a worker can deliver each item before its final update.
#[derive(Default)]
struct RenderOutcome {
    failed: usize,
    first_failure: Option<String>,
    stopped: bool,
}

impl RenderOutcome {
    fn record(&mut self, status: &RenderStatus) {
        match status {
            RenderStatus::Failed(reason) => {
                self.failed += 1;
                self.first_failure.get_or_insert_with(|| reason.clone());
            }
            RenderStatus::UserStopped => self.stopped = true,
            _ => {}
        }
    }

    fn message(&self, state: &JobState) -> String {
        match &self.first_failure {
            Some(reason) if self.failed == 1 => format!("Render finished with 1 failed item(s): {reason}"),
            Some(first) => format!("Render finished with {} failed item(s), first: {first}", self.failed),
            None if self.stopped => "Render stopped".to_string(),
            None => format!("Rendered {} item(s) in {:.1} s", state.items_total, state.elapsed),
        }
    }
}

impl RenderJob {
    pub fn is_finished(&self) -> bool {
        lock(&self.shared.state).finished
    }
    pub fn cancel(&self) {
        self.shared.cancel.store(true, Ordering::Relaxed);
    }
    /// Block until the worker thread ends.
    pub fn wait(&mut self) {
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

/// Everything the worker needs, detached from the session.
struct Work {
    project: Arc<Project>,
    footage: Arc<dyn FootageSource>,
    expr: Option<Arc<dyn ExprHost>>,
    accel: Option<Arc<dyn l8engine_render::Accelerator>>,
    exporter: Arc<dyn Exporter>,
    storage: Option<Arc<dyn l8engine_project::render_queue::StorageQuota>>,
    /// Per queue item: one (item with that output module, resolved path) per output module
    /// (and per segment, see [`Session::segments`]).
    items: Vec<Vec<(RenderQueueItem, String)>>,
    parallel_outputs: bool,
    /// Settings ▸ General ▸ Switches Affect Nested Comps.
    nested_switches: bool,
}

/// Where a relative render output goes when there is no default folder and the project is unsaved:
/// `~/Movies` when it exists, else the home folder itself.
pub(crate) fn default_output_base(home: Option<std::path::PathBuf>) -> Option<std::path::PathBuf> {
    let home = home.filter(|h| !h.as_os_str().is_empty())?;
    let movies = home.join("Movies");
    Some(if movies.is_dir() { movies } else { home })
}

/// Bits per channel an output format writes for a project bit depth (named in the file when
/// Settings ▸ Export ▸ Append Bit Depth to File Name is on).
pub fn output_bits(format: OutputFormat, depth: l8engine_project::BitDepth) -> u32 {
    use l8engine_project::BitDepth;
    let project = match depth {
        BitDepth::Bpc8 => 8,
        BitDepth::Bpc16 => 16,
        BitDepth::Bpc32 => 32,
    };
    match format {
        OutputFormat::ExrSequence => 32,
        OutputFormat::PngSequence | OutputFormat::TiffSequence => project.min(16),
        OutputFormat::ProRes => 10,
        OutputFormat::Wav | OutputFormat::Aiff => 16,
        _ => 8,
    }
}

/// The bytes an output writes per frame, estimated from its data rate (H.264 bitrate, Apple's
/// published ProRes target rates at 1080p29.97 scaled by frame size, typical rates otherwise).
pub fn bytes_per_frame(om: &OutputModule, w: u32, h: u32, fps: f64) -> f64 {
    use l8engine_project::render_queue::ProResProfile::*;
    let fps = fps.max(1.0);
    let px = (w as f64 * h as f64) / (1920.0 * 1080.0);
    let mbps = |m: f64| m * 1_000_000.0 / 8.0;
    match om.format {
        OutputFormat::H264 | OutputFormat::Hevc | OutputFormat::Av1 => om.bitrate_kbps as f64 * 1000.0 / 8.0 / fps,
        OutputFormat::ProRes => {
            let rate = match om.prores_profile {
                Proxy => 45.0,
                Lt => 102.0,
                Standard => 147.0,
                Hq => 220.0,
                P4444 => 330.0,
                P4444Xq => 500.0,
            };
            mbps(rate) * px / 29.97
        }
        // 24-bit RGB rows padded to even bytes, or 32-bit ARGB.
        OutputFormat::Uncompressed => {
            let bpp = if om.channels == l8engine_project::render_queue::Channels::Rgba { 4 } else { 3 };
            ((w as u64 * bpp).next_multiple_of(2) * h as u64) as f64
        }
        // An 18-byte header and 24-bit BGR, 32-bit BGRA or 8-bit grey (Alpha) pixels, uncompressed.
        OutputFormat::TargaSequence => {
            use l8engine_project::render_queue::Channels;
            let bpp = match om.channels {
                Channels::Rgb => 3,
                Channels::Rgba => 4,
                Channels::Alpha => 1,
            };
            (18 + w as u64 * h as u64 * bpp) as f64
        }
        OutputFormat::WebM => mbps(8.0) * px / fps,
        OutputFormat::Gif => w as f64 * h as f64 * 0.5,
        OutputFormat::Wav | OutputFormat::Aiff => om.audio_sample_rate as f64 * 4.0 / fps,
        _ => w as f64 * h as f64 * 3.0,
    }
}

pub(crate) fn stop_unfinished(project: &mut Project) {
    for item in project.render_queue.iter_mut().filter(|item| item.status == RenderStatus::Rendering) {
        item.status = RenderStatus::UserStopped;
    }
}

fn unix_now() -> u64 {
    web_time::SystemTime::now().duration_since(web_time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// Render `items` with the session's footage, expressions and GPU (a worker's render). A
/// future: with deferred GPU readbacks (a browser job worker) each frame awaits the device
/// between its passes.
pub(crate) async fn run_items(
    s: &Session,
    exporter: Arc<dyn Exporter>,
    items: Vec<Vec<(RenderQueueItem, String)>>,
    shared: &JobShared,
    notify: &mut dyn FnMut(&JobShared),
) {
    let work = Work {
        project: s.project.clone(),
        footage: s.footage.clone(),
        expr: s.expr.clone(),
        accel: s.accel.clone(),
        exporter,
        storage: s.storage_quota.clone(),
        items,
        parallel_outputs: false,
        nested_switches: s.prefs.general.switches_affect_nested_comps,
    };
    run_work(work, shared, notify).await;
}

async fn run_work(w: Work, shared: &JobShared, notify: &mut dyn FnMut(&JobShared)) {
    let t0 = web_time::Instant::now();
    {
        let mut s = lock(&shared.state);
        s.items_total = w.items.len();
    }
    for (k, modules) in w.items.iter().enumerate() {
        let Some((item, _)) = modules.first() else { continue };
        if shared.cancel.load(Ordering::Relaxed) {
            lock(&shared.updates).push(ItemUpdate::Finished { id: item.id, status: RenderStatus::UserStopped, seconds: 0.0, output: None, kept: vec![] });
            continue;
        }
        let t1 = web_time::Instant::now();
        lock(&shared.updates).push(ItemUpdate::Started { id: item.id, unix: unix_now() });
        {
            let mut s = lock(&shared.state);
            s.current = Some(item.id);
            s.done = 0;
            s.total = 0;
            s.items_done = k;
            s.remaining = None;
        }
        notify(shared);
        let mut kept = Vec::new();
        let r = export_modules::run(&w, modules, shared, notify, (t0, t1), &mut kept).await;
        let seconds = t1.elapsed().as_secs_f64();
        let (status, output) = match r {
            Ok(res) => (RenderStatus::Done, Some(res.path)),
            Err(e) if e == CANCELLED => (RenderStatus::UserStopped, None),
            Err(e) => {
                log::warn!("render queue: item {} failed: {e}", item.id);
                (RenderStatus::Failed(e), None)
            }
        };
        lock(&shared.updates).push(ItemUpdate::Finished { id: item.id, status, seconds, output, kept });
        notify(shared);
    }
    let mut s = lock(&shared.state);
    s.items_done = w.items.len();
    s.current = None;
    s.elapsed = t0.elapsed().as_secs_f64();
    s.finished = true;
}

impl Session {
    /// The project's name for `[projectName]` (file stem, or "Untitled Project").
    pub fn project_name(&self) -> String {
        self.path
            .as_deref()
            .and_then(|p| std::path::Path::new(p).file_stem())
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "Untitled Project".into())
    }

    /// The output path of a queue item: template tokens expanded, ending in the format's
    /// extension exactly once ([`OutputFormat::with_extension`]), relative paths resolved against
    /// the project's folder (an unsaved project's against ~/Movies or home). `None` when the comp is gone or the
    /// output is empty ("Needs Output").
    pub fn resolve_output(&self, item: &RenderQueueItem) -> Option<String> {
        self.resolve_module_output(item, &item.output)
    }

    pub(crate) fn resolve_module_output(&self, item: &RenderQueueItem, module: &OutputModule) -> Option<String> {
        let comp = self.project.comp(item.comp)?;
        let name = self.project.item(item.comp).map(|i| i.name.as_str()).unwrap_or_default();
        let tpl = module.output.trim();
        if tpl.is_empty() {
            return None;
        }
        let (w, h) = module.output_size(comp, &item.settings);
        let rate = item.settings.rate(comp);
        let n = item.settings.frame_count(comp) as i64;
        let f0 = item.settings.first_frame(comp);
        let pname = self.project_name();
        let vars =
            TemplateVars { comp_name: name, project_name: &pname, width: w, height: h, frame_rate: rate.as_f64(), start_frame: f0, end_frame: f0 + n - 1 };
        // The format's extension exactly once, whatever the name or a save dialog added (#293).
        let p = module.format.with_extension(&expand_template(tpl, module.format, &vars).ok()?);
        let path = std::path::Path::new(&p);
        if path.is_absolute() {
            return Some(p);
        }
        // Settings ▸ Export ▸ Default Output Folder, else the project's folder.
        let folder = self.prefs.export.default_output_folder.trim();
        let base = (!folder.is_empty()).then(|| std::path::PathBuf::from(folder));
        // A project saved under a bare filename has the empty path as its parent. It sits in the
        // working directory, so resolve against that rather than falling through to the
        // unsaved-project default below (#1427).
        let base = base.or_else(|| {
            self.path
                .as_deref()
                .and_then(|s| std::path::Path::new(s).parent())
                .map(|d| if d.as_os_str().is_empty() { std::path::PathBuf::from(".") } else { d.to_path_buf() })
        });
        // Unsaved project: ~/Movies, else the home folder (as FilmCraft's exports do). The working directory
        // is `/` for an app started from the macOS Finder, where nothing can be written (#446).
        let home = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")).map(std::path::PathBuf::from);
        let base = base.or_else(|| default_output_base(home));
        // (the web has no working directory: relative outputs land in its virtual root)
        let base = base.or_else(|| std::env::current_dir().ok()).or_else(|| cfg!(target_arch = "wasm32").then(|| "/".into()))?;
        Some(base.join(path).to_string_lossy().to_string())
    }

    /// Settings ▸ Export ▸ Segment Sequences / Segment Movie Files: the (item, path) outputs one
    /// output module writes. Sequences go into numbered folders of Files per Segment frames each
    /// (`out/Comp 1_001/Comp 1_00000.png`…); movies into numbered files of about Segment Size MB
    /// each (`Comp 1_001.mp4`…), cut at the frame count the output's data rate gives.
    pub fn segments(&self, item: &RenderQueueItem, path: &str) -> Vec<(RenderQueueItem, String)> {
        let Some(comp) = self.project.comp(item.comp) else { return vec![(item.clone(), path.to_string())] };
        let fmt = item.output.format;
        let frames = item.settings.frame_count(comp);
        let (w, h) = item.settings.output_size(comp);
        let bpf = bytes_per_frame(&item.output, w, h, item.settings.rate(comp).as_f64());
        let Some(per) = self.prefs.segment_frames(frames, fmt.is_sequence(), bpf) else { return vec![(item.clone(), path.to_string())] };
        let p = std::path::Path::new(path);
        let dir = p.parent().map(|d| d.to_path_buf()).unwrap_or_default();
        let stem = p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        let ext = p.extension().map(|s| s.to_string_lossy().to_string());
        let rate = item.settings.rate(comp);
        let f0 = item.settings.first_frame(comp);
        let mut out = vec![];
        let mut i = 0;
        let mut k = 1;
        while i < frames {
            let n = per.min(frames - i);
            let mut m = item.clone();
            let (start, end) = (rate.tick_of(f0 + i as i64), rate.tick_of(f0 + (i + n) as i64));
            m.settings.time_span = l8engine_project::render_queue::TimeSpan::Custom { start, end };
            let seg = if fmt.is_sequence() {
                let base = stem.trim_end_matches(['#', '[', ']', '_']).to_string();
                let folder = dir.join(format!("{base}_{k:03}"));
                folder.join(p.file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default())
            } else {
                dir.join(match &ext {
                    Some(e) => format!("{stem}_{k:03}.{e}"),
                    None => format!("{stem}_{k:03}"),
                })
            };
            out.push((m, seg.to_string_lossy().to_string()));
            i += n;
            k += 1;
        }
        out
    }

    /// Whether a render job is running.
    pub fn is_rendering(&self) -> bool {
        self.render_job.as_ref().is_some_and(|j| !j.is_finished())
    }

    /// Live job progress.
    pub fn render_progress(&self) -> Option<JobState> {
        self.render_job.as_ref().map(|j| j.shared.snapshot())
    }

    /// The (item, resolved output path) of each output of `it`: one per output module and, with
    /// Segment Sequences / Segment Movie Files, per segment. `formats`: the ones that can be
    /// written (`None`: all). Fails with the status the item gets instead.
    pub(crate) fn outputs_of(&self, it: &RenderQueueItem, formats: Option<&[OutputFormat]>) -> Result<Vec<(RenderQueueItem, String)>, RenderStatus> {
        let mut modules = vec![];
        for om in it.output_modules() {
            validate_project_version(&om.output, &self.project_name()).map_err(|error| RenderStatus::Failed(error.into()))?;
            let mut m = it.clone();
            m.output = om.clone();
            match self.resolve_output(&m) {
                Some(p) if formats.is_none_or(|f| f.contains(&om.format)) => {
                    // Settings ▸ Export: Append Bit Depth to File Name, Segment Sequences /
                    // Movie Files.
                    let bits = output_bits(om.format, self.project.settings.bit_depth);
                    let p = self.prefs.output_name(&p, bits);
                    modules.extend(self.segments(&m, &p));
                }
                Some(_) => return Err(RenderStatus::Failed(format!("{} export is not available", om.format.label()))),
                None if self.project.comp(it.comp).is_none() => return Err(RenderStatus::Failed("composition missing".into())),
                None => return Err(RenderStatus::NeedsOutput),
            }
        }
        Ok(modules)
    }

    /// What the next Render would write: for each queued item its [`Session::outputs_of`], and
    /// the status of each queued item that has none.
    pub(crate) fn queued_outputs(&self, formats: &[OutputFormat]) -> (Vec<Vec<(RenderQueueItem, String)>>, Vec<(u64, RenderStatus)>) {
        let (mut items, mut problems) = (Vec::new(), Vec::new());
        for it in self.project.render_queue.iter().filter(|i| i.is_queued()) {
            match self.outputs_of(it, Some(formats)) {
                Ok(modules) => items.push(modules),
                Err(status) => problems.push((it.id, status)),
            }
        }
        (items, problems)
    }

    /// Start rendering every queued item, refusing outputs that replace footage, proxies or
    /// the project file. Other existing outputs keep the exporter's usual replacement policy.
    /// `wait`: block until done, otherwise render in the background and poll regularly.
    pub fn start_render(&mut self, wait: bool) -> Result<Vec<u64>, String> {
        self.start_render_items(wait, None)
    }

    pub(crate) fn start_render_items(&mut self, wait: bool, only: Option<&[u64]>) -> Result<Vec<u64>, String> {
        let offload = self.offload.clone().filter(|_| !wait);
        let wait = wait || (cfg!(target_arch = "wasm32") && offload.is_none());
        if self.is_rendering() {
            return Err("a render is already in progress".into());
        }
        self.poll_render();
        let exporter = self.exporter.clone().ok_or("export is not available in this build")?;
        let formats = exporter.formats();
        let (mut items, mut problems) = self.queued_outputs(&formats);
        if let Some(ids) = only {
            items.retain(|modules| modules.first().is_some_and(|(item, _)| ids.contains(&item.id)));
            problems.retain(|(item, _)| ids.contains(item));
        }
        // Keep preflight failures visible even when no item can start. Otherwise an
        // invalid explicit version token would be reported as an empty queue.
        let problem_reason = problems.iter().find_map(|(_, status)| match status {
            RenderStatus::Failed(reason) => Some(reason.clone()),
            _ => None,
        });
        for (item, _) in items.iter().filter_map(|modules| modules.first()) {
            let size = self.project.comp(item.comp).map(|comp| item.settings.output_size(comp));
            if let Some(error) = size.and_then(|(width, height)| crate::session::export_error(width, height)) {
                return Err(error);
            }
        }
        let refused = self.check_outputs(&items);
        // Two outputs of this job on one file: the render would replace its own output, so it is
        // refused before anything is written (the items refused above take no part).
        if let Some(refusal) = crate::output_guard::duplicate_refusal(&self.duplicate_outputs(&items, &refused)?) {
            return Err(refusal);
        }
        items.retain(|modules| modules.first().is_none_or(|(it, _)| !refused.iter().any(|r| r.item == it.id)));
        problems.extend(refused.iter().map(|r| (r.item, RenderStatus::Failed(r.reason.clone()))));
        if !problems.is_empty() {
            let unchanged = !self.is_dirty();
            self.amend(|project| {
                for (id, st) in problems {
                    if let Some(i) = project.render_queue.iter_mut().find(|i| i.id == id) {
                        i.status = st;
                    }
                }
            });
            self.bump();
            if unchanged {
                self.keep_saved();
            }
        }
        if let Some(first) = refused.first() {
            let message = if refused.len() == 1 {
                format!("Not rendered: {}", first.reason)
            } else {
                format!("{} items were not rendered; first: {}", refused.len(), first.reason)
            };
            self.events.push(Event::Toast { message, error: true });
        }
        if items.is_empty() {
            return Err(match refused.as_slice() {
                [] => problem_reason.unwrap_or_else(|| "nothing is queued: add a composition (Composition ▸ Add to Render Queue) and tick Render".into()),
                [only] => only.reason.clone(),
                [first, ..] => format!("{} items would replace files the project reads; first: {}", refused.len(), first.reason),
            });
        }
        let ids: Vec<u64> = items.iter().filter_map(|m| m.first().map(|(i, _)| i.id)).collect();
        #[cfg(not(target_arch = "wasm32"))]
        crate::cmd::release_speech_model(true, None);
        if let Some(off) = offload {
            let id = crate::offload::next_id();
            let inbox = Arc::new(crate::offload::Inbox::default());
            let req = crate::offload::WorkerRequest {
                id,
                project: self.project.to_json(),
                files: crate::offload::footage_files(&self.project),
                job: crate::offload::WorkerJob::Render { items },
            };
            off.start(req, inbox.clone())?;
            let shared = Arc::new(JobShared::default());
            lock(&shared.state).items_total = ids.len();
            self.note_origin("render");
            self.render_job = Some(RenderJob {
                shared,
                thread: None,
                outcome: RenderOutcome::default(),
                remote: Some(crate::offload::RemoteRender { id, inbox, ids: ids.clone() }),
            });
            self.poll_render();
            return Ok(ids);
        }
        let work = Work {
            project: self.project.clone(),
            footage: self.footage.clone(),
            expr: self.expr.clone(),
            accel: self.accel.clone(),
            exporter,
            storage: self.storage_quota.clone(),
            items,
            parallel_outputs: only.is_some(),
            nested_switches: self.prefs.general.switches_affect_nested_comps,
        };
        let shared = Arc::new(JobShared::default());
        if wait {
            l8engine_render::passes::block_on(run_work(work, &shared, &mut |_| {}));
            self.note_origin("render");
            self.render_job = Some(RenderJob { shared, thread: None, outcome: RenderOutcome::default(), remote: None });
        } else {
            let sh = shared.clone();
            let thread = std::thread::Builder::new()
                .name("render-queue".into())
                .spawn(move || {
                    let pending: Vec<u64> = work.items.iter().filter_map(|modules| modules.first().map(|(item, _)| item.id)).collect();
                    if let Err(error) = crate::guard::guarded("render worker", || {
                        l8engine_render::passes::block_on(run_work(work, &sh, &mut |_| {}));
                        Ok(())
                    }) {
                        let completed = lock(&sh.state).items_done;
                        let mut updates = lock(&sh.updates);
                        for id in pending.into_iter().skip(completed) {
                            if !updates.iter().any(|u| matches!(u, ItemUpdate::Finished { id: done, .. } if *done == id)) {
                                updates.push(ItemUpdate::Finished {
                                    id,
                                    status: RenderStatus::Failed(error.to_string()),
                                    seconds: 0.0,
                                    output: None,
                                    kept: vec![],
                                });
                            }
                        }
                        lock(&sh.state).finished = true;
                    }
                })
                .map_err(|e| e.to_string())?;
            self.note_origin("render");
            self.render_job = Some(RenderJob { shared, thread: Some(thread), outcome: RenderOutcome::default(), remote: None });
        }
        self.poll_render();
        Ok(ids)
    }

    /// Stop the running render (the current item becomes "User Stopped").
    pub fn stop_render(&mut self) -> bool {
        match &self.render_job {
            Some(j) if !j.is_finished() => {
                j.cancel();
                if let Some(r) = &j.remote {
                    // A worker can't be interrupted mid-frame: terminate it and stop what's left.
                    if let Some(off) = &self.offload {
                        off.cancel(r.id);
                    }
                    self.drain_remote_render();
                    let Some(j) = self.render_job.as_ref() else { return true };
                    let Some(r) = j.remote.as_ref() else { return true };
                    let finished: Vec<u64> =
                        lock(&j.shared.updates).iter().filter_map(|u| if let ItemUpdate::Finished { id, .. } = u { Some(*id) } else { None }).collect();
                    for id in &r.ids {
                        let done = finished.contains(id)
                            || self.project.render_queue.iter().any(|i| i.id == *id && matches!(i.status, RenderStatus::Done | RenderStatus::Failed(_)));
                        if !done {
                            lock(&j.shared.updates).push(ItemUpdate::Finished {
                                id: *id,
                                status: RenderStatus::UserStopped,
                                seconds: 0.0,
                                output: None,
                                kept: vec![],
                            });
                        }
                    }
                    lock(&j.shared.state).finished = true;
                }
                true
            }
            _ => false,
        }
    }

    #[cfg(not(target_arch = "wasm32"))]
    pub fn wait_for_render(&self, limit: std::time::Duration) {
        const PAUSE: std::time::Duration = std::time::Duration::from_millis(5);
        let started = web_time::Instant::now();
        while self.is_rendering() && started.elapsed() < limit {
            std::thread::sleep(PAUSE);
        }
    }

    /// Apply job updates to the queue items; drop the job once it finished. Returns whether
    /// anything changed. Frontends call this every frame while rendering.
    pub fn poll_render(&mut self) -> bool {
        self.drain_remote_render();
        let Some(job) = &mut self.render_job else { return false };
        // Read completion before draining: a worker finishing between these reads must not
        // have its final status discarded when the completed job is dropped.
        let finished = job.is_finished();
        let updates = std::mem::take(&mut *lock(&job.shared.updates));
        let changed = !updates.is_empty();
        let mut post: Vec<(u64, String)> = vec![];
        if changed {
            let unchanged = self.revision == self.saved_revision;
            let before = self.project.clone();
            let p = Arc::make_mut(&mut self.project);
            for u in &updates {
                match u {
                    ItemUpdate::Started { id, unix } => {
                        if let Some(i) = p.render_queue.iter_mut().find(|i| i.id == *id) {
                            i.status = RenderStatus::Rendering;
                            i.started = Some(*unix);
                            i.render_time = None;
                            i.kept.clear();
                        }
                    }
                    ItemUpdate::Finished { id, status, seconds, output, kept } => {
                        job.outcome.record(status);
                        if let Some(i) = p.render_queue.iter_mut().find(|i| i.id == *id) {
                            i.status = status.clone();
                            i.render_time = Some(*seconds);
                            i.kept.clone_from(kept);
                            if output.is_some() {
                                i.last_output = output.clone();
                            }
                            if let (RenderStatus::Done, Some(o)) = (status, output)
                                && !i.post_render.is_none()
                            {
                                post.push((*id, o.clone()));
                            }
                        }
                    }
                }
            }
            self.history.follow_state(&before, &self.project);
            self.bump();
            if unchanged {
                self.keep_saved();
            }
        }
        if finished && let Some(mut job) = self.render_job.take() {
            if let Some(t) = job.thread.take() {
                let _ = t.join();
            }
            let msg = job.outcome.message(&job.shared.snapshot());
            let error = job.outcome.failed > 0;
            if self.project.render_prefs.notify {
                // Notify: the frontend plays a sound and shows a system notification.
                self.events.push(Event::Frontend { command: "renderQueue.notify".into(), params: serde_json::json!({"message": msg, "error": error}) });
            }
            self.events.push(Event::Toast { message: msg, error });
        }
        for (id, path) in post {
            if let Err(e) = self.post_render_action(id, &path) {
                self.events.push(Event::Toast { message: format!("Post-render action: {e}"), error: true });
            }
        }
        changed || finished
    }

    /// Run an item's Post-Render Action: import the rendered file, and for Import & Replace
    /// Usage swap every layer that used the rendered composition to the new footage (one undo
    /// step).
    pub fn post_render_action(&mut self, id: u64, path: &str) -> Result<Option<ItemId>, String> {
        let Some(item) = self.project.render_queue.iter().find(|i| i.id == id).cloned() else { return Ok(None) };
        if item.post_render.is_none() {
            return Ok(None);
        }
        // A rendered image sequence's first file brings the sequence.
        let footage = self.probe_footage(path)?;
        if item.post_render == PostRenderAction::SetProxy {
            crate::commands::proxy_set(self, item.comp, footage).map_err(|e| e.to_string())?;
            self.toast(format!("Proxy set from {path}"));
            return Ok(None);
        }
        let name = std::path::Path::new(path).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| path.to_string());
        let replace = item.post_render == PostRenderAction::ImportAndReplace;
        let comp = item.comp;
        let label = if replace { "Pre-render: Import & Replace Usage" } else { "Post-Render: Import" };
        self.edit(label, None, |proj, st| {
            let fid = proj.add_item(&name, l8engine_color::Label::Aqua, None, ItemKind::Footage(footage));
            if replace {
                let ids: Vec<ItemId> = proj.comps().map(|(i, _)| *i).filter(|i| *i != comp).collect();
                for cid in ids {
                    let uses = proj.comp(cid).is_some_and(|c| c.layers.iter().any(|l| matches!(l.source, LayerSource::Comp { item } if item == comp)));
                    if !uses {
                        continue;
                    }
                    if let Some(c) = proj.comp_mut(cid) {
                        for l in c.layers.iter_mut_where(|l| matches!(l.source, LayerSource::Comp { item } if item == comp)) {
                            l.source = LayerSource::Footage { item: fid };
                        }
                    }
                }
            }
            st.project_selection = vec![fid];
            Ok(Some(fid))
        })
        .map_err(|e| e.to_string())
    }

    /// The comp to add: `comp` param, the active comp, or the first comp selected in the Project panel.
    pub(crate) fn comp_for_queue(&self, p: &serde_json::Value) -> crate::Result<ItemId> {
        if p.get("comp").is_some() {
            return crate::commands::comp_id(self, p);
        }
        let sel = self.state.project_selection.iter().copied().find(|i| self.project.comp(*i).is_some());
        self.active_comp_id().or(sel).ok_or(crate::EngineError::NoComp)
    }
}
