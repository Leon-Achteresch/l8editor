use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Target {
    pub comp: u64,
    pub layer: u64,
    pub prop: u64,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields)]
pub(super) struct RoleId {
    pub layer: u64,
    pub effect: u64,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub(super) enum Choice {
    Existing { role: RoleId },
    New { name: String, rgb: [u8; 3] },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Role {
    pub id: RoleId,
    pub layer_name: String,
    pub name: String,
    pub color: [f64; 4],
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Plan {
    pub target: Target,
    pub target_name: String,
    pub choice: Choice,
    pub role: RoleId,
    pub role_name: String,
    pub role_layer_name: String,
    pub before: [f64; 4],
    pub after: [f64; 4],
    pub expression: String,
    pub revision: u64,
    pub project_epoch: u64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Preview {
    pub target: Target,
    pub choice: Choice,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct Apply {
    pub expected_plan: Plan,
    pub confirm_binding: bool,
}
