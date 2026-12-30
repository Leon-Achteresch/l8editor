use l8engine_engine::project::{Item, ItemKind};
use serde::Serialize;
use serde_json::{Value, json};

pub const MARK: &str = "Studio-Kontext:";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Medium {
    item: u64,
    name: String,
    kind: &'static str,
    seconds: Option<f64>,
    width: Option<u32>,
    height: Option<u32>,
    audio: bool,
}

pub fn medium(item: &Item) -> Medium {
    let kind = match item.type_name() {
        "Video" => "video",
        "Image" | "Image Sequence" => "image",
        "Audio" => "audio",
        _ => "other",
    };
    let sounds = matches!(&item.kind, ItemKind::Footage(footage) if footage.has_audio);
    let (width, height) = item.dimensions().unzip();
    Medium {
        item: item.id.0,
        name: item.name.clone(),
        kind,
        seconds: item.duration().filter(|_| kind != "image").map(|length| length.seconds()),
        width,
        height,
        audio: kind == "audio" || (kind == "video" && sounds),
    }
}

pub fn text(context: &Value) -> String {
    format!("{MARK}\n{context}")
}

pub fn of_media(media: &[Medium]) -> String {
    text(&json!({"media": media, "notes": [], "styles": [], "layers": []}))
}
