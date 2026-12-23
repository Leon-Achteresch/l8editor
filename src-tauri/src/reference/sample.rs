use super::palette::{self, Histogram};
use super::text_area;
use l8engine_engine::raster::cuts::{Signature, dissimilarity, signature};
use l8engine_engine::raster::flow::{Flow, block_flow};
use l8engine_engine::raster::{Image, resample};

pub const ANALYSIS_SIDE: u32 = 320;
const MOTION_SIDE: u32 = 128;
const TINY_SIDE: u32 = 16;
const FLOW_BLOCK: u32 = 8;
const FLOW_RADIUS: i32 = 4;
const CHANGE_FLOOR: f32 = 0.05;
const STILL_VECTOR: f32 = 0.35;
const CONTENT_DISTANCE: f32 = 0.08;
const EDGE: f32 = 0.06;
const SHADE: f32 = 0.004;
pub const GRID: usize = 3;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Sample {
    pub time: f64,
    pub change: f32,
    pub shift: [f32; 2],
    pub zoom: f32,
    pub spin: f32,
    pub break_score: f32,
    pub brightness: f32,
    pub contrast: f32,
    pub saturation: f32,
    pub content: f32,
    pub detail: f32,
    pub shading: f32,
    pub text: f32,
    pub cells: [f32; GRID * GRID],
    pub background: [f32; 3],
    pub tiny: Vec<[f32; 3]>,
}

pub struct Look {
    pub sample: Sample,
    small: Image,
    signature: Signature,
}

impl Look {
    pub fn of(time: f64, frame: &Image) -> Self {
        let small = shrink(frame, MOTION_SIDE);
        Self { sample: look(time, frame, &small), signature: signature(&small), small }
    }

    pub fn after(&self, previous: &Look) -> Sample {
        let mut sample = self.sample.clone();
        sample.change = change(&previous.small, &self.small);
        if sample.change > 0.0 {
            sample.break_score = dissimilarity(&previous.signature, &self.signature);
            movement(&mut sample, &block_flow(&previous.small, &self.small, FLOW_BLOCK, FLOW_RADIUS));
        }
        sample
    }
}

fn shrink(frame: &Image, side: u32) -> Image {
    let (width, height) = super::footage::fit((frame.width, frame.height), side);
    resample(frame, width, height)
}

fn luma(color: [f32; 3]) -> f32 {
    0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2]
}

fn change(before: &Image, after: &Image) -> f32 {
    let differences = before.data.iter().zip(&after.data).map(|(a, b)| {
        let (a, b) = (palette::opaque(*a), palette::opaque(*b));
        a.iter().zip(b).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max)
    });
    differences.filter(|difference| *difference > CHANGE_FLOOR).sum::<f32>() / after.data.len().max(1) as f32
}

fn movement(sample: &mut Sample, flow: &Flow) {
    let (center_x, center_y) = (flow.cols as f32 / 2.0, flow.rows as f32 / 2.0);
    let (mut moving, mut shift, mut radial, mut tangential, mut reach) = (0.0f32, [0.0f32; 2], 0.0f32, 0.0f32, 0.0f32);
    for (index, [x, y]) in flow.v.iter().copied().enumerate() {
        if x.hypot(y) < STILL_VECTOR {
            continue;
        }
        let from_x = (index % flow.cols) as f32 + 0.5 - center_x;
        let from_y = (index / flow.cols) as f32 + 0.5 - center_y;
        moving += 1.0;
        shift[0] += x;
        shift[1] += y;
        radial += from_x * x + from_y * y;
        tangential += from_x * y - from_y * x;
        reach += from_x.hypot(from_y) * x.hypot(y);
    }
    if moving == 0.0 {
        return;
    }
    sample.shift = shift.map(|value| value / moving / flow.width.max(1) as f32);
    sample.zoom = radial / reach.max(f32::EPSILON);
    sample.spin = tangential / reach.max(f32::EPSILON);
}

fn look(time: f64, frame: &Image, small: &Image) -> Sample {
    let (width, height) = (frame.width as usize, frame.height as usize);
    let colors: Vec<[f32; 3]> = frame.data.iter().map(|pixel| palette::opaque(*pixel)).collect();
    let lumas: Vec<f32> = colors.iter().map(|color| luma(*color)).collect();
    let background = border_color(&colors, width, height);
    let count = colors.len().max(1) as f32;
    let brightness = lumas.iter().sum::<f32>() / count;
    let contrast = (lumas.iter().map(|value| (value - brightness).powi(2)).sum::<f32>() / count).sqrt();
    let saturation = colors.iter().map(|color| spread(*color)).sum::<f32>() / count;
    let (content, cells) = occupancy(small, background);
    let (detail, shading) = structure(&lumas, width, height);
    Sample {
        time,
        brightness,
        contrast,
        saturation,
        content,
        detail,
        shading,
        text: text_area::share(&lumas, width, height),
        cells,
        background,
        tiny: shrink(frame, TINY_SIDE).data.iter().map(|pixel| palette::opaque(*pixel)).collect(),
        ..Sample::default()
    }
}

fn occupancy(small: &Image, background: [f32; 3]) -> (f32, [f32; GRID * GRID]) {
    let (width, height) = (small.width as usize, small.height as usize);
    let backdrop = palette::oklab(background);
    let mut cells = [0.0f32; GRID * GRID];
    for (index, pixel) in small.data.iter().enumerate() {
        if palette::distance(palette::oklab(palette::opaque(*pixel)), backdrop) >= CONTENT_DISTANCE {
            cells[index / width * GRID / height * GRID + index % width * GRID / width] += 1.0;
        }
    }
    let filled: f32 = cells.iter().sum();
    (filled / small.data.len().max(1) as f32, cells.map(|cell| cell / filled.max(1.0)))
}

fn spread(color: [f32; 3]) -> f32 {
    let high = color.iter().copied().fold(0.0, f32::max);
    let low = color.iter().copied().fold(1.0, f32::min);
    high - low
}

fn border_color(colors: &[[f32; 3]], width: usize, height: usize) -> [f32; 3] {
    let mut border = Histogram::default();
    let on_border = |index: usize| {
        let (x, y) = (index % width, index / width);
        x < 2 || y < 2 || x + 2 >= width || y + 2 >= height
    };
    let pixels = colors.iter().enumerate().filter(|(index, _)| on_border(*index)).map(|(_, [r, g, b])| [*r, *g, *b, 1.0]);
    let pixels: Vec<[f32; 4]> = pixels.collect();
    border.add(&Image { width: pixels.len() as u32, height: 1, data: pixels });
    border.dominant()
}

fn structure(lumas: &[f32], width: usize, height: usize) -> (f32, f32) {
    let (mut edges, mut shades, mut count) = (0.0f32, 0.0f32, 0.0f32);
    for y in 1..height.saturating_sub(1) {
        for x in 1..width.saturating_sub(1) {
            let at = y * width + x;
            let slope = (lumas[at + 1] - lumas[at - 1]).hypot(lumas[at + width] - lumas[at - width]) * 0.5;
            count += 1.0;
            if slope > EDGE {
                edges += 1.0;
            } else if slope > SHADE {
                shades += 1.0;
            }
        }
    }
    (edges / count.max(1.0), shades / count.max(1.0))
}

#[cfg(test)]
#[path = "sample_tests.rs"]
mod tests;
