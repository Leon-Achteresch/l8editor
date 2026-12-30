use super::job::{GONE, Problem};
use super::types::StageJob;
use crate::studio::Studio;
use serde::Serialize;
use serde_json::Value;
use tauri::State;
use tauri::ipc::{InvokeBody, Request};

const JOB: &str = "x-stage-job";
const INDEX: &str = "x-stage-index";
const WIDTH: &str = "x-stage-width";
const HEIGHT: &str = "x-stage-height";
const UNREADABLE: &str = "Die Daten der Szene sind unlesbar.";

#[derive(Debug, PartialEq, Serialize)]
pub struct Go {
    go: bool,
}

fn head<'a>(request: &'a Request<'_>, name: &str) -> Result<&'a str, String> {
    request.headers().get(name).and_then(|value| value.to_str().ok()).ok_or_else(|| UNREADABLE.to_string())
}

fn number(request: &Request<'_>, name: &str) -> Result<u32, String> {
    head(request, name)?.parse().map_err(|_| UNREADABLE.to_string())
}

fn body<'a>(request: &'a Request<'_>) -> Result<&'a [u8], String> {
    if let InvokeBody::Raw(bytes) = request.body() { Ok(bytes) } else { Err(UNREADABLE.into()) }
}

#[tauri::command]
pub fn studio_stage_job(studio: State<'_, Studio>, id: String) -> Result<StageJob, String> {
    studio.stage.job(&id).map(|job| job.fetch())
}

#[tauri::command]
pub async fn studio_stage_frame(studio: State<'_, Studio>, request: Request<'_>) -> Result<Go, String> {
    let Ok(job) = studio.stage.job(head(&request, JOB)?) else { return Ok(Go { go: false }) };
    let size = (number(&request, WIDTH)?, number(&request, HEIGHT)?);
    job.frame(number(&request, INDEX)?, size, body(&request)?).await.map(|go| Go { go })
}

#[tauri::command]
pub fn studio_stage_layout(studio: State<'_, Studio>, id: String, index: u32, objects: Vec<Value>) -> Result<(), String> {
    studio.stage.job(&id)?.layout(index, objects)
}

#[tauri::command]
pub async fn studio_stage_sound(studio: State<'_, Studio>, request: Request<'_>) -> Result<(), String> {
    studio.stage.job(head(&request, JOB)?).map_err(|_| GONE.to_string())?.sound(body(&request)?)
}

#[tauri::command]
pub fn studio_stage_done(studio: State<'_, Studio>, id: String, error: Option<Problem>, log: Vec<String>) -> Result<(), String> {
    studio.stage.job(&id).map(|job| job.done(error, log))
}
