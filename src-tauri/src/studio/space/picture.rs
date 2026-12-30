use super::canvas::{Area, Canvas, Color, text_size};
use super::level::{Bounds, Spot, around};
use super::things::corners;
use crate::reference::palette::opaque;
use crate::studio::tools::input::seconds;
use l8engine_engine::raster::{Image, resample};
use std::sync::Arc;

const SHEET_SIDE: usize = 1_280;
const GAP: usize = 10;
const MARGIN: (usize, usize) = (54, 22);
const LARGEST_GROWTH: f64 = 3.0;
const LETTER: usize = 2;
const PAPER: Color = [24, 26, 30];
const LABEL: Color = [214, 218, 226];
const DARK: Color = [12, 12, 14];
const BRIGHT: Color = [255, 255, 255];
const FREE: Color = [72, 220, 120];
const GROUND: Color = [90, 210, 255];
const INKS: [Color; 8] = [[255, 92, 92], [70, 170, 255], [255, 196, 46], [190, 120, 255], [255, 140, 40], [40, 214, 205], [255, 110, 190], [170, 220, 60]];
const GRID: f32 = 0.3;
const STEPS: [usize; 4] = [10, 20, 25, 50];
const DASH: f64 = 7.0;
const PAD: i64 = 3;
const MOST_SHIFTS: usize = 40;

pub struct Mark {
    pub number: usize,
    pub outline: Vec<Spot>,
    pub fills: bool,
}

#[derive(Default)]
pub struct Cell {
    pub time: Option<f64>,
    pub marks: Vec<Mark>,
    pub free: Vec<Bounds>,
    pub ground: Vec<[Spot; 2]>,
    pub spots: Vec<(usize, Spot)>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Plan {
    pub width: usize,
    pub height: usize,
    columns: usize,
    rows: usize,
    head: usize,
}

struct Pen<'a> {
    canvas: &'a mut Canvas,
    inside: Area,
    size: (f64, f64),
    scale: f64,
    tags: Vec<Area>,
}

impl Plan {
    pub fn new(count: usize, size: (u32, u32)) -> Self {
        let head = if count > 1 { MARGIN.1 } else { 0 };
        let (width, height) = (f64::from(size.0.max(1)), f64::from(size.1.max(1)));
        let room = |parts: usize, margins: usize| ((SHEET_SIDE - GAP * (parts - 1)) / parts - margins) as f64;
        let scale = |columns: usize| (room(columns, 2 * MARGIN.0) / width).min(room(count.div_ceil(columns), 2 * MARGIN.1 + head) / height).min(LARGEST_GROWTH);
        let columns = (1..=count.max(1)).max_by(|a, b| scale(*a).total_cmp(&scale(*b)).then(b.cmp(a))).unwrap_or(1);
        let side = |value: f64| ((value * scale(columns)).round() as usize).max(1);
        Self { width: side(width), height: side(height), columns, rows: count.div_ceil(columns).max(1), head }
    }

    pub fn side(&self) -> u32 {
        self.width.max(self.height) as u32
    }

    fn cell(&self) -> (usize, usize) {
        (self.width + 2 * MARGIN.0, self.height + 2 * MARGIN.1 + self.head)
    }
}

pub fn ink(number: usize) -> Color {
    INKS[number.saturating_sub(1) % INKS.len()]
}

