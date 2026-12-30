use super::level::Bounds;
use super::things::{area, shared};
use crate::reference::palette::opaque;
use crate::studio::tools::input::safe_area;
use l8engine_engine::raster::Image;
use std::sync::Arc;

pub const SIDE: u32 = 320;
const CELL: usize = 8;
const LEVELS: [(f32, f32, &str); 3] = [(0.012, 0.02, "sehr ruhig"), (0.03, 0.04, "ruhig"), (0.055, 0.07, "etwas unruhig")];
const LEAST_WIDTH: f64 = 0.22;
const LEAST_HEIGHT: f64 = 0.07;
const LEAST_AREA: f64 = 0.03;
const ENOUGH: f64 = 0.06;
const MOST_AREAS: usize = 3;
const TOUCH: f64 = 0.1;
const EXTREME: f64 = 0.05;
const LUMINANCE: [f32; 3] = [0.2126, 0.7152, 0.0722];

#[derive(Clone, Debug, PartialEq)]
pub struct Quiet {
    pub bounds: Bounds,
    pub calm: &'static str,
    pub light: f64,
    pub bright_text: bool,
    pub contrast: f64,
}

#[derive(Clone, Copy, Default)]
struct Cell {
    detail: f32,
    change: f32,
    light: f32,
}

struct Map {
    columns: usize,
    rows: usize,
    size: [f64; 2],
    cells: Vec<Cell>,
}

#[derive(Clone, Copy)]
struct Block {
    left: usize,
    top: usize,
    width: usize,
    height: usize,
}

fn tones(image: &Image) -> Vec<f32> {
    image.data.iter().map(|pixel| opaque(*pixel).iter().zip(LUMINANCE).map(|(value, weight)| value * weight).sum()).collect()
}

fn linear(value: f32) -> f32 {
    if value <= 0.040_45 { value / 12.92 } else { ((value + 0.055) / 1.055).powf(2.4) }
}

impl Map {
    fn of(frames: &[Arc<Image>], size: [f64; 2]) -> Self {
        let (width, height) = (frames[0].width as usize, frames[0].height as usize);
        let tones: Vec<Vec<f32>> = frames.iter().filter(|frame| frame.data.len() == width * height).map(|frame| tones(frame)).collect();
        let (columns, rows) = (width.div_ceil(CELL), height.div_ceil(CELL));
        let cell = |index: usize| {
            let (left, top) = (index % columns * CELL, index / columns * CELL);
            let spots: Vec<usize> = (top..(top + CELL).min(height)).flat_map(|y| (left..(left + CELL).min(width)).map(move |x| y * width + x)).collect();
            let mean = |value: &dyn Fn(usize) -> f32| spots.iter().map(|at| value(*at)).sum::<f32>() / spots.len().max(1) as f32;
            tones.iter().fold(Cell::default(), |cell, tones_now| {
                let slope = |at: usize| {
                    let right = if (at + 1) % width == 0 { 0.0 } else { (tones_now[at + 1] - tones_now[at]).abs() };
                    let below = tones_now.get(at + width).map_or(0.0, |below| (below - tones_now[at]).abs());
                    right.max(below)
                };
                Cell {
                    detail: cell.detail.max(mean(&slope)),
                    change: cell.change.max(mean(&|at| (tones_now[at] - tones[0][at]).abs())),
                    light: cell.light + mean(&|at| linear(tones_now[at])) / tones.len() as f32,
                }
            })
        };
        Self { columns, rows, size, cells: (0..columns * rows).map(cell).collect() }
    }

    fn bounds(&self, block: Block) -> Bounds {
        let (across, down) = (self.size[0] / self.columns as f64, self.size[1] / self.rows as f64);
        [block.left as f64 * across, block.top as f64 * down, (block.left + block.width) as f64 * across, (block.top + block.height) as f64 * down]
    }

    fn free(&self, taken: &[Bounds], (detail, change): (f32, f32)) -> Vec<bool> {
        let safe = safe_area(self.size[0], self.size[1]);
        self.cells
            .iter()
            .enumerate()
            .map(|(index, cell)| {
                let place = self.bounds(Block { left: index % self.columns, top: index / self.columns, width: 1, height: 1 });
                let least = area(place) * TOUCH;
                cell.detail <= detail && cell.change <= change && area(place) - shared(place, safe) < area(place) / 2.0 && taken.iter().all(|taken| shared(place, *taken) <= least)
            })
            .collect()
    }

    fn largest(&self, free: &[bool]) -> Option<Block> {
        let (least_width, least_height) = ((self.columns as f64 * LEAST_WIDTH).ceil() as usize, (self.rows as f64 * LEAST_HEIGHT).ceil() as usize);
        let mut best: Option<Block> = None;
        let mut heights = vec![0_usize; self.columns];
        for row in 0..self.rows {
            for (column, height) in heights.iter_mut().enumerate() {
                *height = if free[row * self.columns + column] { *height + 1 } else { 0 };
            }
            for left in 0..self.columns {
                let mut height = usize::MAX;
                for right in left..self.columns {
                    height = height.min(heights[right]);
                    if height < least_height {
                        break;
                    }
                    let width = right - left + 1;
                    if width >= least_width && best.is_none_or(|best| width * height > best.width * best.height) {
                        best = Some(Block { left, top: row + 1 - height, width, height });
                    }
                }
            }
        }
        best
    }

    fn told(&self, block: Block, calm: &'static str) -> Quiet {
        let mut lights: Vec<f64> = (0..block.width * block.height).map(|index| self.cells[(block.top + index / block.width) * self.columns + block.left + index % block.width]).map(|cell| f64::from(cell.light)).collect();
        lights.sort_by(f64::total_cmp);
        let at = |share: f64| lights[((lights.len() - 1) as f64 * share).round() as usize];
        let (white, black) = (1.05 / (at(1.0 - EXTREME) + 0.05), (at(EXTREME) + 0.05) / 0.05);
        Quiet { bounds: self.bounds(block), calm, light: lights.iter().sum::<f64>() / lights.len() as f64, bright_text: white >= black, contrast: white.max(black) }
    }
}

pub fn areas(frames: &[Arc<Image>], size: [f64; 2], taken: &[Bounds]) -> Vec<Quiet> {
    if frames.is_empty() {
        return Vec::new();
    }
    let map = Map::of(frames, size);
    let share = |block: Block| (block.width * block.height) as f64 / (map.columns * map.rows) as f64;
    for (index, (detail, change, calm)) in LEVELS.into_iter().enumerate() {
        let mut free = map.free(taken, (detail, change));
        let least = if index + 1 < LEVELS.len() { ENOUGH } else { LEAST_AREA };
        if map.largest(&free).is_none_or(|block| share(block) < least) {
            continue;
        }
        let mut found = Vec::new();
        while let Some(block) = map.largest(&free).filter(|block| found.len() < MOST_AREAS && share(*block) >= LEAST_AREA) {
            found.push(map.told(block, calm));
            for index in 0..block.width * block.height {
                free[(block.top + index / block.width) * map.columns + block.left + index % block.width] = false;
            }
        }
        return found;
    }
    Vec::new()
}

#[cfg(test)]
#[path = "quiet_tests.rs"]
mod tests;
