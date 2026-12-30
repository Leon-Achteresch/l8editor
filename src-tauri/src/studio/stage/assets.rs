use super::protocol::address;
use super::types::{MediaKind, StageFont, StageMedia};
use crate::reference::film::Film;
use crate::reference::footage::Clip;
use crate::studio::files::new_id;
use crate::studio::tools::input::{footage, item};
use crate::studio::tools::look::MISSING;
use l8engine_automation::encode_png;
use l8engine_engine::Session;
use l8engine_engine::project::FootageKind;
use serde_json::Value;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::SystemTime;

const MOST_MEDIA: usize = 24;
const MOST_BYTES: u64 = 200 * 1024 * 1024;
const MOST_SIDE: u32 = 4_096;
const PNG: &str = "image/png";
const FONT: &str = "font/sfnt";
const SHOWN_AS_THEY_ARE: [(&str, &str); 7] = [("png", PNG), ("jpg", "image/jpeg"), ("jpeg", "image/jpeg"), ("gif", "image/gif"), ("webp", "image/webp"), ("bmp", "image/bmp"), ("svg", "image/svg+xml")];
const MODEL: (&str, &str) = ("glb", "model/gltf-binary");

enum Asset {
    File(PathBuf, &'static str),
    Decoded(PathBuf),
    Video { path: PathBuf, size: (u32, u32), clip: Mutex<Option<Clip>> },
    Font(Vec<u8>),
}

#[derive(Default)]
pub struct Assets {
    pub token: String,
    one_file: Mutex<()>,
    media: Vec<Asset>,
    fonts: Vec<Asset>,
}

pub struct Served {
    pub mime: &'static str,
    pub bytes: Vec<u8>,
}

#[derive(Clone, Debug)]
pub struct Medium {
    pub name: String,
    pub path: PathBuf,
    pub kind: MediaKind,
    pub size: (u32, u32),
    pub duration: f64,
}

fn ending(path: &Path) -> String {
    path.extension().map(|end| end.to_string_lossy().to_lowercase()).unwrap_or_default()
}

fn medium(session: &Session, name: &str, wanted: &Value) -> Result<Medium, String> {
    let found = item(session, wanted)?;
    let wrong = |why: &str| format!("media „{name}“: {why}");
    let footage = footage(found).ok_or_else(|| wrong("Das ist keine Datei. Es gehen Bilder, SVG, Videos und 3D-Modelle (glb)."))?;
    let path = session.stored_path(&footage.path).map_err(|_| wrong(MISSING))?;
    let length = std::fs::metadata(&path).map_err(|_| wrong(MISSING))?.len();
    let end = ending(&path);
    let kind = match footage.kind {
        FootageKind::Still if end == "svg" => MediaKind::Svg,
        FootageKind::Still => MediaKind::Image,
        FootageKind::Video => MediaKind::Video,
        FootageKind::Model if end == MODEL.0 => MediaKind::Model,
        FootageKind::Model => return Err(wrong("Von 3D-Modellen geht nur glb, weil dort alles in einer Datei steckt.")),
        _ => return Err(wrong("Es gehen nur Bilder, SVG, Videos und 3D-Modelle (glb).")),
    };
    if kind != MediaKind::Video && length > MOST_BYTES {
        return Err(wrong("Die Datei ist größer als 200 MB."));
    }
    Ok(Medium { name: name.to_string(), path, kind, size: (footage.width, footage.height), duration: if kind == MediaKind::Video { footage.duration.seconds() } else { 0.0 } })
}

pub fn media(session: &Session, wanted: &BTreeMap<String, Value>) -> Result<Vec<Medium>, String> {
    if wanted.len() > MOST_MEDIA {
        return Err(format!("Höchstens {MOST_MEDIA} Medien je Szene."));
    }
    wanted.iter().map(|(name, item)| medium(session, name, item)).collect()
}

impl Medium {
    pub fn identity(&self) -> (String, String, u64, u64) {
        let facts = std::fs::metadata(&self.path).ok();
        let changed = facts.as_ref().and_then(|facts| facts.modified().ok()?.duration_since(SystemTime::UNIX_EPOCH).ok()).map_or(0, |time| time.as_millis() as u64);
        (self.name.clone(), self.path.to_string_lossy().into_owned(), facts.map_or(0, |facts| facts.len()), changed)
    }

