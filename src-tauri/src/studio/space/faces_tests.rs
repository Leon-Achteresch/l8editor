use super::*;
use l8engine_engine::segment::face::{Face, Topology};
use l8engine_engine::segment::{FACE_LANDMARKER, ModelInfo};

struct Known(Vec<[f32; 2]>);

impl FaceModel for Known {
    fn info(&self) -> &'static ModelInfo {
        &FACE_LANDMARKER
    }

    fn topology(&self) -> &'static Topology {
        &Topology { outline: &[], landmarks: &[] }
    }

    fn find(&self, _: &[[f32; 3]], _: usize, _: usize, [left, _, right, _]: [f32; 4]) -> Result<Option<Face>, String> {
        let face = self.0.iter().find(|[x, _]| (left..right).contains(x));
        Ok(face.map(|[x, y]| Face { points: vec![[x - 20.0, y - 25.0], [x + 20.0, y + 25.0]], score: 0.9 }))
    }

    fn follow(&self, _: &[[f32; 3]], _: usize, _: usize, _: &Face) -> Result<Option<Face>, String> {
        Ok(None)
    }
}

#[test]
fn every_face_is_found_once() {
    let image = Image::filled(480, 270, [0.2, 0.2, 0.2, 1.0]);
    let mut found = find(&image, &Known(vec![[100.0, 90.0], [250.0, 120.0], [440.0, 80.0]]));
    found.sort_by(|a, b| a[0].total_cmp(&b[0]));
    assert_eq!(found, [[80.0, 65.0, 120.0, 115.0], [230.0, 95.0, 270.0, 145.0], [420.0, 55.0, 460.0, 105.0]]);
    assert!(find(&image, &Known(Vec::new())).is_empty());
}
