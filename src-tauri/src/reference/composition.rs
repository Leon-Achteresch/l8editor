use super::film::Film;
use super::footage::{CANCELLED, fit};
use super::sample::ANALYSIS_SIDE;
use crate::preview::PreviewSource;
use crate::preview_pool;
use l8engine_engine::Session;
use l8engine_engine::raster::{Image, resample};
use l8engine_engine::time::{FrameRate, Tick};
use rayon::prelude::*;
use serde_json::Value;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

const NO_COMPOSITION: &str = "Diese Komposition gibt es nicht. get_project nennt alle.";

pub struct Composition {
    pub name: String,
    source: PreviewSource,
    size: (u32, u32),
    duration: f64,
    frame_rate: FrameRate,
}

impl Composition {
    pub fn capture(session: &Session, wanted: Option<&Value>) -> Result<Self, String> {
        Self::capture_at(session, wanted, ANALYSIS_SIDE)
    }

    pub fn capture_at(session: &Session, wanted: Option<&Value>, side: u32) -> Result<Self, String> {
        let id = session.resolve_comp(wanted).map_err(|_| NO_COMPOSITION)?;
        let comp = session.project.comp(id).ok_or(NO_COMPOSITION)?;
        Ok(Self {
            name: session.project.item(id).map(|item| item.name.clone()).unwrap_or_default(),
            source: PreviewSource::of(session, id, side)?,
            size: (comp.width, comp.height),
            duration: comp.duration.seconds(),
            frame_rate: comp.frame_rate,
        })
    }
}

impl Film for Composition {
    fn size(&self) -> (u32, u32) {
        self.size
    }

    fn duration(&self) -> f64 {
        self.duration
    }

    fn frame_rate(&self) -> f64 {
        self.frame_rate.as_f64()
    }

    fn frame(&self, time: f64, long_side: u32, cancel: &Arc<AtomicBool>) -> Result<Arc<Image>, String> {
        if cancel.load(Ordering::Relaxed) {
            return Err(CANCELLED.into());
        }
        let start = self.frame_rate.tick_of(self.frame_rate.frame_at(Tick::from_seconds_f64(time)));
        let image = Image::from_rgba8(self.source.width, self.source.height, &self.source.render_in_time(start)?);
        let (width, height) = fit(self.size, long_side);
        Ok(Arc::new(if (image.width, image.height) == (width, height) { image } else { resample(&image, width, height) }))
    }

    fn frames(&self, times: &[f64], long_side: u32, cancel: &Arc<AtomicBool>) -> Vec<Result<Arc<Image>, String>> {
        let render = || times.par_iter().map(|time| self.frame(*time, long_side, cancel)).collect();
        preview_pool::run(render).unwrap_or_else(|error| vec![Err(error)])
    }
}
