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
    pub period_seconds: f64,
    pub offset_seconds: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Config {
    pub first_layer_tick: String,
    pub last_layer_tick: String,
    pub start_comp_tick: String,
    pub end_comp_tick: String,
    pub period_tick: String,
    pub offset_tick: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Key {
    pub layer_tick: String,
    pub comp_tick: String,
    pub layer_seconds: f64,
    pub comp_seconds: f64,
    pub selected: bool,
    pub value_json: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Source {
    pub target: Target,
    pub revision: u64,
    pub path: String,
    pub comp_name: String,
    pub layer_name: String,
    pub property_name: String,
    pub property_json: String,
    pub expression_before: Option<String>,
    pub previous_settings: Option<Settings>,
    pub start_tick: String,
    pub stretch: f64,
    pub three_d: bool,
    pub selection: Vec<String>,
    pub keys: Vec<Key>,
    pub range_start: f64,
    pub range_end: f64,
    pub range_duration: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Sample {
    pub comp_seconds: f64,
    pub source_comp_seconds: f64,
    pub value_json: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Plan {
    pub source: Source,
    pub settings: Settings,
    pub config: Config,
    pub expression: String,
    pub changed: bool,
    pub samples: Vec<Sample>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Preview {
    pub target: Target,
    pub period_seconds: f64,
    pub offset_seconds: f64,
    pub expected_source: Source,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(super) struct Apply {
    pub target: Target,
    pub period_seconds: f64,
    pub offset_seconds: f64,
    pub expected_plan: Plan,
    pub confirm_loop: bool,
}