impl Pen<'_> {
    fn at(&self, [x, y]: Spot) -> Spot {
        [self.inside.left as f64 + x * self.scale, self.inside.top as f64 + y * self.scale]
    }

    fn paint(&mut self, image: &Image) {
        let (width, height) = ((self.inside.right - self.inside.left) as u32, (self.inside.bottom - self.inside.top) as u32);
        let image = if (image.width, image.height) == (width, height) { std::borrow::Cow::Borrowed(image) } else { std::borrow::Cow::Owned(resample(image, width, height)) };
        for (index, pixel) in image.data.iter().enumerate() {
            let (x, y) = ((index % width as usize) as i64, (index / width as usize) as i64);
            self.canvas.mix(self.inside.left + x, self.inside.top + y, opaque(*pixel).map(|value| (value.clamp(0.0, 1.0) * 255.0).round() as u8), 1.0);
        }
    }

    fn grid(&mut self) {
        let Area { left, top, right, bottom } = self.inside;
        let step = |length: i64, room: i64| STEPS.into_iter().find(|step| length * *step as i64 / 100 >= room).unwrap_or(50);
        let (across, down) = (step(right - left, text_size("0000", LETTER).0 + 6), step(bottom - top, text_size("0", LETTER).1 + 8));
        let soften = |canvas: &mut Canvas, x: i64, y: i64| {
            let color = if canvas.light(x, y) > 128 { DARK } else { BRIGHT };
            canvas.mix(x, y, color, GRID);
        };
        for percent in (0..=100).step_by(across) {
            let x = left + (right - left) * percent as i64 / 100;
            if percent % 100 != 0 {
                (top..bottom).for_each(|y| soften(self.canvas, x, y));
            }
            let place = |text: &str| x - text_size(text, LETTER).0 / 2;
            let (share, pixels) = (format!("{percent}%"), format!("{:.0}", self.size.0 * percent as f64 / 100.0));
            self.canvas.write(&share, (place(&share), top - text_size("0", LETTER).1 - 4), LETTER, LABEL);
            self.canvas.write(&pixels, (place(&pixels), bottom + 4), LETTER, LABEL);
        }
        for percent in (0..=100).step_by(down) {
            let y = top + (bottom - top) * percent as i64 / 100;
            if percent % 100 != 0 {
                (left..right).for_each(|x| soften(self.canvas, x, y));
            }
            let (share, pixels) = (format!("{percent}%"), format!("{:.0}", self.size.1 * percent as f64 / 100.0));
            let tall = text_size("0", LETTER).1;
            let height = (y - tall / 2).clamp(top, (bottom - tall).max(top));
            self.canvas.write(&share, (left - text_size(&share, LETTER).0 - 5, height), LETTER, LABEL);
            self.canvas.write(&pixels, (right + 5, height), LETTER, LABEL);
        }
    }

    fn polygon(&mut self, outline: &[Spot], color: Color, thick: i64, dash: Option<f64>) {
        let points: Vec<Spot> = outline.iter().map(|point| self.at(*point)).collect();
        for (index, point) in points.iter().enumerate() {
            self.canvas.line([*point, points[(index + 1) % points.len()]], self.inside, (color, thick, dash));
        }
    }

    fn letter(&self) -> usize {
        if self.inside.right - self.inside.left > 640 { LETTER + 1 } else { LETTER }
    }

    fn above(&self, [x, y]: Spot) -> Spot {
        [x, y - (text_size("0", self.letter()).1 + 2 * PAD + 2) as f64]
    }

    fn tag(&mut self, text: &str, [x, y]: Spot, color: Color) {
        let scale = self.letter();
        let (width, height) = text_size(text, scale);
        let (width, height) = (width + 2 * PAD, height + 2 * PAD);
        let left = (x.round() as i64).clamp(self.inside.left, (self.inside.right - width).max(self.inside.left));
        let top = (y.round() as i64).clamp(self.inside.top, (self.inside.bottom - height).max(self.inside.top));
        let mut area = Area { left, top, right: left + width, bottom: top + height };
        for _ in 0..MOST_SHIFTS {
            let Some(other) = self.tags.iter().find(|other| other.meets(&area)) else { break };
            area = area.moved(other.right + 1 - area.left, 0);
            if area.right > self.inside.right {
                area = area.moved(left - area.left, height + 1);
            }
        }
        self.tags.push(area);
        self.canvas.fill(Area { left: area.left - 1, top: area.top - 1, right: area.right + 1, bottom: area.bottom + 1 }, DARK);
        self.canvas.fill(area, color);
        self.canvas.write(text, (area.left + PAD, area.top + PAD), scale, DARK);
    }

    fn marks(&mut self, cell: &Cell) {
        for line in &cell.ground {
            let line = [self.at(line[0]), self.at(line[1])];
            self.canvas.line(line, self.inside, (GROUND, 1, None));
        }
        for (index, free) in cell.free.iter().enumerate() {
            self.polygon(&corners(*free), FREE, 2, Some(DASH));
            let place = self.at([free[2], free[3]]);
            let label = format!("F{}", index + 1);
            let size = text_size(&label, LETTER + 1);
            self.tag(&label, [place[0] - size.0 as f64 - 8.0, place[1] - size.1 as f64 - 8.0], FREE);
        }
        for mark in cell.marks.iter().rev().filter(|mark| !mark.fills) {
            self.polygon(&mark.outline, DARK, 4, None);
        }
        for mark in cell.marks.iter().rev().filter(|mark| !mark.fills) {
            self.polygon(&mark.outline, ink(mark.number), 2, None);
        }
        for mark in &cell.marks {
            let Some(bounds) = around(&mark.outline) else { continue };
            let place = if mark.fills { [self.inside.left as f64, self.inside.bottom as f64] } else { self.above(self.at([bounds[0], bounds[1]])) };
            self.tag(&mark.number.to_string(), place, ink(mark.number));
        }
        for (number, spot) in &cell.spots {
            let [x, y] = self.at(*spot);
            for reach in [[-7.0, 0.0], [0.0, -7.0]] {
                self.canvas.line([[x + reach[0], y + reach[1]], [x - reach[0], y - reach[1]]], self.inside, (ink(*number), 2, None));
            }
            self.tag(&number.to_string(), [x + 6.0, y - 22.0], ink(*number));
        }
    }
}

pub fn draw(plan: &Plan, size: (u32, u32), images: &[Arc<Image>], cells: &[Cell]) -> Canvas {
    let (width, height) = plan.cell();
    let mut canvas = Canvas::new(plan.columns * (width + GAP) - GAP, plan.rows * (height + GAP) - GAP, PAPER);
    for (index, (image, cell)) in images.iter().zip(cells).enumerate() {
        let (left, top) = (index % plan.columns * (width + GAP) + MARGIN.0, index / plan.columns * (height + GAP) + MARGIN.1 + plan.head);
        let inside = Area { left: left as i64, top: top as i64, right: (left + plan.width) as i64, bottom: (top + plan.height) as i64 };
        let size = (f64::from(size.0), f64::from(size.1));
        let mut pen = Pen { canvas: &mut canvas, inside, size, scale: plan.width as f64 / size.0.max(1.0), tags: Vec::new() };
        pen.paint(image);
        pen.grid();
        pen.marks(cell);
        if let Some(time) = cell.time.filter(|_| plan.head > 0) {
            canvas.write(&format!("{} s", seconds(time)), (inside.left, inside.top - 2 * MARGIN.1 as i64 + 2), LETTER, BRIGHT);
        }
    }
    canvas
}

#[cfg(test)]
#[path = "picture_tests.rs"]
mod tests;
