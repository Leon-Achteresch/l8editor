use l8engine_project::ItemKind;
use l8engine_render::audio::peak_summary;
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::super::{bad, f_p};
use crate::{Result, Session};

const CMD: &str = "audio.peaks";
const MAX_SECONDS: f64 = 120.0;
const SAMPLES_PER_VALUE: usize = 80;
const STEPS: f32 = 127.0;

pub(super) fn peaks(s: &mut Session, p: &Value) -> Result<Value> {
    let id = p.get("item").and_then(Value::as_u64).map(l8engine_project::ItemId).ok_or_else(|| bad(CMD, "missing `item`"))?;
    let Some(ItemKind::Footage(footage)) = s.project.item(id).map(|item| &item.kind) else { return Err(bad(CMD, "not a media item")) };
    if !footage.has_audio {
        return Err(bad(CMD, "the media has no sound"));
    }
    let rate = p.get("rate").and_then(Value::as_u64).unwrap_or(50).clamp(10, 200) as usize;
    let length = footage.duration.seconds();
    let from = f_p(p, "from").unwrap_or(0.0).clamp(0.0, length);
    let to = f_p(p, "to").unwrap_or(length).clamp(from, length.min(from + MAX_SECONDS));
    let sample_rate = (SAMPLES_PER_VALUE * rate) as u32;
    let first = (from * rate as f64).floor() as usize;
    let last = (to * rate as f64).ceil() as usize;
    let mut values: Vec<i8> = Vec::with_capacity((last - first) * 2);
    for second in (first..last).step_by(rate) {
        let count = rate.min(last - second);
        let start = Tick::from_units((second * SAMPLES_PER_VALUE) as i64, i64::from(sample_rate));
        let samples = s.footage.audio(id, footage, start, count * SAMPLES_PER_VALUE, sample_rate).unwrap_or_else(|| vec![0.0; count * SAMPLES_PER_VALUE * 2]);
        for [min_left, max_left, min_right, max_right] in peak_summary(&samples, SAMPLES_PER_VALUE) {
            let step = |value: f32| (value.clamp(-1.0, 1.0) * STEPS).round() as i8;
            values.push(step(min_left.min(min_right)));
            values.push(step(max_left.max(max_right)));
        }
    }
    Ok(json!({"rate": rate, "from": first as f64 / rate as f64, "duration": length, "peaks": values}))
}
