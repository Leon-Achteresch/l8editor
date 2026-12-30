use super::job::Picture;
use super::judge::Judge;
use super::perform::Sink;
use super::store::Draft;
use l8engine_engine::time::FrameRate;
use l8engine_export::{ExportError, FrameWriter, Movie};
use std::path::Path;

const BITS_PER_PIXEL: f64 = 0.2;
const LEAST_KBPS: f64 = 1_000.0;
const FILM_SHARE: f64 = 1.5;
const TRANSPARENT_BITS: f64 = 8.0;
const RESERVE: u64 = 1_000_000_000;
const GIGABYTE: f64 = 1_000_000_000.0;
const LARGE_FOLDER: u64 = 5_000_000_000;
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

fn gigabytes(bytes: u64) -> String {
    format!("{:.1} GB", bytes as f64 / GIGABYTE).replace('.', ",")
}

fn expected(size: (u32, u32), frames: u32, transparent: bool) -> u64 {
    let bits = if transparent { TRANSPARENT_BITS } else { BITS_PER_PIXEL * FILM_SHARE };
    (f64::from(size.0) * f64::from(size.1) * f64::from(frames) * bits / 8.0) as u64
}

pub fn check_room(free: Option<u64>, size: (u32, u32), frames: u32, transparent: bool) -> Result<(), String> {
    let needed = expected(size, frames, transparent) + RESERVE;
    match free.filter(|free| *free < needed) {
        Some(free) => Err(format!("Auf dem Datenträger des Projekts ist zu wenig Platz: frei sind {}, die Szene braucht mit Reserve {}. Rechne nichts weiter und bitte den Nutzer, Platz zu schaffen.", gigabytes(free), gigabytes(needed))),
        None => Ok(()),
    }
}

pub fn folder_hint(bytes: u64) -> Option<String> {
    (bytes > LARGE_FOLDER).then(|| format!("Der Ordner Szenen im Projekt belegt {}, darin auch ältere Fassungen für Rückgängig und Versionen. Erwähne das dem Nutzer in einem halben Satz und lösche selbst nichts.", gigabytes(bytes)))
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_full_disk_is_noticed_before_rendering() {
        let full_hd = (1_920, 1_080);
        assert!(check_room(Some(1_000_000_000), full_hd, 300, false).unwrap_err().contains("frei sind 1,0 GB, die Szene braucht mit Reserve 1,0 GB"));
        assert!(check_room(Some(1_100_000_000), full_hd, 300, false).is_ok());
        assert!(check_room(Some(4_000_000_000), full_hd, 1_800, true).unwrap_err().contains("4,7 GB"));
        assert!(check_room(None, full_hd, 1_800, true).is_ok(), "an unknown disk does not stop the work");
    }

    #[test]
    fn a_large_folder_is_mentioned_and_a_small_one_is_not() {
        assert!(folder_hint(5_000_000_000).is_none());
        assert!(folder_hint(6_240_000_000).unwrap().contains("6,2 GB"));
    }
}
