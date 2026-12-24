use super::delta::Delta;
use super::view::View;
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const VERSION: u32 = 2;
pub const HOST_ID: u32 = 0;
pub const MAX_PARTICIPANTS: usize = 8;
const MAX_NAME: usize = 40;
const MAX_SELECTED: usize = 200;
const MAX_COORDINATE: f64 = 1e6;
const FALLBACK_NAME: &str = "Gast";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Role {
    Edit,
    Watch,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Participant {
    pub id: u32,
    pub name: String,
    pub color: u8,
    pub role: Role,
    pub connected: bool,
    #[serde(default)]
    pub left: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "area", rename_all = "camelCase")]
pub enum Pointer {
    Viewer { x: f64, y: f64 },
    Timeline { time: f64, layer: Option<u64> },
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Presence {
    pub comp: Option<u64>,
    pub time: f64,
    #[serde(default)]
    pub layers: Vec<u64>,
    #[serde(default)]
    pub pointer: Option<Pointer>,
}

impl Presence {
    pub fn checked(mut self) -> Option<Self> {
        let within = |value: f64| value.is_finite() && value.abs() <= MAX_COORDINATE;
        let pointer = match &self.pointer {
            Some(Pointer::Viewer { x, y }) => within(*x) && within(*y),
            Some(Pointer::Timeline { time, .. }) => within(*time),
            None => true,
        };
        self.layers.truncate(MAX_SELECTED);
        (pointer && within(self.time)).then_some(self)
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Seen {
    pub id: u32,
    pub presence: Option<Presence>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Steps {
    pub undo: Option<String>,
    pub redo: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Order {
    pub seq: u64,
    pub command: String,
    pub params: Value,
    pub view: View,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Answer {
    pub seq: u64,
    pub revision: u64,
    pub result: Option<Value>,
    pub error: Option<String>,
    pub view: View,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum End {
    Stopped,
    ProjectSwitched,
    Removed,
    Full,
    OtherVersion,
    Left,
    Moved,
    Lost,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum FromGuest {
    Hello { protocol: u32, app: String, name: String, have: Vec<(u32, u64)> },
    Order { order: Order },
    Presence { presence: Presence },
    Resync,
    Ping,
    Leave,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum FromHost {
    #[serde(rename_all = "camelCase")]
    Welcome {
        you: u32,
        ticket_id: String,
        ticket_key: String,
        project: String,
        comp: Option<u64>,
    },
    #[serde(rename_all = "camelCase")]
    State {
        revision: u64,
        engine_revision: u64,
        epoch: u64,
        whole: bool,
        foreign: bool,
        delta: Box<Delta>,
        steps: Steps,
    },
    Answer {
        answer: Answer,
    },
    Participants {
        participants: Vec<Participant>,
        project: String,
    },
    Parcel {
        number: u32,
        bytes: u64,
    },
    Seen {
        seen: Vec<Seen>,
    },
    Proof {
        revision: u64,
        digest: String,
    },
    Ping,
    End {
        reason: End,
        app: String,
    },
}

pub fn name(text: &str) -> String {
    let name: String = text.chars().filter(|letter| !letter.is_control()).take(MAX_NAME).collect();
    let name = name.trim();
    if name.is_empty() { FALLBACK_NAME.into() } else { name.into() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_and_positions_from_the_network_are_tamed() {
        assert_eq!(name("  Anna\n\u{7}  "), "Anna");
        assert_eq!(name("\t"), FALLBACK_NAME);
        assert_eq!(name(&"ä".repeat(500)).chars().count(), MAX_NAME);
        let presence = |time, pointer| Presence { comp: Some(1), time, layers: vec![1; 5000], pointer };
        assert_eq!(presence(1.0, None).checked().unwrap().layers.len(), MAX_SELECTED);
        assert!(presence(f64::NAN, None).checked().is_none());
        assert!(presence(0.0, Some(Pointer::Viewer { x: 1e300, y: 0.0 })).checked().is_none());
        assert!(presence(0.0, Some(Pointer::Timeline { time: f64::INFINITY, layer: None })).checked().is_none());
    }

    #[test]
    fn a_guest_can_only_say_the_known_things() {
        for text in [r#"{"type":"file","path":"C:/x"}"#, r#"{"type":"order"}"#, r#"[]"#, r#"{"type":"presence","presence":{"time":"x"}}"#] {
            assert!(serde_json::from_str::<FromGuest>(text).is_err(), "{text}");
        }
    }
}
