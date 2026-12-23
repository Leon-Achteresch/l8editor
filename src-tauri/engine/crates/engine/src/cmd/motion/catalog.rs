use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

pub const MOTION_JSON: &str = include_str!("../../../presets/motion.json");
pub const LOOKS_JSON: &str = include_str!("../../../presets/looks.json");

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    In,
    Out,
    Accent,
    Loop,
    Span,
    Look,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Applies {
    #[default]
    Any,
    Text,
    Shape,
    Picture,
    Graphic,
    Comp,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum EaseKind {
    Linear,
    Soft,
    Snappy,
    Overshoot,
    Bounce,
    Elastic,
}

impl EaseKind {
    pub const ALL: [EaseKind; 6] = [EaseKind::Soft, EaseKind::Snappy, EaseKind::Overshoot, EaseKind::Bounce, EaseKind::Elastic, EaseKind::Linear];
    pub const MONOTONE: [EaseKind; 3] = [EaseKind::Soft, EaseKind::Snappy, EaseKind::Linear];

    pub fn monotone(self) -> EaseKind {
        if Self::MONOTONE.contains(&self) { self } else { EaseKind::Soft }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum KeyEase {
    Linear,
    Soft,
    In,
    Out,
    Hold,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Direction {
    Left,
    Right,
    Up,
    Down,
}

impl Direction {
    pub fn vector(self) -> [f64; 2] {
        match self {
            Direction::Left => [-1.0, 0.0],
            Direction::Right => [1.0, 0.0],
            Direction::Up => [0.0, -1.0],
            Direction::Down => [0.0, 1.0],
        }
    }
    pub fn turn(self) -> f64 {
        match self {
            Direction::Left | Direction::Up => 1.0,
            Direction::Right | Direction::Down => -1.0,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Unit {
    #[default]
    Character,
    Word,
    Line,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Order {
    #[default]
    Forward,
    Backward,
    Random,
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(untagged)]
pub enum Amount {
    One(f64),
    Many(Vec<f64>),
}

impl Amount {
    pub fn components(&self) -> Vec<f64> {
        match self {
            Amount::One(v) => vec![*v],
            Amount::Many(v) => v.clone(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(untagged)]
pub enum TrackKey {
    Plain(f64, Amount),
    Eased(f64, Amount, KeyEase),
}

impl TrackKey {
    pub fn at(&self) -> f64 {
        match self {
            TrackKey::Plain(at, _) | TrackKey::Eased(at, ..) => *at,
        }
    }
    pub fn amount(&self) -> &Amount {
        match self {
            TrackKey::Plain(_, amount) | TrackKey::Eased(_, amount, _) => amount,
        }
    }
    pub fn ease(&self) -> Option<KeyEase> {
        match self {
            TrackKey::Plain(..) => None,
            TrackKey::Eased(_, _, ease) => Some(*ease),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TrackProp {
    Move,
    Fly,
    Position,
    Scale,
    Rotation,
    Opacity,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Track {
    pub prop: TrackProp,
    pub keys: Vec<TrackKey>,
    #[serde(default)]
    pub ease: Option<EaseKind>,
    #[serde(default)]
    pub curved: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Pivot {
    #[default]
    Center,
    Top,
    Bottom,
    Left,
    Right,
    Keep,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EffectBlock {
    pub effect: String,
    #[serde(default)]
    pub set: Map<String, Value>,
    #[serde(default)]
    pub keys: HashMap<String, Vec<TrackKey>>,
    #[serde(default)]
    pub expr: HashMap<String, String>,
    #[serde(default)]
    pub px: Vec<String>,
    #[serde(default)]
    pub reach: Vec<String>,
    #[serde(default)]
    pub strength: Vec<String>,
    #[serde(default)]
    pub neutral: Map<String, Value>,
    #[serde(default)]
    pub directional: HashMap<String, HashMap<Direction, f64>>,
    #[serde(default)]
    pub contrast: Vec<String>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Selector {
    #[default]
    Sweep,
    Bump,
    Type,
    Center,
    All,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TextBlock {
    pub name: String,
    #[serde(default)]
    pub set: Map<String, Value>,
    #[serde(default)]
    pub keys: HashMap<String, Vec<TrackKey>>,
    #[serde(default, rename = "move")]
    pub travel: Option<f64>,
    #[serde(default)]
    pub selector: Selector,
    #[serde(default)]
    pub lag: f64,
    #[serde(default)]
    pub order: Option<Order>,
    #[serde(default)]
    pub window: Option<f64>,
    #[serde(default)]
    pub advanced: Map<String, Value>,
    #[serde(default)]
    pub wiggle: Option<Map<String, Value>>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Special {
    Counter,
    Draw,
    Morph,
    Reveal,
    Wipe,
    Window,
    Backdrop,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Preset {
    pub id: String,
    pub name: String,
    pub category: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub keywords: Vec<String>,
    pub mode: Mode,
    #[serde(default)]
    pub applies: Applies,
    #[serde(default)]
    pub duration: Option<f64>,
    #[serde(default)]
    pub ease: Option<EaseKind>,
    #[serde(default)]
    pub directions: Vec<Direction>,
    #[serde(default)]
    pub stagger: Option<f64>,
    #[serde(default)]
    pub unit: Option<Unit>,
    #[serde(default)]
    pub order: Option<Order>,
    #[serde(default)]
    pub pivot: Pivot,
    #[serde(default)]
    pub reverse_of: Option<String>,
    #[serde(default)]
    pub tracks: Vec<Track>,
    #[serde(default)]
    pub effects: Vec<EffectBlock>,
    #[serde(default)]
    pub styles: Vec<EffectBlock>,
    #[serde(default)]
    pub text: Vec<TextBlock>,
    #[serde(default)]
    pub special: Option<Special>,
    #[serde(default)]
    pub parallax: bool,
    #[serde(default)]
    pub builtin: Option<String>,
}

impl Preset {
    pub fn eases(&self) -> &'static [EaseKind] {
        let free = self.tracks.iter().any(|t| t.keys.len() == 2 && t.ease.is_none() && t.prop != TrackProp::Opacity);
        if self.ease.is_none() {
            &[]
        } else if free || self.special == Some(Special::Reveal) {
            &EaseKind::ALL
        } else {
            &EaseKind::MONOTONE
        }
    }
    pub fn seconds(&self) -> f64 {
        self.duration.unwrap_or(match self.mode {
            Mode::In | Mode::Out => 0.7,
            Mode::Accent => 0.8,
            _ => 2.0,
        })
    }
    pub fn describe(&self) -> Value {
        json!({
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "description": self.description,
            "keywords": self.keywords,
            "mode": self.mode,
            "applies": self.applies,
            "duration": (!matches!(self.mode, Mode::Span | Mode::Look)).then(|| self.seconds()),
            "ease": self.ease,
            "eases": self.eases(),
            "directions": self.directions,
            "stagger": self.stagger,
            "unit": self.unit,
            "order": self.order,
            "strength": self.builtin.is_none() && self.special != Some(Special::Counter),
            "parallax": self.parallax,
        })
    }
}

#[derive(Deserialize)]
struct File {
    presets: Vec<Preset>,
}

fn reversed(keys: &[TrackKey]) -> Vec<TrackKey> {
    let count = keys.len();
    (0..count)
        .rev()
        .filter_map(|index| {
            let key = keys.get(index)?;
            let at = 1.0 - key.at();
            let before = index.checked_sub(1).and_then(|i| keys.get(i)).and_then(TrackKey::ease);
            Some(match before {
                Some(ease) => TrackKey::Eased(
                    at,
                    key.amount().clone(),
                    match ease {
                        KeyEase::In => KeyEase::Out,
                        KeyEase::Out => KeyEase::In,
                        other => other,
                    },
                ),
                None => TrackKey::Plain(at, key.amount().clone()),
            })
        })
        .collect()
}

fn reverse_into(target: &mut Preset, source: &Preset) {
    target.tracks = source.tracks.iter().map(|t| Track { keys: reversed(&t.keys), ..t.clone() }).collect();
    target.effects =
        source.effects.iter().map(|e| EffectBlock { keys: e.keys.iter().map(|(path, keys)| (path.clone(), reversed(keys))).collect(), ..e.clone() }).collect();
    target.text =
        source.text.iter().map(|b| TextBlock { keys: b.keys.iter().map(|(path, keys)| (path.clone(), reversed(keys))).collect(), ..b.clone() }).collect();
    target.applies = source.applies;
    target.special = source.special;
    target.pivot = source.pivot;
    target.ease = target.ease.or(source.ease);
    target.duration = target.duration.or(source.duration);
    target.stagger = target.stagger.or(source.stagger);
    target.unit = target.unit.or(source.unit);
    target.order = target.order.or(source.order);
    if target.directions.is_empty() {
        target.directions = source.directions.clone();
    }
}

pub fn load(sources: &[&str]) -> Result<Vec<Preset>, String> {
    let mut all: Vec<Preset> = Vec::new();
    for source in sources {
        let file: File = serde_json::from_str(source).map_err(|error| error.to_string())?;
        all.extend(file.presets);
    }
    let originals: HashMap<String, Preset> = all.iter().map(|p| (p.id.clone(), p.clone())).collect();
    for preset in &mut all {
        if let Some(id) = preset.reverse_of.clone() {
            let source = originals.get(&id).ok_or_else(|| format!("{}: unknown reverseOf {id}", preset.id))?;
            reverse_into(preset, source);
        }
    }
    Ok(all)
}

pub fn catalog() -> &'static [Preset] {
    static CATALOG: OnceLock<Vec<Preset>> = OnceLock::new();
    CATALOG.get_or_init(|| load(&[MOTION_JSON, LOOKS_JSON]).unwrap_or_default())
}

pub fn find(want: &str) -> Option<&'static Preset> {
    let folded = fold(want);
    catalog().iter().find(|p| p.id == want).or_else(|| catalog().iter().find(|p| fold(&p.name) == folded || fold(&p.id) == folded))
}

pub fn fold(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .flat_map(|c| match c {
            'ä' => vec!['a', 'e'],
            'ö' => vec!['o', 'e'],
            'ü' => vec!['u', 'e'],
            'ß' => vec!['s', 's'],
            c if c.is_alphanumeric() => vec![c],
            _ => vec![' '],
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

const FILLER: &[&str] = &[
    "der", "die", "das", "den", "dem", "ein", "eine", "einen", "soll", "sich", "und", "mit", "von", "nach", "auf", "zu", "the", "a", "and", "with", "from",
    "to", "in",
];

pub fn search<'a>(presets: impl Iterator<Item = &'a Preset>, query: &str) -> Vec<&'a Preset> {
    let folded = fold(query);
    let terms: HashSet<&str> = folded.split(' ').filter(|t| !t.is_empty() && !FILLER.contains(t)).collect();
    if terms.is_empty() {
        return presets.collect();
    }
    let mut hits: Vec<(usize, &Preset)> = presets
        .filter_map(|preset| {
            let name = fold(&preset.name);
            let words = fold(&format!("{} {} {}", preset.id, preset.category, preset.keywords.join(" ")));
            let prose = fold(&preset.description);
            let score: usize = terms
                .iter()
                .map(|term| {
                    if name.contains(term) {
                        4
                    } else if words.contains(term) {
                        3
                    } else {
                        usize::from(prose.contains(term))
                    }
                })
                .sum();
            (score > 0).then_some((score, preset))
        })
        .collect();
    hits.sort_by_key(|(score, _)| std::cmp::Reverse(*score));
    let best = hits.first().map_or(0, |hit| hit.0);
    hits.into_iter().filter(|(score, _)| *score * 2 >= best).map(|(_, preset)| preset).collect()
}
