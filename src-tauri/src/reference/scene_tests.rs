use super::sample::{Look, Sample};
use l8engine_engine::raster::Image;

pub const RATE: f64 = 30.0;
pub const WHITE: [f32; 4] = [1.0, 1.0, 1.0, 1.0];
pub const RED: [f32; 4] = [0.9, 0.1, 0.1, 1.0];

pub fn canvas(color: [f32; 4]) -> Image {
    Image::filled(320, 180, color)
}

pub fn rect(image: &mut Image, left: f32, top: f32, width: f32, height: f32, color: [f32; 4]) {
    for y in 0..image.height {
        for x in 0..image.width {
            let cover = |at: u32, from: f32, size: f32| ((from + size).min(at as f32 + 1.0) - from.max(at as f32)).clamp(0.0, 1.0);
            let share = cover(x, left, width) * cover(y, top, height);
            let index = image.idx(x, y);
            let under = image.data[index];
            image.data[index] = std::array::from_fn(|channel| under[channel] + (color[channel] - under[channel]) * share);
        }
    }
}

pub fn samples(count: usize, draw: impl Fn(f32) -> Image) -> Vec<Sample> {
    let looks: Vec<Look> = (0..count).map(|index| Look::of(index as f64 / RATE, &draw(index as f32 / RATE as f32))).collect();
    (0..count)
        .map(|index| match index.checked_sub(1) {
            Some(before) => looks[index].after(&looks[before]),
            None => looks[index].sample.clone(),
        })
        .collect()
}

pub fn progress(time: f32, start: f32, seconds: f32) -> f32 {
    ((time - start) / seconds).clamp(0.0, 1.0)
}
