pub mod export;
mod oauth;
mod store;

use serde::Serialize;
use serde_json::{Value, json};
use std::sync::Mutex;
use std::time::Duration;
use store::Connection;
use tauri::State;
use tokio::net::TcpListener;
use tokio::sync::oneshot;

const API_URL: &str = "https://api.canva.com/rest/v1";
const AUTHORIZATION_TIMEOUT: Duration = Duration::from_secs(600);
const REFRESH_MARGIN_SECONDS: u64 = 60;
const BIND_ATTEMPTS: u32 = 20;
const BIND_RETRY: Duration = Duration::from_millis(50);
const CREDENTIAL_MAX_LENGTH: usize = 512;
const NOT_CONNECTED: &str = "Bitte Canva verbinden.";
const NOT_CONFIGURED: &str = "Bitte zuerst die Canva-Zugangsdaten eintragen.";
const PORTAL_URL: &str = "https://www.canva.com/developers/integrations";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

pub struct CanvaState {
    client: reqwest::Client,
    pending: Mutex<Option<oneshot::Sender<()>>>,
    refresh: tokio::sync::Mutex<()>,
}

impl Default for CanvaState {
    fn default() -> Self {
        Self {
            client: reqwest::Client::builder()
                .timeout(REQUEST_TIMEOUT)
                .connect_timeout(CONNECT_TIMEOUT)
                .build()
                .unwrap_or_default(),
            pending: Mutex::default(),
            refresh: tokio::sync::Mutex::default(),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CanvaStatus {
    configured: bool,
    connected: bool,
    redirect_uri: String,
}

fn set_pending(state: &CanvaState, sender: Option<oneshot::Sender<()>>) {
    *state
        .pending
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = sender;
}

async fn bind_callback() -> Result<TcpListener, String> {
    for _ in 0..BIND_ATTEMPTS {
        if let Ok(listener) = TcpListener::bind(("127.0.0.1", oauth::REDIRECT_PORT)).await {
            return Ok(listener);
        }
        tokio::time::sleep(BIND_RETRY).await;
    }
    Err(format!(
        "Port {} ist belegt. Andere Anmeldung abschließen oder die App neu starten.",
        oauth::REDIRECT_PORT
    ))
}

#[tauri::command]
pub async fn canva_status() -> Result<CanvaStatus, String> {
    let connection = store::load().await?;
    Ok(CanvaStatus {
        configured: connection.is_some(),
        connected: connection.is_some_and(|connection| connection.tokens.is_some()),
        redirect_uri: oauth::redirect_uri(),
    })
}

#[tauri::command]
pub fn canva_open_portal() -> Result<(), String> {
    crate::desktop::open_in_browser(PORTAL_URL)
}

#[tauri::command]
pub async fn canva_configure(
    state: State<'_, CanvaState>,
    client_id: String,
    client_secret: String,
) -> Result<(), String> {
    let client_id = client_id.trim().to_owned();
    let client_secret = client_secret.trim().to_owned();
    let valid = |value: &str| !value.is_empty() && value.len() <= CREDENTIAL_MAX_LENGTH;
    if !valid(&client_id) || !valid(&client_secret) {
        return Err("Client-ID und Client-Secret eintragen.".into());
    }
    set_pending(&state, None);
    let _refresh = state.refresh.lock().await;
    store::save(&Connection {
        client_id,
        client_secret,
        tokens: None,
    })
    .await
}

#[tauri::command]
pub async fn canva_connect(state: State<'_, CanvaState>) -> Result<(), String> {
    let connection = store::load().await?.ok_or(NOT_CONFIGURED)?;
    let authorization = oauth::begin(&connection.client_id)?;
    let (cancel, cancelled) = oneshot::channel();
    set_pending(&state, Some(cancel));
    let listener = bind_callback().await?;
    crate::desktop::open_in_browser(&authorization.url)?;
    let code = tokio::select! {
        result = tokio::time::timeout(AUTHORIZATION_TIMEOUT, oauth::wait_for_code(listener, &authorization.state)) => {
            result.map_err(|_| "Canva-Anmeldung abgelaufen.".to_owned())??
        }
        _ = cancelled => return Err("Canva-Anmeldung abgebrochen.".into()),
    };
    let _refresh = state.refresh.lock().await;
    let connection = store::load().await?.ok_or(NOT_CONFIGURED)?;
    let tokens = oauth::exchange(
        &state.client,
        &connection.client_id,
        &connection.client_secret,
        &[
            ("grant_type", "authorization_code"),
            ("code", &code),
            ("code_verifier", &authorization.verifier),
            ("redirect_uri", &oauth::redirect_uri()),
        ],
    )
    .await?;
    store::save(&Connection {
        tokens: Some(tokens),
        ..connection
    })
    .await
}

#[tauri::command]
pub fn canva_cancel_connect(state: State<'_, CanvaState>) {
    set_pending(&state, None);
}

#[tauri::command]
pub async fn canva_disconnect(state: State<'_, CanvaState>, forget: bool) -> Result<(), String> {
    set_pending(&state, None);
    let _refresh = state.refresh.lock().await;
    if forget {
        return store::clear().await;
    }
    match store::load().await? {
        Some(connection) => {
            store::save(&Connection {
                tokens: None,
                ..connection
            })
            .await
        }
        None => Ok(()),
    }
}

async fn access_token(state: &CanvaState) -> Result<String, String> {
    let _refresh = state.refresh.lock().await;
    let connection = store::load().await?.ok_or(NOT_CONNECTED)?;
    let tokens = connection.tokens.clone().ok_or(NOT_CONNECTED)?;
    if tokens.expires_at > oauth::now() + REFRESH_MARGIN_SECONDS {
        return Ok(tokens.access_token);
    }
    let refreshed = oauth::exchange(
        &state.client,
        &connection.client_id,
        &connection.client_secret,
        &[
            ("grant_type", "refresh_token"),
            ("refresh_token", &tokens.refresh_token),
        ],
    )
    .await?;
    let access_token = refreshed.access_token.clone();
    store::save(&Connection {
        tokens: Some(refreshed),
        ..connection
    })
    .await?;
    Ok(access_token)
}

fn safe_id(id: Option<String>) -> Result<String, String> {
    id.filter(|id| {
        !id.is_empty()
            && id
                .chars()
                .all(|character| character.is_ascii_alphanumeric() || "-_".contains(character))
    })
    .ok_or_else(|| "Canva-ID fehlt.".to_owned())
}

fn export_format(format: Option<&str>) -> Result<Value, String> {
    match format.unwrap_or("png") {
        "mp4" => Ok(json!({ "type": "mp4", "quality": "horizontal_1080p" })),
        kind @ ("png" | "pdf") => Ok(json!({ "type": kind })),
        _ => Err("Unbekanntes Exportformat.".into()),
    }
}

#[tauri::command]
pub async fn canva_request(
    state: State<'_, CanvaState>,
    operation: String,
    id: Option<String>,
    continuation: Option<String>,
    search: Option<String>,
    format: Option<String>,
) -> Result<Value, String> {
    let client = &state.client;
    let request = match operation.as_str() {
        "designs" => {
            let query = [("continuation", continuation), ("query", search)]
                .into_iter()
                .filter_map(|(name, value)| Some((name, value.filter(|text| !text.is_empty())?)));
            let url = tauri::Url::parse_with_params(&format!("{API_URL}/designs"), query)
                .map_err(|_| "Ungültige Canva-Anfrage.")?;
            client.get(url)
        }
        "export" => client.post(format!("{API_URL}/exports")).json(&json!({
            "design_id": safe_id(id)?,
            "format": export_format(format.as_deref())?,
        })),
        "exportStatus" => client.get(format!("{API_URL}/exports/{}", safe_id(id)?)),
        _ => return Err("Unbekannte Canva-Anfrage.".into()),
    };
    let response = request
        .bearer_auth(access_token(&state).await?)
        .send()
        .await
        .map_err(|_| "Canva ist nicht erreichbar.".to_owned())?;
    match response.status().as_u16() {
        200..=299 => response
            .json()
            .await
            .map_err(|_| "Unerwartete Antwort von Canva.".into()),
        401 => Err("Canva-Verbindung abgelaufen. Bitte neu verbinden.".into()),
        429 => Err("Canva ist ausgelastet. Bitte später erneut versuchen.".into()),
        _ => Err(
            "Canva konnte die Anfrage nicht ausführen. Prüfe Berechtigung und Exportformat.".into(),
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_ids_that_could_change_the_request_path() {
        assert_eq!(safe_id(Some("DAF_x-1".into())).as_deref(), Ok("DAF_x-1"));
        assert!(safe_id(Some("../oauth/token".into())).is_err());
        assert!(safe_id(Some(String::new())).is_err());
        assert!(safe_id(None).is_err());
    }

    #[test]
    fn maps_export_formats_to_canva_requests() {
        assert_eq!(export_format(None).unwrap()["type"], "png");
        assert_eq!(
            export_format(Some("mp4")).unwrap()["quality"],
            "horizontal_1080p"
        );
        assert!(export_format(Some("exe")).is_err());
    }
}
