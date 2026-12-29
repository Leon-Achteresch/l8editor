use crate::l8engine::Engine;
use serde::Serialize;
use std::path::PathBuf;

const UNSAVED: &str = "Die Sicherung vor der Sitzung ließ sich nicht anlegen. Die Sitzung startet deshalb nicht";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Backup {
    pub path: PathBuf,
    pub project: Option<String>,
}

pub fn before_session(engine: &Engine) -> Result<Backup, String> {
    let captured = engine.with(|backend| backend.session().map(|session| (session.session_backup_job(), session.path.clone())))?;
    let (write, project) = captured.recv().ok().flatten().ok_or("Engine-Verbindung unterbrochen")?;
    let path = write().map_err(|error| format!("{UNSAVED}: {error}"))?;
    Ok(Backup { path, project })
}
