use super::cuts::cut_times;
use super::input::{flag, footage, given, item, list, number, seconds};
use crate::ai::agent::ToolOutput;
use crate::reference::command::CancelOnDrop;
use crate::reference::composition::Composition;
use crate::reference::film::Film;
use crate::reference::footage::Clip;
use crate::reference::sheet::{columns, compose};
use crate::studio::host::{StudioHost, read};
use l8engine_automation::{base64, encode_png};
use l8engine_engine::Session;
use l8engine_engine::project::{FootageKind, ItemKind};
use l8engine_engine::raster::Image;
use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const DEFAULT_COUNT: usize = 9;
const MAX_COUNT: usize = 16;
const SHEET_SIDE: f64 = 1_280.0;
const SMALLEST_CELL: u32 = 96;
const CUT_MARGIN: f64 = 0.12;
const INTERRUPTED: &str = "Das Ansehen wurde unterbrochen.";
const NO_PICTURE: &str = "Dieses Element hat kein Bild. Für Ton nimm transcript oder audio.loudness.";
pub const MISSING: &str = "Die Datei dieses Mediums fehlt. Nur der Nutzer kann sie neu verknüpfen.";
const ONLY_COMPS: &str = "around_cuts geht nur bei Kompositionen. Nimm times oder count.";

enum View {
    Comp(Box<Composition>, Vec<f64>),
    File(String, PathBuf),
}

fn view(session: &Session, input: &Value) -> Result<View, String> {
    if let Some(wanted) = input.get("item").filter(|item| !item.is_null()) {
        let item = item(session, wanted)?;
        if let Some(footage) = footage(item) {
            if !matches!(footage.kind, FootageKind::Video | FootageKind::Still) {
                return Err(NO_PICTURE.into());
            }
            let path = session.stored_path(&footage.path).map_err(|_| MISSING)?;
            return if footage.missing || !path.exists() { Err(MISSING.into()) } else { Ok(View::File(item.name.clone(), path)) };
        }
        if !matches!(item.kind, ItemKind::Comp(_)) {
            return Err(NO_PICTURE.into());
        }
        return comp_view(session, Some(&json!(item.id.0)));
    }
    comp_view(session, input.get("comp").filter(|comp| !comp.is_null()))
}

fn comp_view(session: &Session, wanted: Option<&Value>) -> Result<View, String> {
    let cuts = session.resolve_comp(wanted).ok().and_then(|id| session.project.comp(id)).map(|comp| cut_times(&session.project, comp)).unwrap_or_default();
    Ok(View::Comp(Box::new(Composition::capture_at(session, wanted, SHEET_SIDE as u32)?), cuts))
}

fn spread(from: f64, to: f64, count: usize) -> Vec<f64> {
    if count <= 1 {
        return vec![(from + to) / 2.0];
    }
    (0..count).map(|index| from + (to - from) * index as f64 / (count - 1) as f64).collect()
}

fn thinned(times: Vec<f64>, most: usize) -> Vec<f64> {
    if times.len() <= most {
        return times;
    }
    (0..most).map(|index| times[index * (times.len() - 1) / (most - 1).max(1)]).collect()
}

fn times(input: &Value, film: &impl Film, cuts: &[f64]) -> Result<Vec<f64>, String> {
    if film.is_still() {
        return Ok(vec![0.0]);
    }
    let last = (film.duration() - 1.0 / film.frame_rate().max(1.0)).max(0.0);
    let (from, to) = (number(input, "from").unwrap_or(0.0).clamp(0.0, last), number(input, "to").unwrap_or(last).clamp(0.0, last));
    if to < from {
        return Err("to muss nach from liegen.".into());
    }
    let exact: Vec<f64> = list(input, "times").iter().filter_map(Value::as_f64).collect();
    if !exact.is_empty() {
        return match exact.iter().find(|time| !(0.0..=film.duration()).contains(*time)) {
            Some(time) => Err(format!("{} s liegt außerhalb. Die Länge ist {} s.", seconds(*time), seconds(film.duration()))),
            None => Ok(exact.into_iter().take(MAX_COUNT).map(|time| time.min(last)).collect()),
        };
    }
    if flag(input, "around_cuts") == Some(true) {
        let near: Vec<f64> = cuts.iter().filter(|cut| (from..=to).contains(*cut)).flat_map(|cut| [cut - CUT_MARGIN, cut + CUT_MARGIN]).map(|time| time.clamp(0.0, last)).collect();
        return if near.is_empty() { Err("In diesem Bereich gibt es keine Schnitte. Nimm count oder times.".into()) } else { Ok(thinned(near, MAX_COUNT)) };
    }
    let count = number(input, "count").map_or(DEFAULT_COUNT, |count| count.round().clamp(1.0, MAX_COUNT as f64) as usize);
    Ok(spread(from, to, count))
}

pub fn cell_side(count: usize, (width, height): (u32, u32)) -> u32 {
    let columns = columns(count, (width, height));
    let rows = count.div_ceil(columns).max(1);
    let longest = f64::from(width.max(height).max(1));
    let across = SHEET_SIDE / (columns as f64 * f64::from(width) / longest);
    let down = SHEET_SIDE / (rows as f64 * f64::from(height) / longest);
    (across.min(down) as u32).max(SMALLEST_CELL)
}

fn caption(name: &str, film: &impl Film, times: &[f64]) -> String {
    let (width, height) = film.size();
    let across = columns(times.len(), (width, height));
    let rows: Vec<String> = times.chunks(across).map(|row| row.iter().map(|time| seconds(*time)).collect::<Vec<_>>().join(" | ")).collect();
    let length = if film.is_still() { "Standbild".to_string() } else { format!("{} s, {} B/s", seconds(film.duration()), seconds(film.frame_rate())) };
    format!("„{name}“, {width}×{height}, {length}. Zeiten in s, zeilenweise:\n{}", rows.join("\n"))
}

fn sheet(name: &str, film: &impl Film, input: &Value, cuts: &[f64], cancel: &Arc<AtomicBool>) -> Result<ToolOutput, String> {
    let times = times(input, film, cuts)?;
    let side = cell_side(times.len(), film.size());
    let images = film.frames(&times, side, cancel).into_iter().collect::<Result<Vec<Arc<Image>>, String>>()?;
    let sheet = compose(&images, side);
    let png = encode_png(sheet.width, sheet.height, sheet.rgba(), 0).map_err(|error| error.to_string())?;
    Ok(ToolOutput { text: caption(name, film, &times), image: Some(base64::encode(&png)) })
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    if given(input, "item") && flag(input, "around_cuts") == Some(true) {
        return Err(ONLY_COMPS.into());
    }
    let wanted = input.clone();
    let view = read(host.engine(), move |session| view(session, &wanted)).await?;
    let (input, cancel) = (input.clone(), Arc::new(AtomicBool::new(false)));
    let _guard = CancelOnDrop(cancel.clone());
    tauri::async_runtime::spawn_blocking(move || match view {
        View::Comp(composition, cuts) => sheet(&composition.name, composition.as_ref(), &input, &cuts, &cancel),
        View::File(name, path) => sheet(&name, &Clip::open(&path)?, &input, &[], &cancel),
    })
    .await
    .map_err(|_| INTERRUPTED.to_string())?
}

#[cfg(test)]
#[path = "look_tests.rs"]
mod tests;
