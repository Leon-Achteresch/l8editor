use super::job::Picture;
use super::judge::Judge;
use super::perform::Sink;
use super::store::Draft;
use l8engine_engine::time::FrameRate;
use l8engine_export::{ExportError, FrameWriter, Movie};
use std::path::Path;

const BITS_PER_PIXEL: f64 = 0.2;
const LEAST_KBPS: f64 = 1_000.0;
const DISK: &str = "Die Szene ließ sich nicht schreiben. Ist der Datenträger voll oder der Projektordner gesperrt?";

pub struct Film {
    writer: Option<FrameWriter>,
    judge: Judge,
    fps: f64,
    draft: Draft,
}

pub struct Filmed {
    pub draft: Draft,
    pub hints: Vec<String>,
}

fn told(error: &ExportError) -> String {
    match error {
        ExportError::Io(_) => DISK.into(),
        error => format!("Die Szene ließ sich nicht als Video schreiben: {error}"),
    }
}

impl Film {
    pub fn create(mut draft: Draft, path: Option<&Path>, transparent: bool, size: (u32, u32), rate: FrameRate, frames: u32) -> Result<Self, String> {
        let kbps = (f64::from(size.0) * f64::from(size.1) * rate.as_f64() * BITS_PER_PIXEL / 1_000.0).max(LEAST_KBPS) as u32;
        let movie = if transparent { Movie::ProRes4444 } else { Movie::H264 { kbps } };
        let writer = path.map(|path| FrameWriter::create(&draft.part(path), movie, size, rate, u64::from(frames)).map_err(|error| told(&error))).transpose()?;
        Ok(Self { writer, judge: Judge::default(), fps: rate.as_f64(), draft })
    }
}

impl Sink for Film {
    type Made = Filmed;

    fn picture(&mut self, picture: &Picture) -> Result<(), String> {
        self.judge.see(f64::from(picture.index) / self.fps, (picture.width, picture.height), &picture.pixels);
        match &mut self.writer {
            Some(writer) => writer.frame(&picture.pixels).map_err(|error| told(&error)),
            None => Ok(()),
        }
    }

    fn finish(self) -> Result<Filmed, String> {
        if let Some(writer) = self.writer {
            writer.finish().map_err(|error| told(&error))?;
        }
        Ok(Filmed { draft: self.draft, hints: self.judge.hints() })
    }
}
