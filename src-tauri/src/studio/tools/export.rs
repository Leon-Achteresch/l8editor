use super::input::{comp, given, one_of, text};
use crate::agent_wait::{self, Call};
use crate::ai::agent::ToolOutput;
use crate::studio::files::explain;
use crate::studio::host::StudioHost;
use crate::studio::main_video::main_of;
use crate::studio::names::{FALLBACK, file_name, first_free, key};
use l8engine_engine::Session;
use l8engine_engine::project::ItemId;
use l8engine_engine::project::render_queue::OutputFormat;
use serde_json::{Value, json};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

pub const FOLDER: &str = "Export";
const EXTENSION: &str = ".mp4";
const EMPTY: &str = "Die Komposition ist leer.";
const UNREADABLE: &str = "Die fertige Datei ist nicht lesbar. Versuche den Export noch einmal.";
const NO_FOLDER: &str = "Der Ordner Export lässt sich nicht anlegen";
const TOLERANCE: f64 = 0.25;
static RESERVED: Mutex<Vec<String>> = Mutex::new(Vec::new());

#[derive(Clone)]
struct Film {
    comp: u64,
    name: String,
    seconds: f64,
}

struct Reserved(Vec<String>);

impl Reserved {
    fn all() -> MutexGuard<'static, Vec<String>> {
        RESERVED.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn new(files: &[PathBuf]) -> Option<Self> {
        let wanted: Vec<String> = files.iter().map(|file| key(&file.to_string_lossy())).collect();
        let mut all = Self::all();
        if wanted.iter().any(|file| all.contains(file)) {
            return None;
        }
        all.extend_from_slice(&wanted);
        Some(Self(wanted))
    }
}

impl Drop for Reserved {
    fn drop(&mut self) {
        Self::all().retain(|file| !self.0.contains(file));
    }
}

fn film_name(name: &str) -> String {
    let mut name = file_name(name);
    loop {
        let bare = file_name(OutputFormat::H264.output_stem(&name));
        if bare == name || bare == FALLBACK {
            return bare;
        }
        name = bare;
    }
}

fn order(film: &Film, quality: &str, path: &Path) -> Value {
    let mut output = json!({"format": "h264", "output": path.to_string_lossy()});
    if quality == "high" {
        output["quality"] = json!(95);
    }
    json!({"comp": film.comp, "outputs": [output], "wait": true})
}

fn plan(session: &mut Session, folder: &Path, name: &str, order: impl Fn(&Path) -> Value) -> Result<(Value, PathBuf, Reserved), String> {
    let mut written: Vec<PathBuf> = Vec::new();
    let mut reserved = None;
    let path = first_free(folder, name, EXTENSION, |path| {
        let files = session.export_files(&order(path)).map_err(std::io::Error::other)?;
        written = files.written.into_iter().map(PathBuf::from).collect();
        reserved = Reserved::new(&written);
        let taken = reserved.is_none() || !files.replaced.is_empty() || written.iter().any(|path| path.symlink_metadata().is_ok());
        if taken { Err(ErrorKind::AlreadyExists.into()) } else { Ok(()) }
    });
    let path = path.map_err(|error| error.to_string())?;
    Ok((order(&path), written.into_iter().next().ok_or(UNREADABLE)?, reserved.ok_or(UNREADABLE)?))
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let quality = one_of(input, "quality", &["standard", "high"])?;
    let wanted = input.clone();
    let known = host.memory.known_videos();
    let film = host.read(move |session| {
        let (chosen, _) = comp(session, &wanted)?;
        let id = if given(&wanted, "comp") { chosen } else { main_of(&session.project, chosen, &known) };
        let comp = session.project.comp(id).ok_or(EMPTY)?;
        if comp.layers.iter().next().is_none() {
            return Err(EMPTY.into());
        }
        let name = session.project.item(id).map(|item| item.name.clone()).unwrap_or_default();
        Ok(Film { comp: id.0, name, seconds: comp.duration.seconds() })
    })
    .await?;
    let folder = host.project_folder().await?.join(FOLDER);
    host.ask_unless_auto(super::EXPORT_VIDEO, input).await?;
    std::fs::create_dir_all(&folder).map_err(|error| explain(NO_FOLDER, &error))?;
    let name = film_name(text(input, "name").unwrap_or(&film.name));
    let (wanted, quality) = (film.clone(), quality.to_string());
    let (params, planned, _reserved) = host.read(move |session| plan(session, &folder, &name, |path| order(&wanted, &quality, path))).await?;
    let args = json!({"id": "renderQueue.export", "params": params});
    let call = Call { name: "command_run".into(), args, undo: host.tools.undo.clone(), epoch: host.epoch, stopped: Arc::new(|| false) };
    let done = agent_wait::run(host.engine(), call).await;
    (host.tools.changed)();
    let l8engine_automation::tools::Reply::Json(reply) = done? else { return Err(UNREADABLE.into()) };
    if let Some(reason) = failure(&reply) {
        return Err(format!("Export fehlgeschlagen: {reason}"));
    }
    let kept = reply.pointer("/items/0/keptOutputs/0/path").and_then(Value::as_str);
    let result = finished(&kept.map_or(planned, PathBuf::from), &film)?;
    host.memory.exports(ItemId(film.comp));
    Ok(result.to_string().into())
}

fn failure(reply: &Value) -> Option<String> {
    let status = reply.pointer("/items/0/status")?;
    let text = status.as_str().map_or_else(|| status.to_string(), str::to_string);
    (!text.to_lowercase().contains("done")).then_some(text)
}

fn finished(path: &Path, film: &Film) -> Result<Value, String> {
    let bytes = std::fs::metadata(path).map_err(|_| UNREADABLE)?.len();
    let footage = l8engine_media::probe(path).map_err(|_| UNREADABLE)?;
    let seconds = footage.duration.seconds();
    if bytes == 0 || footage.width == 0 {
        return Err(UNREADABLE.into());
    }
    let mut result = json!({"path": path.to_string_lossy(), "width": footage.width, "height": footage.height, "seconds": (seconds * 100.0).round() / 100.0, "bytes": bytes, "sound": footage.has_audio});
    if (seconds - film.seconds).abs() > TOLERANCE {
        result["note"] = json!(format!("Die Datei ist {seconds:.2} s lang, die Komposition {:.2} s.", film.seconds));
    }
    Ok(result)
}

#[cfg(test)]
#[path = "export_tests.rs"]
mod tests;
