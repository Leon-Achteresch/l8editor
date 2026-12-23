use l8engine_media::MediaPool;
use l8engine_engine::project::{Footage, FootageKind, ItemId};
use l8engine_engine::raster::{Image, resample};
use l8engine_engine::render::FootageSource;
use l8engine_engine::time::{FrameRate, Tick};
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

pub const CANCELLED: &str = "Analyse abgebrochen.";
pub const NO_VIDEO: &str = "Die Datei enthält kein lesbares Video.";
const FRAME_CACHE_BYTES: usize = 64 * 1024 * 1024;
const MAX_SAMPLE_RATE: f64 = 30.0;
const MIN_SIDE: u32 = 16;
const ITEM: ItemId = ItemId(0);

pub struct Clip {
    footage: Footage,
    pool: MediaPool,
}

impl Clip {
    pub fn open(path: &Path) -> Result<Self, String> {
        let footage = l8engine_media::probe(path).map_err(|_| NO_VIDEO.to_string())?;
        let moving = matches!(footage.kind, FootageKind::Video | FootageKind::Still);
        if !moving || footage.width < MIN_SIDE || footage.height < MIN_SIDE {
            return Err(NO_VIDEO.into());
        }
        Ok(Self { footage, pool: MediaPool::with_budget(FRAME_CACHE_BYTES) })
    }

    pub fn size(&self) -> (u32, u32) {
        (self.footage.width, self.footage.height)
    }

    pub fn duration(&self) -> f64 {
        if self.is_still() { 0.0 } else { self.footage.duration.seconds().max(0.0) }
    }

    pub fn is_still(&self) -> bool {
        self.footage.kind == FootageKind::Still
    }

    pub fn frame_rate(&self) -> f64 {
        rate_of(self.footage.frame_rate)
    }

    pub fn has_audio(&self) -> bool {
        self.footage.has_audio
    }

    pub fn sample_rate(&self) -> f64 {
        self.frame_rate().clamp(1.0, MAX_SAMPLE_RATE)
    }

    pub fn frame(&self, time: f64, long_side: u32, cancel: &Arc<AtomicBool>) -> Result<Arc<Image>, String> {
        let (width, height) = fit(self.size(), long_side);
        let mut frame = None;
        self.pool.cancellable(cancel, &mut || {
            frame = self.pool.frame_at_size(ITEM, &self.footage, Tick::from_seconds_f64(time), width, height);
        });
        if cancel.load(Ordering::Relaxed) {
            return Err(CANCELLED.into());
        }
        let frame = frame.ok_or_else(|| self.problem())?;
        if (frame.width, frame.height) == (width, height) {
            return Ok(frame);
        }
        Ok(Arc::new(resample(&frame, width, height)))
    }

    pub fn audio(&self, start: f64, seconds: f64, rate: u32) -> Vec<f32> {
        if !self.has_audio() {
            return Vec::new();
        }
        let frames = (seconds * f64::from(rate)) as usize;
        let stereo = self.pool.audio_samples(&self.footage, Tick::from_seconds_f64(start), frames, rate);
        stereo.as_chunks::<2>().0.iter().map(|[left, right]| (left + right) * 0.5).map(|value| if value.is_finite() { value } else { 0.0 }).collect()
    }

    pub fn reopen(&self) {
        self.pool.forget(&self.footage.path);
    }

    fn problem(&self) -> String {
        match self.pool.problem(&self.footage) {
            Some(_) => format!("l8editor kann dieses Video nicht lesen ({}). Die Datei ist beschädigt oder ihr Format wird nicht unterstützt.", self.footage.codec),
            None => NO_VIDEO.into(),
        }
    }
}

fn rate_of(rate: FrameRate) -> f64 {
    rate.num as f64 / rate.den.max(1) as f64
}

pub fn fit((width, height): (u32, u32), long_side: u32) -> (u32, u32) {
    let scale = (f64::from(long_side) / f64::from(width.max(height).max(1))).min(1.0);
    let side = |value: u32| ((f64::from(value) * scale).round() as u32).max(1);
    (side(width), side(height))
}

#[cfg(test)]
mod tests {
    use super::fit;

    #[test]
    fn frames_shrink_to_the_long_side_and_never_grow() {
        assert_eq!(fit((1920, 1080), 320), (320, 180));
        assert_eq!(fit((1080, 1920), 320), (180, 320));
        assert_eq!(fit((64, 36), 320), (64, 36));
        assert_eq!(fit((4000, 16), 320), (320, 1));
    }
}
