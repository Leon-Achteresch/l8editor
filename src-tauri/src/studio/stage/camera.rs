use super::scene::CameraWish;
use crate::ai::turn_log::TurnEvent;
use crate::reference::command::CancelOnDrop;
use crate::studio::host::StudioHost;
use crate::studio::space::camera::StageCameraTrack;
use crate::studio::space::solved_track;
use crate::studio::tools::input::{footage, item};
use l8engine_engine::Session;
use l8engine_engine::time::FrameRate;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;
use std::time::SystemTime;

const TRACKING: &str = "Kamera wird gelöst";
const INTERRUPTED: &str = "Das Lösen der Kamera wurde unterbrochen.";
const SOLVED_AGAIN: &str = "Die Kamera wurde neu gelöst, weil Video, from, Bildrate oder Länge nicht mehr passen. Ursprung und Maßstab können sich verschoben haben: Prüfe mit preview, ob alles noch richtig steht.";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct UsedCamera {
    medium: (u64, u64),
    from: f64,
    fps: f64,
    track: StageCameraTrack,
}

fn medium(session: &Session, wanted: &Value) -> Option<(u64, u64)> {
    let facts = std::fs::metadata(session.stored_path(&footage(item(session, wanted).ok()?)?.path).ok()?).ok()?;
    let changed = facts.modified().ok()?.duration_since(SystemTime::UNIX_EPOCH).ok()?;
    Some((facts.len(), changed.as_millis() as u64))
}

impl UsedCamera {
    pub fn track(&self, frames: usize) -> StageCameraTrack {
        let mut track = self.track.clone();
        track.fov.truncate(frames);
        track.position.truncate(frames);
        track.quaternion.truncate(frames);
        track
    }
}

pub async fn tracked(host: &StudioHost<'_>, wish: CameraWish, rate: FrameRate, frames: u32, before: Option<UsedCamera>) -> Result<(UsedCamera, Option<&'static str>), String> {
    let (from, fps, frames) = (wish.from, rate.as_f64(), frames as usize);
    let (medium, solve) = host.read(move |session| Ok((medium(session, &wish.item).unwrap_or_default(), solved_track(session, &wish.item, from, fps, frames)?))).await?;
    let hint = before.is_some().then_some(SOLVED_AGAIN);
    if let Some(known) = before.filter(|known| (known.medium, known.from, known.fps) == (medium, from, fps) && known.track.fov.len() >= frames) {
        return Ok((known, None));
    }
    (host.report)(TurnEvent::Progress { text: TRACKING.into(), share: 0.0 });
    let cancel = Arc::new(AtomicBool::new(false));
    let _guard = CancelOnDrop(cancel.clone());
    let track = tauri::async_runtime::spawn_blocking(move || solve(&cancel)).await.map_err(|_| INTERRUPTED.to_string())??;
    Ok((UsedCamera { medium, from, fps, track }, hint))
}
