use super::level::Bounds;
use crate::preview_pool;
use crate::reference::footage::{CANCELLED, fit};
use crate::studio::tools::cuts::Scenery;
use l8engine_engine::project::{ItemId, LayerId, Project};
use l8engine_engine::raster::Image;
use l8engine_engine::render::budget::limited;
use l8engine_engine::render::{RenderOpts, Renderer};
use l8engine_engine::time::Tick;
use rayon::prelude::*;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

pub const SIDE: u32 = 640;
const PATIENCE: Duration = Duration::from_secs(8);
const FAINT: f32 = 0.1;
const SOLID: f32 = 0.8;
const NOTHING: f32 = 0.004;
const STRIDE: usize = 2;

pub type Chain = Vec<(ItemId, LayerId)>;

pub struct Seen {
    width: usize,
    scale: f64,
    pub alpha: Vec<u8>,
    pub soft: Option<Bounds>,
    pub solid: Option<Bounds>,
}

impl Seen {
    pub fn keep_within(&self, [left, top, right, bottom]: Bounds, open: &mut [u32]) {
        for (index, open) in open.iter_mut().enumerate() {
            let (x, y) = ((index % self.width) as f64 / self.scale, (index / self.width) as f64 / self.scale);
            if x < left || x > right || y < top || y > bottom {
                *open = 0;
            }
        }
    }
}

fn only(project: &Project, chain: &Chain) -> Project {
    let mut project = project.clone();
    for (comp, shown) in chain {
        let Some(comp) = project.comp_mut(*comp) else { continue };
        for id in comp.layers.iter().filter(|layer| layer.switches.solo != (layer.id == *shown)).map(|layer| layer.id).collect::<Vec<_>>() {
            if let Some(layer) = comp.layer_mut(id) {
                layer.switches.solo = id == *shown;
            }
        }
    }
    project
}

fn edge(peaks: &[f32], limit: f32) -> Option<f64> {
    let first = peaks.iter().position(|peak| *peak >= limit)?;
    let inner = peaks.get(first + 1).copied().unwrap_or(peaks[first]).max(peaks[first]);
    Some(first as f64 + 1.0 - f64::from(peaks[first] / inner))
}

fn bounds(columns: &[f32], rows: &[f32], limit: f32, scale: f64) -> Option<Bounds> {
    let back = |peaks: &[f32]| edge(&peaks.iter().rev().copied().collect::<Vec<_>>(), limit).map(|gap| peaks.len() as f64 - gap);
    Some([edge(columns, limit)?, edge(rows, limit)?, back(columns)?, back(rows)?].map(|value| value / scale))
}

pub fn measured(image: &Image, scale: f64) -> Seen {
    let (width, height) = (image.width as usize, image.height as usize);
    let (mut columns, mut rows) = (vec![0.0_f32; width], vec![0.0_f32; height]);
    for (row, pixels) in image.data.chunks_exact(width.max(1)).enumerate() {
        for (column, pixel) in pixels.iter().enumerate() {
            columns[column] = columns[column].max(pixel[3]);
            rows[row] = rows[row].max(pixel[3]);
        }
    }
    let peak = rows.iter().copied().fold(0.0, f32::max);
    let found = |share: f32| (peak > NOTHING).then(|| bounds(&columns, &rows, peak * share, scale)).flatten();
    let coarse = image.data.chunks_exact(width.max(1)).step_by(STRIDE).flat_map(|row| row.iter().step_by(STRIDE));
    Seen { width: width.div_ceil(STRIDE), scale: scale / STRIDE as f64, alpha: coarse.map(|pixel| (pixel[3].clamp(0.0, 1.0) * 255.0).round() as u8).collect(), soft: found(FAINT), solid: found(SOLID) }
}

pub fn look(scenery: &Scenery, (root, time): (ItemId, Tick), chains: &[Chain], cancel: &Arc<AtomicBool>) -> Result<Vec<Option<Seen>>, String> {
    let Some(comp) = scenery.project.comp(root) else { return Ok(Vec::new()) };
    let (width, _) = fit((comp.width, comp.height), SIDE);
    let scale = f64::from(width) / f64::from(comp.width.max(1));
    let one = |chain: &Chain| {
        if cancel.load(Ordering::Relaxed) {
            return Err(CANCELLED.to_string());
        }
        let project = only(&scenery.project, chain);
        let deadline = Some(Instant::now() + PATIENCE);
        let mut renderer = Renderer::new(&project, scenery.footage(), RenderOpts { scale, motion_blur: false, deadline, ..RenderOpts::default() });
        renderer.expr = scenery.expr();
        Ok(limited(deadline, || {
            let image = renderer.comp_frame(root, time);
            (!renderer.out_of_time()).then(|| measured(&image, scale))
        }))
    };
    preview_pool::run(|| chains.par_iter().map(one).collect())?
}
