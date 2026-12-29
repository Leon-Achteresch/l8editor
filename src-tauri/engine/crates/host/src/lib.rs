//! A fully wired [`Session`]: footage decoding through `l8engine-media` (FilmCraft's codecs),
//! the media importer, the expression engine, JavaScript scripting (`l8engine-script`) and
//! Render Queue export through `l8engine-export` (FilmCraft's encoders). Frontends (desktop,
//! CLI, MCP, web) start here.

#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::unimplemented, clippy::todo, clippy::unreachable)]

use std::sync::Arc;

use l8engine_engine::project::render_queue::OutputFormat;
use l8engine_engine::{ExportJob, ExportResult, Exporter, Importer, Session};
use l8engine_project::Footage;
pub use l8engine_media::is_importable;
pub use l8engine_script as script;

pub mod app_dirs;

struct MediaImporter;

impl Importer for MediaImporter {
    fn probe(&self, path: &str) -> Result<Footage, String> {
        l8engine_media::probe(path).map_err(|e| e.to_string())
    }
}

/// Render Queue export via `l8engine-export`: to the file system, or to `sink` (the web app
/// turns written files into downloads).
#[derive(Default)]
pub struct FileExporter {
    pub sink: Option<Arc<l8engine_export::Sink>>,
}

impl Exporter for FileExporter {
    fn formats(&self) -> Vec<OutputFormat> {
        l8engine_export::available_formats()
    }
    fn supports_skip_existing(&self, settings: &l8engine_project::render_queue::RenderSettings) -> bool {
        // The exporter's existence check precedes storage-overflow redirection.
        self.sink.is_none() && !cfg!(target_arch = "wasm32") && !settings.storage_overflow
    }
    fn export(&self, job: &ExportJob, progress: &mut dyn FnMut(u64, u64) -> bool) -> Result<ExportResult, String> {
        l8engine_engine::render::passes::block_on(self.export_async(job, progress))
    }

    fn export_async<'a>(
        &'a self,
        job: &'a ExportJob<'a>,
        progress: &'a mut dyn FnMut(u64, u64) -> bool,
    ) -> l8engine_engine::render_queue::LocalFuture<'a, Result<ExportResult, String>> {
        Box::pin(async move {
            let j = l8engine_export::Job {
                project: job.project,
                footage: job.footage,
                expr: job.expr,
                accel: job.accel,
                comp: job.item.comp,
                settings: &job.item.settings,
                output: &job.item.output,
                path: job.path,
                sink: self.sink.as_deref(),
                options: l8engine_export::JobOptions {
                    log: job.item.log,
                    label: job.label.clone(),
                    storage: job.storage,
                    overflow: job.project.render_prefs.overflow_folders.clone(),
                    planned: job.planned,
                },
                nested_switches: job.nested_switches,
            };
            match l8engine_export::export_async_with_cache(&j, job.cache.clone(), &mut |p| progress(p.done, p.total)).await {
                Ok(r) => Ok(ExportResult {
                    path: r.path,
                    frames: r.frames,
                    width: r.width,
                    height: r.height,
                    bytes: r.bytes,
                    seconds: r.seconds,
                    audio: r.audio,
                    log: r.log,
                    overflow: r.overflow,
                    kept: r.kept.into_iter().collect(),
                }),
                Err(l8engine_export::ExportError::Cancelled) => Err(l8engine_engine::render_queue::CANCELLED.into()),
                Err(e) => Err(e.to_string()),
            }
        })
    }
}

/// A new session with media, import, expressions, scripting and export enabled.
pub fn session() -> Session {
    let mut s = Session {
        // The desktop app, the CLI and the MCP server share installed Roto Brush models.
        models_dir: config_dir().map(|d| d.join("models")),
        exporter: Some(Arc::new(FileExporter::default())),
        footage: Arc::new(l8engine_media::MediaPool::new()),
        importer: Some(Arc::new(MediaImporter)),
        expr: Some(Arc::new(l8engine_expr::Expressions)),
        expr_check: Some(l8engine_expr::check_syntax),
        plugin_loader: l8engine_plugin::wasm_available().then_some(l8engine_plugin::loader as l8engine_engine::PluginLoader),
        ..Default::default()
    };
    l8engine_script::install(&mut s);
    s
}

/// The platform config directory for L8 Engine (`L8ENGINE_CONFIG_DIR` overrides):
/// `~/Library/Application Support/L8 Engine` (macOS), `%APPDATA%\L8 Engine` (Windows),
/// `$XDG_CONFIG_HOME/l8engine` or `~/.config/l8engine` (Linux and others). A `portable.txt`
/// beside the executable puts it in `L8 EngineData` there instead ([`app_dirs`]).
pub fn config_dir() -> Option<std::path::PathBuf> {
    app_dirs::current().dir.clone()
}

#[cfg(test)]
mod tests;
