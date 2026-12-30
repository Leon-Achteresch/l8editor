use super::job::Picture;
use super::judge::Judge;
use super::perform::Sink;
use crate::reference::footage::fit;
use crate::reference::sheet::compose;
use crate::studio::tools::input::{list, number, seconds};
use crate::studio::tools::look::cell_side;
use l8engine_automation::{base64, encode_png};
use l8engine_engine::raster::{Image, resample};
use serde_json::Value;
use std::sync::Arc;

const DEFAULT_COUNT: usize = 6;
const MOST_COUNT: usize = 12;
const CHECKER: usize = 12;
const CHECKER_TONES: [f32; 2] = [0.42, 0.56];

pub fn indexes(input: &Value, frames: u32, fps: f64) -> Result<Vec<u32>, String> {
    let last = frames.saturating_sub(1);
    let length = f64::from(frames) / fps;
    let exact: Vec<f64> = list(input, "times").iter().filter_map(Value::as_f64).collect();
    let mut chosen: Vec<u32> = if exact.is_empty() {
        let count = number(input, "count").map_or(DEFAULT_COUNT, |count| count.round().clamp(1.0, MOST_COUNT as f64) as usize);
        match count {
            1 => vec![last / 2],
            _ => (0..count).map(|place| (f64::from(last) * place as f64 / (count - 1) as f64).round() as u32).collect(),
        }
    } else if exact.len() > MOST_COUNT {
        return Err(format!("times: höchstens {MOST_COUNT} Zeitpunkte."));
    } else if let Some(time) = exact.iter().find(|time| !(0.0..=length).contains(*time)) {
        return Err(format!("{} s liegt außerhalb. Die Szene ist {} s lang.", seconds(*time), seconds(length)));
    } else {
        exact.iter().map(|time| ((time * fps).round() as u32).min(last)).collect()
    };
    chosen.sort_unstable();
    chosen.dedup();
    Ok(chosen)
}

pub struct Sheet {
    side: u32,
    fps: f64,
    transparent: bool,
    pictures: Vec<Arc<Image>>,
    judge: Judge,
}

pub struct Shown {
    pub png: String,
    pub hints: Vec<String>,
}

fn on_checker(mut image: Image) -> Image {
    let width = image.width.max(1) as usize;
    for (at, pixel) in image.data.iter_mut().enumerate() {
        let tone = CHECKER_TONES[(at % width / CHECKER + at / width / CHECKER) % 2];
        let behind = 1.0 - pixel[3];
        *pixel = [pixel[0] + tone * behind, pixel[1] + tone * behind, pixel[2] + tone * behind, 1.0];
    }
    image
}

impl Sheet {
    pub fn new(count: usize, size: (u32, u32), fps: f64, transparent: bool) -> Self {
        Self { side: cell_side(count, size), fps, transparent, pictures: Vec::with_capacity(count), judge: Judge::default() }
    }
}

impl Sink for Sheet {
    type Made = Shown;

    fn picture(&mut self, picture: &Picture) -> Result<(), String> {
        let size = (picture.width, picture.height);
        self.judge.see(f64::from(picture.index) / self.fps, size, &picture.pixels);
        let (width, height) = fit(size, self.side);
        let small = resample(&Image::from_rgba8(size.0, size.1, &picture.pixels), width, height);
        self.pictures.push(Arc::new(if self.transparent { on_checker(small) } else { small }));
        Ok(())
    }

    fn finish(self) -> Result<Shown, String> {
        let sheet = compose(&self.pictures, self.side);
        let png = encode_png(sheet.width, sheet.height, sheet.rgba(), 0).map_err(|error| error.to_string())?;
        Ok(Shown { png: base64::encode(&png), hints: self.judge.hints() })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn pictures_cover_the_scene_from_first_to_last() {
        let at = |input: Value| indexes(&input, 90, 30.0);
        assert_eq!(at(json!({})).unwrap(), [0, 18, 36, 53, 71, 89]);
        assert_eq!(at(json!({"count": 1})).unwrap(), [44]);
        assert_eq!(at(json!({"count": 99})).unwrap().len(), MOST_COUNT);
        assert_eq!(at(json!({"times": [2, 0.5, 0.5, 3]})).unwrap(), [15, 60, 89]);
        assert!(at(json!({"times": [3.5]})).unwrap_err().contains("3 s lang"));
        assert!(at(json!({"times": vec![1; 13]})).is_err());
        assert_eq!(indexes(&json!({}), 2, 30.0).unwrap(), [0, 1]);
    }
}
