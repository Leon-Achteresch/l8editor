use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseClaims {
    pub product: String,
    pub email: String,
    pub issued: String,
    pub updates_until: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseEnvelope {
    pub payload: String,
    pub signature: String,
}
