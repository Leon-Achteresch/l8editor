use l8engine_project::render_queue::{OutputFormat, RenderLog, log_path};
use serde_json::{Value, json};
use std::path::PathBuf;

use super::{EXPORT, bad, export_items};
use crate::{Result, Session};

const LISTED: usize = 5;

#[derive(Debug, Default)]
pub struct ExportFiles {
    pub written: Vec<String>,
    pub replaced: Vec<PathBuf>,
}

impl Session {
    pub fn export_files(&mut self, export: &Value) -> Result<ExportFiles> {
        let mut files = ExportFiles::default();
        for item in export_items(self, export)? {
            let outputs = self.outputs_of(&item, None).map_err(|status| bad(EXPORT, format!("{status:?}")))?;
            for (item, path) in outputs {
                files.replaced.extend(self.replaced_files(&item, &path).map_err(|reason| bad(EXPORT, reason))?);
                let log = Some(PathBuf::from(log_path(&path))).filter(|log| item.log != RenderLog::ErrorsOnly && log.exists());
                files.replaced.extend(log);
                files.written.push(path);
            }
        }
        Ok(files)
    }

    pub fn existing_outputs(&mut self, export: &Value) -> Result<Value> {
        let outputs = if export.get("comp").is_some() || export.get("jobs").is_some() {
            let items = export_items(self, export)?;
            items.iter().filter_map(|item| self.outputs_of(item, None).ok()).collect()
        } else {
            self.queued_outputs(OutputFormat::ALL.as_slice()).0
        };
        let mut paths = Vec::new();
        for (item, path) in outputs.iter().flatten() {
            paths.extend(self.replaced_files(item, path).map_err(|reason| bad(EXPORT, reason))?);
        }
        let listed: Vec<_> = paths.iter().take(LISTED).map(|path| path.to_string_lossy()).collect();
        Ok(json!({"count": paths.len(), "paths": listed}))
    }
}
