use l8engine_engine::raster::Image;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const MAX_SAMPLE_RATE: f64 = 30.0;

pub trait Film {
    fn size(&self) -> (u32, u32);
    fn duration(&self) -> f64;
    fn frame_rate(&self) -> f64;
    fn frame(&self, time: f64, long_side: u32, cancel: &Arc<AtomicBool>) -> Result<Arc<Image>, String>;

    fn is_still(&self) -> bool {
        false
    }

    fn sample_rate(&self) -> f64 {
        self.frame_rate().clamp(1.0, MAX_SAMPLE_RATE)
    }

    fn audio(&self, _start: f64, _seconds: f64, _rate: u32) -> Vec<f32> {
        Vec::new()
    }

    fn reopen(&self) {}

    fn frames(&self, times: &[f64], long_side: u32, cancel: &Arc<AtomicBool>) -> Vec<Result<Arc<Image>, String>> {
        let mut frames = Vec::with_capacity(times.len());
        for time in times {
            let frame = self.frame(*time, long_side, cancel);
            let failed = frame.is_err();
            frames.push(frame);
            if failed {
                break;
            }
        }
        frames
    }
}
