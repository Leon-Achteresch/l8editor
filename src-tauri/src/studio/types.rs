use crate::ai::provider::{Block, Message};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Parent {
    pub thread: String,
    pub call: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ThreadMeta {
    pub id: String,
    pub project: Option<String>,
    pub title: String,
    pub created_at: u64,
    pub updated_at: u64,
    pub archived: bool,
    pub unread: bool,
    pub pinned: bool,
    pub order: Option<f64>,
    pub parent: Option<Parent>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Talk {
    pub messages: Vec<Message>,
    pub pending_results: Vec<Block>,
    pub local: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Version {
    pub id: String,
    pub number: u32,
    pub created_at: u64,
    pub end: u64,
    pub image: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Thread {
    #[serde(flatten)]
    pub meta: ThreadMeta,
    pub transcript: Talk,
    pub queue: Vec<Value>,
    pub versions: Vec<Version>,
    pub answers: Vec<Value>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub path: Option<String>,
    pub name: String,
    pub updated_at: u64,
    pub exists: bool,
    pub threads: Vec<ThreadMeta>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ProjectFile {
    pub path: String,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ThreadPatch {
    pub title: Option<String>,
    pub archived: Option<bool>,
    pub unread: Option<bool>,
    pub pinned: Option<bool>,
    #[serde(deserialize_with = "given")]
    pub order: Option<Option<f64>>,
    #[serde(deserialize_with = "given")]
    pub project: Option<Option<String>>,
}

pub fn given<'de, D: Deserializer<'de>, T: Deserialize<'de>>(value: D) -> Result<Option<Option<T>>, D::Error> {
    Option::deserialize(value).map(Some)
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Style {
    pub id: String,
    pub name: String,
    pub description: String,
    pub instructions: String,
    pub builtin: bool,
    pub image: Option<String>,
}
