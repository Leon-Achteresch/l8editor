const GLYPH_WIDTH: usize = 5;
const GLYPH_HEIGHT: usize = 7;
const ADVANCE: usize = GLYPH_WIDTH + 1;
const LETTERS: &str = "0123456789%.sF- ";
const GLYPHS: [[u8; GLYPH_HEIGHT]; 16] = [
    [0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E],
    [0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E],
    [0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F],
    [0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E],
    [0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02],
    [0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E],
    [0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E],
    [0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
    [0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E],
    [0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C],
    [0x18, 0x19, 0x02, 0x04, 0x08, 0x13, 0x03],
    [0x00, 0x00, 0x00, 0x00, 0x00, 0x0C, 0x0C],
    [0x00, 0x00, 0x0E, 0x10, 0x0E, 0x01, 0x1E],
    [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10],
    [0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00],
    [0x00; GLYPH_HEIGHT],
];

pub type Color = [u8; 3];

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Area {
    pub left: i64,
    pub top: i64,
    pub right: i64,
    pub bottom: i64,
}

pub struct Canvas {
    pub width: usize,
    pub height: usize,
    pub rgba: Vec<u8>,
}

impl Area {
    pub fn meets(&self, other: &Self) -> bool {
        self.left < other.right && other.left < self.right && self.top < other.bottom && other.top < self.bottom
    }

    pub fn holds(&self, x: i64, y: i64) -> bool {
        x >= self.left && x < self.right && y >= self.top && y < self.bottom
    }

    pub fn moved(&self, x: i64, y: i64) -> Self {
        Self { left: self.left + x, top: self.top + y, right: self.right + x, bottom: self.bottom + y }
    }
}

pub fn text_size(text: &str, scale: usize) -> (i64, i64) {
    ((text.chars().count() * ADVANCE * scale).saturating_sub(scale) as i64, (GLYPH_HEIGHT * scale) as i64)
}

impl Canvas {
    pub fn new(width: usize, height: usize, color: Color) -> Self {
        Self { width, height, rgba: [color[0], color[1], color[2], u8::MAX].repeat(width * height) }
    }

    pub fn whole(&self) -> Area {
        Area { left: 0, top: 0, right: self.width as i64, bottom: self.height as i64 }
    }

    pub fn mix(&mut self, x: i64, y: i64, color: Color, share: f32) {
        if !self.whole().holds(x, y) {
            return;
        }
        let at = (y as usize * self.width + x as usize) * 4;
        for (byte, value) in self.rgba[at..at + 3].iter_mut().zip(color) {
            *byte = (f32::from(*byte) + (f32::from(value) - f32::from(*byte)) * share).round() as u8;
        }
    }

    pub fn light(&self, x: i64, y: i64) -> u8 {
        if !self.whole().holds(x, y) {
            return 0;
        }
        let at = (y as usize * self.width + x as usize) * 4;
        self.rgba[at..at + 3].iter().zip([54_u32, 183, 19]).map(|(byte, weight)| u32::from(*byte) * weight / 256).sum::<u32>() as u8
    }

    pub fn fill(&mut self, area: Area, color: Color) {
        for y in area.top..area.bottom {
            for x in area.left..area.right {
                self.mix(x, y, color, 1.0);
            }
        }
    }

    pub fn write(&mut self, text: &str, (left, top): (i64, i64), scale: usize, color: Color) {
        for (index, letter) in text.chars().enumerate() {
            let Some(glyph) = LETTERS.chars().position(|known| known == letter).map(|place| GLYPHS[place]) else { continue };
            for (row, bits) in glyph.iter().enumerate() {
                for column in (0..GLYPH_WIDTH).filter(|column| bits >> (GLYPH_WIDTH - 1 - column) & 1 == 1) {
                    let (x, y) = (left + ((index * ADVANCE + column) * scale) as i64, top + (row * scale) as i64);
                    self.fill(Area { left: x, top: y, right: x + scale as i64, bottom: y + scale as i64 }, color);
                }
            }
        }
    }

    pub fn line(&mut self, [from, to]: [[f64; 2]; 2], within: Area, (color, thick, dash): (Color, i64, Option<f64>)) {
        let length = (to[0] - from[0]).abs().max((to[1] - from[1]).abs());
        if !length.is_finite() {
            return;
        }
        let steps = (length.ceil() as usize).clamp(1, 20_000);
        for step in 0..=steps {
            if dash.is_some_and(|dash| (step as f64 / dash) as usize % 2 == 1) {
                continue;
            }
            let share = step as f64 / steps as f64;
            let (x, y) = ((from[0] + (to[0] - from[0]) * share).round() as i64, (from[1] + (to[1] - from[1]) * share).round() as i64);
            for across in 0..thick {
                for down in 0..thick {
                    let (x, y) = (x + across - thick / 2, y + down - thick / 2);
                    if within.holds(x, y) {
                        self.mix(x, y, color, 1.0);
                    }
                }
            }
        }
    }
}
