use super::footage::fit;
use image::ExtendedColorType;
use image::codecs::jpeg::JpegEncoder;
use l8engine_engine::raster::{Image, resample};
use std::sync::Arc;

const GAP: usize = 6;
const GAP_COLOR: u8 = 128;
const JPEG_QUALITY: u8 = 82;
const SHEET_RATIO: f64 = 4.0 / 3.0;
const EMPTY_CELL_COST: f64 = 0.15;

pub struct Sheet {
    pub width: u32,
    pub height: u32,
    pub rgb: Vec<u8>,
}

impl Sheet {
    pub fn rgba(&self) -> Vec<u8> {
        self.rgb.as_chunks::<3>().0.iter().flat_map(|[red, green, blue]| [*red, *green, *blue, u8::MAX]).collect()
    }

    pub fn jpeg(&self) -> Result<Vec<u8>, String> {
        let mut bytes = Vec::new();
        JpegEncoder::new_with_quality(&mut bytes, JPEG_QUALITY)
            .encode(&self.rgb, self.width, self.height, ExtendedColorType::Rgb8)
            .map_err(|error| error.to_string())?;
        Ok(bytes)
    }
}

pub fn columns(count: usize, (width, height): (u32, u32)) -> usize {
    let cost = |columns: usize| {
        let rows = count.div_ceil(columns).max(1);
        let ratio = columns as f64 * f64::from(width.max(1)) / (rows as f64 * f64::from(height.max(1)));
        (ratio / SHEET_RATIO).ln().abs() + (rows * columns).saturating_sub(count) as f64 * EMPTY_CELL_COST
    };
    (1..=count.max(1)).min_by(|a, b| cost(*a).total_cmp(&cost(*b))).unwrap_or(1)
}

pub fn compose(images: &[Arc<Image>], cell_side: u32) -> Sheet {
    let size = images.first().map_or((1, 1), |image| (image.width, image.height));
    let (width, height) = fit(size, cell_side);
    let columns = columns(images.len(), size);
    let rows = images.len().div_ceil(columns).max(1);
    let (cell_width, cell_height) = (width as usize, height as usize);
    let sheet_width = columns * (cell_width + GAP) - GAP;
    let sheet_height = rows * (cell_height + GAP) - GAP;
    let mut rgb = vec![GAP_COLOR; sheet_width * sheet_height * 3];
    for (index, image) in images.iter().enumerate() {
        let cell = resample(image, width, height);
        let (left, top) = (index % columns * (cell_width + GAP), index / columns * (cell_height + GAP));
        for (y, row) in cell.data.chunks_exact(cell_width).enumerate() {
            let start = ((top + y) * sheet_width + left) * 3;
            for (target, pixel) in rgb[start..start + cell_width * 3].chunks_exact_mut(3).zip(row) {
                for (byte, value) in target.iter_mut().zip(super::palette::opaque(*pixel)) {
                    *byte = (value * 255.0).round() as u8;
                }
            }
        }
    }
    Sheet { width: sheet_width as u32, height: sheet_height as u32, rgb }
}

#[cfg(test)]
#[path = "sheet_tests.rs"]
mod tests;