    fn asset(&self) -> Asset {
        let path = self.path.clone();
        let end = ending(&path);
        match self.kind {
            MediaKind::Video => Asset::Video { path, size: self.size, clip: Mutex::default() },
            MediaKind::Model => Asset::File(path, MODEL.1),
            MediaKind::Image | MediaKind::Svg => match SHOWN_AS_THEY_ARE.iter().find(|(known, _)| *known == end) {
                Some((_, mime)) => Asset::File(path, mime),
                None => Asset::Decoded(path),
            },
        }
    }
}

fn picture(clip: &Clip, time: f64, side: u32, cancel: &Arc<AtomicBool>) -> Option<Served> {
    let image = clip.frame(time, side.clamp(1, MOST_SIDE), cancel).ok()?;
    Some(Served { mime: PNG, bytes: encode_png(image.width, image.height, image.to_rgba8(), 0).ok()? })
}

impl Asset {
    fn serve(&self, time: f64, width: Option<u32>, cancel: &Arc<AtomicBool>) -> Option<Served> {
        match self {
            Self::Font(bytes) => Some(Served { mime: FONT, bytes: bytes.clone() }),
            Self::File(path, mime) => Some(Served { mime, bytes: std::fs::read(path).ok()? }),
            Self::Decoded(path) => picture(&Clip::open(path).ok()?, 0.0, MOST_SIDE, cancel),
            Self::Video { path, size, clip } => {
                let mut open = clip.lock().unwrap_or_else(PoisonError::into_inner);
                if open.is_none() {
                    *open = Some(Clip::open(path).ok()?);
                }
                let (across, down) = (f64::from(size.0.max(1)), f64::from(size.1.max(1)));
                let side = width.map_or(MOST_SIDE, |width| (f64::from(width.min(MOST_SIDE)) * across.max(down) / across).round() as u32);
                picture(open.as_ref()?, time, side, cancel)
            }
        }
    }
}

impl Assets {
    pub fn new(media: &[Medium], fonts: Vec<(String, u16, Vec<u8>)>) -> Result<(Self, Vec<StageMedia>, Vec<StageFont>), String> {
        let token = new_id()?;
        let told_media = media.iter().enumerate().map(|(index, medium)| StageMedia {
            name: medium.name.clone(),
            url: address(&token, "media", index),
            kind: medium.kind,
            width: medium.size.0,
            height: medium.size.1,
            duration: medium.duration,
        });
        let told_fonts = fonts.iter().enumerate().map(|(index, (family, weight, _))| StageFont { family: family.clone(), weight: *weight, url: address(&token, "font", index) });
        let told = (told_media.collect(), told_fonts.collect());
        let assets = Self { token, one_file: Mutex::default(), media: media.iter().map(Medium::asset).collect(), fonts: fonts.into_iter().map(|(_, _, bytes)| Asset::Font(bytes)).collect() };
        Ok((assets, told.0, told.1))
    }

    pub fn serve(&self, group: &str, index: &str, (time, width): (f64, Option<u32>), cancel: &Arc<AtomicBool>) -> Option<Served> {
        let list = match group {
            "media" => &self.media,
            "font" => &self.fonts,
            _ => return None,
        };
        let place: usize = index.parse().ok().filter(|place: &usize| place.to_string() == index)?;
        let asset = list.get(place)?;
        let _turn = (!matches!(asset, Asset::Video { .. })).then(|| self.one_file.lock().unwrap_or_else(PoisonError::into_inner));
        asset.serve(time, width, cancel)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::channel;
    use std::time::Duration;

    #[test]
    fn whole_files_are_answered_one_after_the_other() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("a.png");
        std::fs::write(&path, [1, 2, 3]).unwrap();
        let medium = Medium { name: "a".into(), path, kind: MediaKind::Image, size: (1, 1), duration: 0.0 };
        let assets = Arc::new(Assets::new(&[medium], Vec::new()).unwrap().0);
        let (sender, answers) = channel();
        let busy = assets.one_file.lock().unwrap();
        for _ in 0..3 {
            let (assets, sender) = (assets.clone(), sender.clone());
            std::thread::spawn(move || sender.send(assets.serve("media", "0", (0.0, None), &Arc::default()).unwrap().bytes));
        }
        assert!(answers.recv_timeout(Duration::from_millis(150)).is_err());
        drop(busy);
        assert!((0..3).all(|_| answers.recv_timeout(Duration::from_secs(5)).unwrap() == [1, 2, 3]));
    }
}
