use crate::studio::names::file_name;
use crate::studio::tools::input::{flag, list, number, seconds, text};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

pub const MOST_CODE_BYTES: usize = 200_000;
const SHORTEST: f64 = 0.2;
const LONGEST: f64 = 60.0;
const SMALLEST_SIDE: f64 = 16.0;
const MOST_SIDE: f64 = 4_096.0;
const MOST_NAME_CHARS: usize = 60;
const SHOWN_CHARS: usize = 60;
const NO_NAME: &str = "scene fehlt: ein kurzer Name für die Szene, zum Beispiel \"titel\".";
const NO_CODE: &str = "code fehlt. Schick beim ersten Mal den vollständigen Code: export default async function scene({ stage, kit, motion }) { … return (t) => { … }; }. guide zeigt den Baukasten.";
const NO_DURATION: &str = "duration fehlt. Gib beim ersten Mal die Länge in Sekunden an, 0.2 bis 60.";
const BOTH: &str = "code und edits zusammen geht nicht. Schick entweder den ganzen Code oder nur Änderungen.";
const NO_BASE: &str = "edits braucht einen früheren Stand, und diese Szene gibt es noch nicht. Schick beim ersten Mal code.";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct CameraWish {
    pub item: Value,
    #[serde(default)]
    pub from: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Scene {
    pub name: String,
    pub code: String,
    pub duration: f64,
    pub comp: Option<u64>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub transparent: bool,
    pub media: BTreeMap<String, Value>,
    pub fonts: Vec<String>,
    pub camera: Option<CameraWish>,
}

pub fn name_of(input: &Value) -> Result<String, String> {
    let name = text(input, "scene").ok_or(NO_NAME)?;
    if name.chars().count() > MOST_NAME_CHARS { Err(format!("scene ist zu lang, höchstens {MOST_NAME_CHARS} Zeichen.")) } else { Ok(name.to_string()) }
}

pub fn same_scene(a: &str, b: &str) -> bool {
    file_name(a).to_lowercase() == file_name(b).to_lowercase()
}

fn plain(text: &str) -> String {
    text.replace("\r\n", "\n")
}

fn shown(find: &str) -> String {
    let line = find.trim().lines().next().unwrap_or_default();
    let short: String = line.chars().take(SHOWN_CHARS).collect();
    if short.len() < find.trim().len() { format!("{short} …") } else { short }
}

fn edited(mut code: String, edits: &[Value]) -> Result<String, String> {
    for (position, edit) in edits.iter().enumerate() {
        let part = |key: &str| edit.get(key).and_then(Value::as_str).map(plain);
        let (Some(find), Some(replace)) = (part("find").filter(|find| !find.is_empty()), part("replace")) else {
            return Err(format!("edits[{position}] braucht find und replace als Text."));
        };
        match code.matches(find.as_str()).count() {
            1 => code = code.replacen(find.as_str(), &replace, 1),
            0 => return Err(format!("edits[{position}]: „{}“ kommt im Code nicht vor. Nichts wurde geändert. read zeigt den jetzigen Stand, auch Leerzeichen und Umbrüche müssen stimmen.", shown(&find))),
            count => return Err(format!("edits[{position}]: „{}“ kommt {count}-mal vor. Nichts wurde geändert. Nimm mehr Umgebung in find auf, damit die Stelle eindeutig ist.", shown(&find))),
        }
    }
    Ok(code)
}

fn is_removed(input: &Value, key: &str) -> bool {
    list(input, "clear").iter().any(|name| name == key)
}

fn side(input: &Value, key: &str, before: Option<u32>) -> Result<Option<u32>, String> {
    match number(input, key) {
        None if is_removed(input, key) => Ok(None),
        None => Ok(before),
        Some(side) if (SMALLEST_SIDE..=MOST_SIDE).contains(&side) => Ok(Some(side.round() as u32)),
        Some(side) => Err(format!("{key}: {} geht nicht. Möglich sind {SMALLEST_SIDE} bis {MOST_SIDE} Pixel.", seconds(side))),
    }
}

fn camera(input: &Value) -> Result<CameraWish, String> {
    let from = number(input, "from").unwrap_or(0.0);
    match input.get("item").filter(|item| item.is_number() || item.is_string()) {
        Some(item) if from >= 0.0 => Ok(CameraWish { item: item.clone(), from }),
        _ => Err("camera braucht item (Nummer eines Videos) und from (Sekunde im Video, ab 0).".into()),
    }
}

impl Scene {
    pub fn merged(before: Option<Self>, input: &Value) -> Result<Self, String> {
        let name = name_of(input)?;
        let is_new = before.is_none();
        let mut scene = Self { name: name.clone(), ..before.unwrap_or_default() };
        let (code, edits) = (input.get("code").and_then(Value::as_str).filter(|code| !code.trim().is_empty()), list(input, "edits"));
        scene.code = match (code, edits) {
            (Some(_), [_, ..]) => return Err(BOTH.into()),
            (Some(code), []) => plain(code),
            (None, [_, ..]) if is_new => return Err(NO_BASE.into()),
            (None, edits) => edited(scene.code, edits)?,
        };
        if scene.code.is_empty() {
            return Err(NO_CODE.into());
        }
        if scene.code.len() > MOST_CODE_BYTES {
            return Err(format!("Der Code hat {} KB, erlaubt sind {} KB. Kürze ihn, erzeuge Wiederholungen mit Schleifen und lege große Daten als Medium ab.", scene.code.len() / 1_000, MOST_CODE_BYTES / 1_000));
        }
        scene.duration = number(input, "duration").unwrap_or(scene.duration);
        if scene.duration == 0.0 {
            return Err(NO_DURATION.into());
        }
        if !(SHORTEST..=LONGEST).contains(&scene.duration) {
            return Err(format!("duration: {} s geht nicht. Möglich sind {SHORTEST} bis {LONGEST} s. Längere Videos aus mehreren Szenen bauen.", seconds(scene.duration)));
        }
        (scene.width, scene.height) = (side(input, "width", scene.width)?, side(input, "height", scene.height)?);
        scene.transparent = flag(input, "transparent").unwrap_or(scene.transparent);
        if let Some(media) = input.get("media").and_then(Value::as_object) {
            scene.media = media.iter().map(|(name, item)| (name.clone(), item.clone())).collect();
        }
        if input.get("fonts").is_some_and(Value::is_array) {
            scene.fonts = list(input, "fonts").iter().filter_map(Value::as_str).map(str::to_string).collect();
        }
        if is_removed(input, "camera") {
            scene.camera = None;
        } else if let Some(wish) = input.get("camera").filter(|wish| !wish.is_null()) {
            scene.camera = Some(camera(wish)?);
        }
        Ok(scene)
    }
}

#[cfg(test)]
#[path = "scene_tests.rs"]
mod tests;
