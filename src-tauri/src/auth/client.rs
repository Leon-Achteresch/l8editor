use super::types::{
    AppwriteJwt, AppwriteSession, AppwriteUser, AuthConfig, AuthProfile, BackendToken, EmailToken,
    StoredSession,
};
use reqwest::{Client, Method, RequestBuilder, Response};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

pub fn validate_config(config: &AuthConfig) -> Result<(), String> {
    let endpoint = reqwest::Url::parse(&config.endpoint).map_err(|_| "AUTH_CONFIG")?;
    let site = reqwest::Url::parse(&config.convex_site).map_err(|_| "AUTH_CONFIG")?;
    let valid_url = |url: &reqwest::Url| {
        url.scheme() == "https"
            && url.username().is_empty()
            && url.password().is_none()
            && url.port().is_none()
            && url.query().is_none()
            && url.fragment().is_none()
    };
    if config.project_id.is_empty()
        || config.project_id.len() > 36
        || !config
            .project_id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        || !valid_url(&endpoint)
        || endpoint.path() != "/v1"
        || !endpoint
            .host_str()
            .is_some_and(|host| host == "cloud.appwrite.io" || host.ends_with(".cloud.appwrite.io"))
        || !valid_url(&site)
        || site.path() != "/"
        || !site
            .host_str()
            .is_some_and(|host| host.ends_with(".convex.site"))
    {
        return Err("AUTH_CONFIG".to_owned());
    }
    Ok(())
}

pub fn new_client() -> Result<Client, String> {
    Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| "AUTH_NETWORK".to_owned())
}

fn request(
    client: &Client,
    config: &AuthConfig,
    method: Method,
    path: &str,
    cookie: Option<&str>,
) -> RequestBuilder {
    let builder = client
        .request(method, format!("{}{path}", config.endpoint))
        .header("X-Appwrite-Project", &config.project_id)
        .header("X-Appwrite-Response-Format", "1.8.0")
        .header("Accept", "application/json");
    if let Some(cookie) = cookie {
        builder.header(
            "Cookie",
            format!("a_session_{}={cookie}", config.project_id),
        )
    } else {
        builder
    }
}

pub fn safe_error(status: u16, code: &str) -> &'static str {
    match (status, code) {
        (403, "user_access_denied") => "AUTH_ACCESS",
        (429, _) => "AUTH_RATE_LIMIT",
        (500..=599, _) => "AUTH_NETWORK",
        (_, "user_invalid_token") => "AUTH_CODE",
        (401, _) | (_, "user_blocked") => "AUTH_EXPIRED",
        (_, "project_not_found" | "general_unknown_origin" | "user_auth_method_unsupported") => {
            "AUTH_CONFIG"
        }
        (_, "general_argument_invalid") => "AUTH_INPUT",
        _ => "AUTH_REQUEST",
    }
}

pub async fn decode<T: DeserializeOwned>(response: Response) -> Result<T, String> {
    let status = response.status();
    let body: Value = response
        .json()
        .await
        .map_err(|_| "AUTH_REQUEST".to_owned())?;
    if !status.is_success() {
        return Err(safe_error(
            status.as_u16(),
            body.get("type").and_then(Value::as_str).unwrap_or(""),
        )
        .to_owned());
    }
    serde_json::from_value(body).map_err(|_| "AUTH_REQUEST".to_owned())
}

async fn send(request: RequestBuilder) -> Result<Response, String> {
    request.send().await.map_err(|_| "AUTH_NETWORK".to_owned())
}

pub async fn request_code(
    client: &Client,
    config: &AuthConfig,
    email: &str,
) -> Result<EmailToken, String> {
    decode(
        send(
            request(client, config, Method::POST, "/account/tokens/email", None)
                .json(&json!({"userId":"unique()", "email":email, "phrase":true})),
        )
        .await?,
    )
    .await
}

pub fn session_cookie(
    headers: &reqwest::header::HeaderMap,
    project: &str,
) -> Result<String, String> {
    let prefix = format!("a_session_{project}=");
    headers
        .get_all(reqwest::header::SET_COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .filter_map(|value| value.strip_prefix(&prefix))
        .filter_map(|value| value.split(';').next())
        .find(|value| {
            !value.is_empty()
                && value.len() <= 8192
                && value.bytes().all(|b| b.is_ascii_graphic() && b != b';')
        })
        .map(str::to_owned)
        .ok_or_else(|| "AUTH_REQUEST".to_owned())
}

pub async fn profile(
    client: &Client,
    config: &AuthConfig,
    cookie: &str,
    expected_id: &str,
) -> Result<AuthProfile, String> {
    let user: AppwriteUser = decode(
        send(request(
            client,
            config,
            Method::GET,
            "/account",
            Some(cookie),
        ))
        .await?,
    )
    .await?;
    if user.id != expected_id || !user.status || !user.email_verification || user.email.is_empty() {
        return Err("AUTH_EXPIRED".to_owned());
    }
    Ok(AuthProfile {
        subject: format!("appwrite:{}:{}", config.project_id, user.id),
        id: user.id,
        email: user.email,
        email_verified: true,
        name: (!user.name.is_empty()).then_some(user.name),
        image_url: None,
    })
}

pub async fn sign_in(
    client: &Client,
    config: &AuthConfig,
    user_id: &str,
    code: &str,
) -> Result<StoredSession, String> {
    if code.len() != 6 || !code.bytes().all(|b| b.is_ascii_digit()) {
        return Err("AUTH_CODE".to_owned());
    }
    let response = send(
        request(
            client,
            config,
            Method::POST,
            "/account/sessions/token",
            None,
        )
        .json(&json!({"userId":user_id, "secret":code})),
    )
    .await?;
    if !response.status().is_success() {
        let _: Value = decode(response).await?;
        return Err("AUTH_REQUEST".to_owned());
    }
    let cookie = session_cookie(response.headers(), &config.project_id)?;
    let session: AppwriteSession = decode(response).await?;
    if session.user_id != user_id {
        return Err("AUTH_EXPIRED".to_owned());
    }
    Ok(StoredSession {
        profile: profile(client, config, &cookie, user_id).await?,
        cookie,
    })
}

pub async fn backend_token(
    client: &Client,
    config: &AuthConfig,
    session: &StoredSession,
) -> Result<BackendToken, String> {
    let jwt: AppwriteJwt = decode(
        send(
            request(
                client,
                config,
                Method::POST,
                "/account/jwts",
                Some(&session.cookie),
            )
            .json(&json!({})),
        )
        .await?,
    )
    .await?;
    let response = send(
        client
            .post(format!(
                "{}/auth/appwrite/token",
                config.convex_site.trim_end_matches('/')
            ))
            .header("Authorization", format!("Bearer {}", jwt.jwt)),
    )
    .await?;
    let token: BackendToken = decode(response).await?;
    if token.user_id != session.profile.id
        || token.token.is_empty()
        || token.expires_at <= now()
        || token.expires_at > now() + 600
    {
        return Err("AUTH_EXPIRED".to_owned());
    }
    Ok(token)
}

pub async fn sign_out(
    client: &Client,
    config: &AuthConfig,
    session: &StoredSession,
) -> Result<(), String> {
    let response = send(request(
        client,
        config,
        Method::DELETE,
        "/account/sessions/current",
        Some(&session.cookie),
    ))
    .await?;
    if response.status().is_success() || response.status().as_u16() == 401 {
        Ok(())
    } else {
        let _: Value = decode(response).await?;
        Err("AUTH_REQUEST".to_owned())
    }
}
