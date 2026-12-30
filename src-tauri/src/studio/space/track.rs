use super::camera::{CameraJob, SolvedCamera, Watch};
use super::path;
use super::picture::{self, Cell, Plan};
use super::image_of;
use crate::ai::agent::ToolOutput;
use crate::ai::turn_log::TurnEvent;
use crate::reference::command::CancelOnDrop;
use crate::reference::film::Film;
use crate::studio::host::StudioHost;
use crate::studio::tools::input::list;
use serde_json::Value;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::time::Duration;

const SHOWN: usize = 3;
const LONGEST: f64 = 20.0;
const PAUSE: Duration = Duration::from_millis(500);
const PARTS: f64 = 1_000.0;
const SOLVING: &str = "Kamera wird im Raum gelöst";
const NEEDS_ITEM: &str = "track braucht item: die Nummer eines Videos.";
const INTERRUPTED: &str = "Das Lösen der Kamera wurde unterbrochen.";

fn span(input: &Value) -> (f64, Option<f64>) {
    let times = || list(input, "times").iter().filter_map(Value::as_f64);
    let (first, last) = (times().reduce(f64::min), times().reduce(f64::max));
    match (first, last) {
        (Some(first), Some(last)) if last > first => (first, Some(last)),
        (Some(first), _) => (first, None),
        _ => (0.0, None),
    }
}

fn answer(job: &CameraJob, camera: &SolvedCamera, cancel: &Arc<AtomicBool>) -> Result<ToolOutput, String> {
    let film = job.film()?;
    let times: Vec<f64> = (0..SHOWN).map(|index| camera.from + (camera.to() - camera.from) * index as f64 / (SHOWN - 1) as f64).collect();
    let plan = Plan::new(times.len(), film.size());
    let images = film.frames(&times, plan.side(), cancel).into_iter().collect::<Result<Vec<_>, _>>()?;
    let anchors = path::anchors(camera, camera.from);
    let scale = f64::from(film.size().0) / camera.size[0];
    let large = |spot: [f64; 2]| spot.map(|value| value * scale);
    let cell = |time: &f64| {
        let pose = camera.pose_at(*time);
        Cell {
            time: Some(*time),
            ground: path::ground(camera, *time).into_iter().map(|line| line.map(large)).collect(),
            spots: anchors.iter().filter_map(|anchor| Some((anchor.number, large(path::seen(&pose, camera.size, anchor.position)?)))).collect(),
            ..Cell::default()
        }
    };
    let canvas = picture::draw(&plan, film.size(), &images, &times.iter().map(cell).collect::<Vec<_>>());
    Ok(ToolOutput { text: path::told(&job.name, camera, &anchors, camera.from), image: Some(image_of(&canvas)?) })
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let item = input.get("item").filter(|item| !item.is_null()).cloned().ok_or(NEEDS_ITEM)?;
    let (from, to) = span(input);
    let job = host.read(move |session| CameraJob::new(session, &item, from, Some(to.unwrap_or(from + LONGEST).min(from + LONGEST)))).await?;
    let (cancel, share) = (Arc::new(AtomicBool::new(false)), Arc::new(AtomicU32::new(0)));
    let _guard = CancelOnDrop(cancel.clone());
    let done = share.clone();
    let mut work = tauri::async_runtime::spawn_blocking(move || {
        let progress = |share: f64| done.store((share * PARTS) as u32, Ordering::Relaxed);
        let camera = job.run(&Watch { cancel: &cancel, progress: &progress })?;
        answer(&job, &camera, &cancel)
    });
    loop {
        tokio::select! {
            finished = &mut work => return finished.map_err(|_| INTERRUPTED.to_string())?,
            () = tokio::time::sleep(PAUSE) => (host.report)(TurnEvent::Progress { text: SOLVING.into(), share: f64::from(share.load(Ordering::Relaxed)) / PARTS }),
        }
    }
}
