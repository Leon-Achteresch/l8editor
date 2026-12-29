use super::input::{comp, one_of, text};
use crate::agent_wait::{self, Call};
use crate::ai::agent::ToolOutput;
use crate::studio::files::explain;
use crate::studio::host::{StudioHost, read};
use crate::studio::names::{file_name, first_free};
use serde_json::{Value, json};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::Arc;

pub const FOLDER: &str = "Export";
const EXTENSION: &str = ".mp4";
const EMPTY: &str = "Die Komposition ist leer.";
const UNREADABLE: &str = "Die fertige Datei ist nicht lesbar. Versuche den Export noch einmal.";
const NO_FOLDER: &str = "Der Ordner Export lässt sich nicht anlegen";
const TOLERANCE: f64 = 0.25;

struct Film {
    comp: u64,
    name: String,
    seconds: f64,
}

struct Partial(Option<PathBuf>);

impl Drop for Partial {
    fn drop(&mut self) {
        if let Some(path) = self.0.take() {
            std::thread::spawn(move || {
                for _ in 0..20 {
                    match std::fs::remove_file(&path) {
                        Err(error) if error.kind() != ErrorKind::NotFound => std::thread::sleep(std::time::Duration::from_millis(250)),
                        _ => return,
                    }
                }
            });
        }
    }
}

fn free_path(folder: &Path, name: &str) -> Result<PathBuf, String> {
    let taken = |path: &Path| if path.exists() { Err(ErrorKind::AlreadyExists.into()) } else { Ok(()) };
    std::fs::create_dir_all(folder).and_then(|()| first_free(folder, &file_name(name), EXTENSION, taken)).map_err(|error| explain(NO_FOLDER, &error))
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let quality = one_of(input, "quality", &["standard", "high"])?;
    let wanted = input.clone();
    let film = read(host.engine(), move |session| {
        let (id, comp) = comp(session, &wanted)?;
        if comp.layers.iter().next().is_none() {
            return Err(EMPTY.into());
        }
        let name = session.project.item(id).map(|item| item.name.clone()).unwrap_or_default();
        Ok(Film { comp: id.0, name, seconds: comp.duration.seconds() })
    })
    .await?;
    let folder = host.project_folder().await?.join(FOLDER);
    host.ask_unless_auto(super::EXPORT_VIDEO, input).await?;
    let path = free_path(&folder, text(input, "name").unwrap_or(&film.name))?;
    let mut partial = Partial(Some(path.clone()));
    let mut output = json!({"format": "h264", "output": path.to_string_lossy()});
    if quality == "high" {
        output["quality"] = json!(95);
    }
    let args = json!({"id": "renderQueue.export", "params": {"comp": film.comp, "outputs": [output], "wait": true}});
    let call = Call { name: "command_run".into(), args, undo: host.tools.undo.clone(), stopped: Arc::new(|| false) };
    let done = agent_wait::run(host.engine(), call).await;
    (host.tools.changed)();
    let reply = done?;
    let result = finished(&path, &film).map_err(|error| match failure(reply) {
        Some(reason) => format!("Export fehlgeschlagen: {reason}"),
        None => error,
    })?;
    partial.0 = None;
    Ok(result.to_string().into())
}

fn failure(reply: l8engine_automation::tools::Reply) -> Option<String> {
    let l8engine_automation::tools::Reply::Json(value) = reply else { return None };
    let status = value.pointer("/items/0/status")?;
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
