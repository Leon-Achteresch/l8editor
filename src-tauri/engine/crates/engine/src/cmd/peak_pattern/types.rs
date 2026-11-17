use serde::{Deserialize, Serialize};
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Target {
    pub comp: u64,
    pub layer: u64,
    pub prop: u64,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Settings {
    pub start_seconds: f64,
    pub duration_seconds: f64,
    pub peak_fraction: f64,
    pub delta: Vec<f64>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Row {
    pub comp_seconds: f64,
    pub layer_seconds: f64,
    pub layer_tick: String,
    pub value: Vec<f64>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Plan {
    pub target: Target,
    pub settings: Settings,
    pub revision: u64,
    pub source_json: String,
    pub path: String,
    pub name: String,
    pub unit: String,
    pub base: Vec<f64>,
    pub rows: Vec<Row>,
    pub keys_json: String,
    pub changed: bool,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Request {
    pub target: Target,
    pub settings: Settings,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Apply {
    pub target: Target,
    pub settings: Settings,
    pub expected_plan: Plan,
    pub confirm_pattern: bool,
}
