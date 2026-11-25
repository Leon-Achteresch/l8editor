use super::store::Tokens;
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

// Canva matches redirect URLs exactly, so the port users register must never change.
pub const REDIRECT_PORT: u16 = 43117;
const REDIRECT_PATH: &str = "/canva/callback";
const AUTHORIZE_URL: &str = "https://www.canva.com/api/oauth/authorize";
const TOKEN_URL: &str = "https://api.canva.com/rest/v1/oauth/token";
const SCOPES: &str = "design:meta:read design:content:read";
const CONNECTED_PAGE: &str =
    "Canva ist verbunden. Du kannst dieses Fenster schließen und zum Editor zurückkehren.";
const FAILED_PAGE: &str =
    "Canva konnte nicht verbunden werden. Bitte starte die Verbindung erneut im Editor.";

pub struct Authorization {
    pub url: String,
    pub verifier: String,
    pub state: String,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: String,
    expires_in: u64,
}

pub fn redirect_uri() -> String {
    format!("http://127.0.0.1:{REDIRECT_PORT}{REDIRECT_PATH}")
}

pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs())
}

fn random_secret() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|_| "Zufallswerte nicht verfügbar.".to_owned())?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

pub fn begin(client_id: &str) -> Result<Authorization, String> {
    let verifier = random_secret()?;
    let state = random_secret()?;
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let url = tauri::Url::parse_with_params(
        AUTHORIZE_URL,
        [
            ("client_id", client_id),
            ("redirect_uri", &redirect_uri()),
            ("response_type", "code"),
            ("scope", SCOPES),
            ("state", &state),
            ("code_challenge", &challenge),
            ("code_challenge_method", "S256"),
        ],
    )
    .map_err(|_| "Ungültiger Anmeldelink.".to_owned())?;
    Ok(Authorization {
        url: url.into(),
        verifier,
        state,
    })
}

/// `None` means the request does not belong to this authorization and must be ignored.
pub fn callback_code(request_line: &str, state: &str) -> Option<Result<String, String>> {
    let target = request_line.split_whitespace().nth(1)?;
    let url = tauri::Url::parse(&format!("http://127.0.0.1{target}")).ok()?;
    if url.path() != REDIRECT_PATH {
        return None;
    }
    let param = |name: &str| {
        url.query_pairs()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.into_owned())
    };
    if param("state").as_deref() != Some(state) {
        return None;
    }
    if param("error").is_some() {
        return Some(Err("Canva-Anmeldung abgebrochen.".to_owned()));
    }
    Some(param("code").ok_or_else(|| "Canva-Anmeldung abgebrochen.".to_owned()))
}

async fn respond(stream: &mut tokio::net::TcpStream, status: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    // The browser tab is only informational; the editor reports the real outcome.
    let _ = stream.write_all(response.as_bytes()).await;
    let _ = stream.shutdown().await;
}

pub async fn wait_for_code(listener: TcpListener, state: &str) -> Result<String, String> {
    loop {
        let (mut stream, _) = listener
            .accept()
            .await
            .map_err(|_| "Canva-Anmeldung konnte nicht empfangen werden.".to_owned())?;
        let mut buffer = [0u8; 8192];
        let read = stream.read(&mut buffer).await.unwrap_or(0);
        let request = String::from_utf8_lossy(&buffer[..read]);
        let Some(result) = callback_code(request.lines().next().unwrap_or_default(), state) else {
            respond(&mut stream, "400 Bad Request", FAILED_PAGE).await;
            continue;
        };
        let (status, body) = if result.is_ok() {
            ("200 OK", CONNECTED_PAGE)
        } else {
            ("400 Bad Request", FAILED_PAGE)
        };
        respond(&mut stream, status, body).await;
        return result;
    }
}

pub async fn exchange(
    client: &reqwest::Client,
    client_id: &str,
    client_secret: &str,
    form: &[(&str, &str)],
) -> Result<Tokens, String> {
    let response = client
        .post(TOKEN_URL)
        .basic_auth(client_id, Some(client_secret))
        .form(form)
        .send()
        .await
        .map_err(|_| "Canva ist nicht erreichbar.".to_owned())?;
    if !response.status().is_success() {
        return Err(
            "Canva-Anmeldung fehlgeschlagen. Zugangsdaten prüfen und erneut verbinden.".to_owned(),
        );
    }
    let token: TokenResponse = response
        .json()
        .await
        .map_err(|_| "Unerwartete Antwort von Canva.".to_owned())?;
    Ok(Tokens {
        access_token: token.access_token,
        refresh_token: token.refresh_token,
        expires_at: now() + token.expires_in,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn authorization_link_uses_pkce_and_the_fixed_local_redirect() {
        let authorization = begin("client-1").unwrap();
        let url = tauri::Url::parse(&authorization.url).unwrap();
        let param = |name: &str| {
            url.query_pairs()
                .find(|(key, _)| key == name)
                .map(|(_, value)| value.into_owned())
        };
        assert_eq!(url.host_str(), Some("www.canva.com"));
        assert_eq!(param("client_id").as_deref(), Some("client-1"));
        assert_eq!(
            param("redirect_uri").as_deref(),
            Some("http://127.0.0.1:43117/canva/callback")
        );
        assert_eq!(param("code_challenge_method").as_deref(), Some("S256"));
        assert_eq!(
            param("code_challenge"),
            Some(URL_SAFE_NO_PAD.encode(Sha256::digest(authorization.verifier.as_bytes())))
        );
        assert_eq!(param("state"), Some(authorization.state));
    }

    #[test]
    fn callback_accepts_only_the_matching_state() {
        let ok = "GET /canva/callback?code=abc%2B1&state=s1 HTTP/1.1";
        assert_eq!(callback_code(ok, "s1"), Some(Ok("abc+1".to_owned())));
        assert_eq!(callback_code(ok, "other"), None);
        assert_eq!(callback_code("GET /favicon.ico HTTP/1.1", "s1"), None);
        assert_eq!(callback_code("", "s1"), None);
        let denied = "GET /canva/callback?error=access_denied&state=s1 HTTP/1.1";
        assert!(matches!(callback_code(denied, "s1"), Some(Err(_))));
        let missing = "GET /canva/callback?state=s1 HTTP/1.1";
        assert!(matches!(callback_code(missing, "s1"), Some(Err(_))));
    }
}
