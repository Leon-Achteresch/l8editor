use crate::studio::space::camera::StageCameraTrack;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum JobKind {
    Preview,
    Render,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum MediaKind {
    Image,
    Svg,
    Video,
    Model,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct StageMedia {
    pub name: String,
    pub url: String,
    pub kind: MediaKind,
    pub width: u32,
    pub height: u32,
    pub duration: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct StageFont {
    pub family: String,
    pub weight: u16,
    pub url: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct StageObject {
    pub name: String,
    pub kind: String,
    #[serde(rename = "box")]
    pub area: [f64; 4],
    pub world: [f64; 3],
    pub size: [f64; 3],
    pub distance: f64,
    pub visible: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct StageJob {
    pub id: String,
    pub kind: JobKind,
    pub code: String,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub duration: f64,
    pub transparent: bool,
    pub samples: u32,
    pub indexes: Option<Vec<u32>>,
    pub media: Vec<StageMedia>,
    pub fonts: Vec<StageFont>,
    pub camera: Option<StageCameraTrack>,
}

impl StageJob {
    pub fn frames(&self) -> u32 {
        (self.duration * self.fps).round().max(1.0) as u32
    }

    pub fn expected(&self) -> usize {
        self.indexes.as_ref().map_or(self.frames() as usize, Vec::len)
    }

    pub fn index_at(&self, position: usize) -> Option<u32> {
        match &self.indexes {
            Some(indexes) => indexes.get(position).copied(),
            None => u32::try_from(position).ok().filter(|index| *index < self.frames()),
        }
    }
}
