use serde::{Deserialize, Serialize};

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthConfig {
    pub project_id: String,
    pub endpoint: String,
    pub convex_site: String,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthProfile {
    pub id: String,
    #[serde(default)]
    pub subject: String,
    pub email: String,
    pub email_verified: bool,
    pub name: Option<String>,
    pub image_url: Option<String>,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct StoredSession {
    pub profile: AuthProfile,
    pub cookie: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmailToken {
    pub user_id: String,
    pub expire: String,
    pub phrase: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EmailChallenge {
    pub email: String,
    pub expires_at: String,
    pub phrase: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppwriteUser {
    #[serde(rename = "$id")]
    pub id: String,
    pub email: String,
    pub email_verification: bool,
    pub status: bool,
    pub name: String,
}

#[derive(Deserialize)]
pub struct AppwriteSession {
    #[serde(rename = "userId")]
    pub user_id: String,
}

#[derive(Deserialize)]
pub struct AppwriteJwt {
    pub jwt: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackendToken {
    pub token: String,
    pub expires_at: u64,
    pub user_id: String,
}
