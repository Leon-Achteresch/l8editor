use super::level::{Bounds, around};
use super::things::{area, shared};
use l8engine_engine::raster::Image;
use l8engine_engine::segment::face::FaceModel;

pub const SIDE: u32 = 960;
const MOST_FACES: usize = 6;
const SAME: f64 = 0.3;
const COLUMNS: [[f32; 2]; 9] = [[0.0, 1.0], [0.0, 0.34], [0.33, 0.67], [0.66, 1.0], [0.0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.0]];

fn same(a: Bounds, b: Bounds) -> bool {
    shared(a, b) > SAME * area(a).min(area(b))
}

pub fn find(image: &Image, model: &dyn FaceModel) -> Vec<Bounds> {
    let rgb: Vec<[f32; 3]> = image.data.iter().map(|pixel| [pixel[0], pixel[1], pixel[2]]).collect();
    let (width, height) = (image.width as f32, image.height as f32);
    let mut found: Vec<Bounds> = Vec::new();
    for [from, to] in COLUMNS {
        let Ok(Some(face)) = model.find(&rgb, image.width as usize, image.height as usize, [from * width, 0.0, to * width, height]) else { continue };
        let points: Vec<[f64; 2]> = face.points.iter().map(|point| point.map(f64::from)).collect();
        if let Some(bounds) = around(&points).filter(|bounds| found.iter().all(|known| !same(*known, *bounds))) {
            found.push(bounds);
        }
    }
    found.truncate(MOST_FACES);
    found
}

#[cfg(test)]
#[path = "faces_tests.rs"]
mod tests;
