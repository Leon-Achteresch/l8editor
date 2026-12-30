use super::scene::CameraWish;
use crate::ai::turn_log::TurnEvent;
use crate::reference::command::CancelOnDrop;
use crate::studio::host::StudioHost;
use crate::studio::space::solved_track;
use l8engine_engine::time::FrameRate;
use serde_json::Value;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const TRACKING: &str = "Kamera wird gelöst";
const INTERRUPTED: &str = "Das Lösen der Kamera wurde unterbrochen.";

pub async fn tracked(host: &StudioHost<'_>, wish: CameraWish, rate: FrameRate, frames: u32) -> Result<Value, String> {
    let solve = host.read(move |session| solved_track(session, &wish.item, wish.from, rate.as_f64(), frames as usize)).await?;
    (host.report)(TurnEvent::Progress { text: TRACKING.into(), share: 0.0 });
    let cancel = Arc::new(AtomicBool::new(false));
    let _guard = CancelOnDrop(cancel.clone());
    let track = tauri::async_runtime::spawn_blocking(move || solve(&cancel)).await.map_err(|_| INTERRUPTED.to_string())??;
    serde_json::to_value(track).map_err(|error| error.to_string())
}
