mod check;
mod guided;
pub mod perform;

use super::provider::Tool;
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::sync::LazyLock;

pub use check::check;
pub use guided::Guided;
pub use perform::perform;

pub const SHOW_STEPS_TOOL: &str = "show_steps";
pub const MAX_STEPS: usize = 16;
pub const MAX_TEXT_CHARS: usize = 220;
const MAX_PROGRESS_CHARS: usize = 900;

pub const GUIDE_PROMPT: &str = "Zeigen statt machen:
- show_steps führt den Nutzer durch die App: Sie hebt je Schritt das Element hervor und geht weiter, sobald der Schritt im Projekt erledigt ist. Der Nutzer kannte bisher nur Canva.
- Fragt er, wie etwas geht („zeig mir“, „wie mache ich“), änderst du nichts, sondern liest den Stand und rufst show_steps auf. Verlangt er, dass du es machst, machst du es selbst.
- Ein Schritt ist eine Handlung. Text: ein Satz mit „du“, dem Namen des Bedienelements und der genauen Zahl; ein Fachwort erklärst du in wenigen Worten.
- Bewegung mit Keyframes: time auf den Anfang, value setzen, keyframe über die Raute, time weiter, keyframe mit dem Zielwert. Ab dem ersten Keyframe setzt jeder neue Wert von selbst einen weiteren.
- Ein- und Ausblenden, Hereingleiten und Aufploppen gehen am schnellsten mit preset. Dafür klickt der Nutzer links unter „Animationen“ nur auf eine Karte: fade „Sanft“ oder „Sanft weg“, rise „Aufsteigen“ oder „Absinken“, slide „Slide mit Schwung“ oder „Rausrutschen“, pop „Pop“ oder „Wegploppen“ (in oder out).
- Bei Position und Skalierung ist X das linke und Y das mittlere Feld; die Felder tragen keine Buchstaben.
- Reiter, Menüs und Scrollen brauchen keinen eigenen Schritt, den Weg dorthin zeigt die App. Am Ende steht play, davor time zurück an den Anfang der Bewegung.
- Kommt der Nutzer nicht weiter, lies den Stand und zeig nur noch, was ab hier fehlt.";

const SHOW_MODE: &str = "Der Nutzer hat „Zeig mir“ gewählt: Ändere das Projekt nicht selbst, außer er bittet ausdrücklich darum. Beantworte Wünsche mit show_steps.";

static ANCHORS: LazyLock<BTreeMap<String, Anchor>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../../src/features/guide/lib/guide-anchors.json")).unwrap_or_default()
});

#[derive(Debug, Deserialize)]
struct Anchor {
    label: String,
    #[serde(default)]
    property: Option<Property>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Guide {
    pub title: String,
    #[serde(default)]
    pub layer: Option<Value>,
    pub steps: Vec<Step>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Step {
    pub text: String,
    pub anchor: String,
    pub done: Goal,
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Goal {
    Comp { width: Option<f64>, height: Option<f64>, duration: Option<f64> },
    AddLayer { layer: LayerKind },
    Select,
    Time { at: f64 },
    Value { property: Property, value: Amount },
    Keyframe { property: Property, at: f64, value: Amount },
    Preset { preset: Preset, direction: Direction },
    Text { text: Option<String> },
    Effect { effect: String },
    Timing { start: Option<f64>, end: Option<f64> },
    Play,
    Open { anchor: String },
    Export,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LayerKind {
    Text,
    Solid,
    Shape,
    Media,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Property {
    Text,
    Position,
    Scale,
    Rotation,
    Opacity,
}

impl Property {
    pub fn path(self) -> &'static str {
        match self {
            Self::Text => "text/sourceText",
            Self::Position => "transform/position",
            Self::Scale => "transform/scale",
            Self::Rotation => "transform/rotation",
            Self::Opacity => "transform/opacity",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Preset {
    Fade,
    Rise,
    Slide,
    Pop,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Direction {
    In,
    Out,
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(untagged)]
pub enum Amount {
    Number(f64),
    Vector(Vec<f64>),
}

impl Amount {
    pub fn parts(&self) -> &[f64] {
        match self {
            Self::Number(value) => std::slice::from_ref(value),
            Self::Vector(values) => values,
        }
    }
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Guidance {
    pub show: bool,
    pub progress: Option<String>,
}

impl Guidance {
    pub fn section(&self) -> String {
        let progress = self.progress.as_ref().map(|text| text.chars().take(MAX_PROGRESS_CHARS).collect::<String>());
        self.show.then(|| SHOW_MODE.to_string()).into_iter().chain(progress).map(|line| format!("\n- {line}")).collect()
    }
}

pub fn show_steps() -> Tool {
    let anchors: Vec<&String> = ANCHORS.keys().collect();
    let labels: Vec<String> = ANCHORS.iter().map(|(id, anchor)| format!("{id} = {}", anchor.label)).collect();
    Tool {
        name: SHOW_STEPS_TOOL.to_string(),
        description: "Führt den Nutzer Schritt für Schritt durch die App, statt etwas selbst zu ändern. Jeder Schritt hebt ein Bedienelement hervor und gilt als erledigt, sobald `done` im Projekt zutrifft. Beendet deine Antwort; schreib davor höchstens einen Satz.".to_string(),
        input_schema: json!({
            "type": "object",
            "properties": {
                "title": {"type": "string", "maxLength": 60},
                "layer": {"type": "string", "description": "Id oder Name der Ebene, um die es geht. Entfällt, wenn ein Schritt sie erst anlegt."},
                "steps": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": MAX_STEPS,
                    "items": {
                        "type": "object",
                        "properties": {
                            "text": {"type": "string", "maxLength": MAX_TEXT_CHARS},
                            "anchor": {"type": "string", "enum": anchors, "description": labels.join(", ")},
                            "done": goal_schema(&anchors)
                        },
                        "required": ["text", "anchor", "done"]
                    }
                }
            },
            "required": ["title", "steps"]
        }),
    }
}

fn goal_schema(anchors: &[&String]) -> Value {
    json!({
        "type": "object",
        "description": "Woran die App erkennt, dass der Schritt erledigt ist. comp (width, height, duration): Komposition offen und passend. addLayer (layer). select: Ebene ausgewählt. time (at): Abspielkopf steht dort. value (property, value). keyframe (property, at, value). preset (preset, direction): Schnellanimation. text (text). effect (effect: Name aus list_effects). timing (start, end): Ebene von bis. play. open (anchor): Element sichtbar. export. Zeiten in Sekunden der Komposition.",
        "properties": {
            "kind": {"type": "string", "enum": ["comp", "addLayer", "select", "time", "value", "keyframe", "preset", "text", "effect", "timing", "play", "open", "export"]},
            "layer": {"type": "string", "enum": ["text", "solid", "shape", "media"]},
            "property": {"type": "string", "enum": ["position", "scale", "rotation", "opacity"]},
            "at": {"type": "number"},
            "value": {"type": "array", "items": {"type": "number"}, "description": "Position [x, y] in px, Skalierung [x, y] in %, Drehung [Grad], Deckkraft [%]"},
            "preset": {"type": "string", "enum": ["fade", "rise", "slide", "pop"]},
            "direction": {"type": "string", "enum": ["in", "out"]},
            "text": {"type": "string"},
            "effect": {"type": "string"},
            "start": {"type": "number"},
            "end": {"type": "number"},
            "width": {"type": "number"},
            "height": {"type": "number"},
            "duration": {"type": "number"},
            "anchor": {"type": "string", "enum": anchors}
        },
        "required": ["kind"]
    })
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;
