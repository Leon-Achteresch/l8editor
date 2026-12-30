use super::scene::CameraWish;
use crate::studio::host::StudioHost;
use l8engine_engine::time::FrameRate;
use serde_json::Value;

const NOT_YET: &str = "Die Kamera eines Videos lässt sich hier noch nicht übernehmen. Lass camera weg.";

pub async fn tracked(_host: &StudioHost<'_>, _wish: CameraWish, _rate: FrameRate, _frames: u32) -> Result<Value, String> {
    Err(NOT_YET.into())
}
