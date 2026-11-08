mod client;
mod store;
#[cfg(test)]
mod tests;
mod types;

use tauri::State;
use tokio::sync::Mutex;
use types::{AuthConfig, AuthProfile, BackendToken, EmailChallenge, StoredSession};

#[derive(Default)]
struct SessionState {
    config: Option<AuthConfig>,
    session: Option<StoredSession>,
    pending_user: Option<String>,
    token: Option<BackendToken>,
}
#[derive(Default)]
pub struct NativeAuth {
    inner: Mutex<SessionState>,
}

async fn initialize(state: &mut SessionState, config: &AuthConfig) -> Result<(), String> {
    client::validate_config(config)?;
    if state.config.as_ref().is_none_or(|existing| {
        existing.project_id != config.project_id
            || existing.endpoint != config.endpoint
            || existing.convex_site != config.convex_site
    }) {
        state.session = store::load(config).await?;
        if let Some(session) = state.session.as_mut() {
            session.profile.subject =
                format!("appwrite:{}:{}", config.project_id, session.profile.id);
        }
        state.config = Some(config.clone());
        state.pending_user = None;
        state.token = None;
    }
    Ok(())
}

#[tauri::command]
pub async fn native_auth_restore(
    config: AuthConfig,
    state: State<'_, NativeAuth>,
) -> Result<Option<AuthProfile>, String> {
    let mut state = state.inner.lock().await;
    initialize(&mut state, &config).await?;
    Ok(state
        .session
        .as_ref()
        .map(|session| session.profile.clone()))
}

#[tauri::command]
pub async fn native_auth_request_code(
    config: AuthConfig,
    email: String,
    state: State<'_, NativeAuth>,
) -> Result<EmailChallenge, String> {
    let mut state = state.inner.lock().await;
    initialize(&mut state, &config).await?;
    let email = email.trim();
    let challenge = client::request_code(&client::new_client()?, &config, email).await?;
    state.pending_user = Some(challenge.user_id);
    Ok(EmailChallenge {
        email: email.to_owned(),
        phrase: challenge.phrase,
        expires_at: challenge.expire,
    })
}

#[tauri::command]
pub async fn native_auth_sign_in(
    config: AuthConfig,
    code: String,
    state: State<'_, NativeAuth>,
) -> Result<AuthProfile, String> {
    let mut state = state.inner.lock().await;
    initialize(&mut state, &config).await?;
    let user_id = state.pending_user.as_ref().ok_or("AUTH_CODE")?;
    let session = client::sign_in(&client::new_client()?, &config, user_id, code.trim()).await?;
    store::save(&config, &session).await?;
    let profile = session.profile.clone();
    state.session = Some(session);
    state.pending_user = None;
    state.token = None;
    Ok(profile)
}

#[tauri::command]
pub async fn native_auth_token(
    config: AuthConfig,
    force_refresh: bool,
    state: State<'_, NativeAuth>,
) -> Result<Option<String>, String> {
    let mut state = state.inner.lock().await;
    initialize(&mut state, &config).await?;
    let Some(session) = state.session.as_ref() else {
        return Ok(None);
    };
    if let Some(token) = state
        .token
        .as_ref()
        .filter(|token| !force_refresh && token.expires_at > client::now() + 60)
    {
        return Ok(Some(token.token.clone()));
    }
    match client::backend_token(&client::new_client()?, &config, session).await {
        Ok(token) => {
            let text = token.token.clone();
            state.token = Some(token);
            Ok(Some(text))
        }
        Err(error) if error == "AUTH_EXPIRED" => {
            state.session = None;
            state.token = None;
            store::clear(&config).await?;
            Ok(None)
        }
        Err(error) => Err(error),
    }
}

#[tauri::command]
pub async fn native_auth_reload(
    config: AuthConfig,
    state: State<'_, NativeAuth>,
) -> Result<Option<AuthProfile>, String> {
    let mut state = state.inner.lock().await;
    initialize(&mut state, &config).await?;
    let Some(session) = state.session.as_ref() else {
        return Ok(None);
    };
    let profile = client::profile(
        &client::new_client()?,
        &config,
        &session.cookie,
        &session.profile.id,
    )
    .await?;
    if let Some(session) = state.session.as_mut() {
        session.profile = profile.clone();
        store::save(&config, session).await?;
    }
    Ok(Some(profile))
}

#[tauri::command]
pub async fn native_auth_sign_out(
    config: AuthConfig,
    state: State<'_, NativeAuth>,
) -> Result<(), String> {
    let mut state = state.inner.lock().await;
    initialize(&mut state, &config).await?;
    // Clear local credentials even when remote revocation is temporarily unavailable.
    store::clear(&config).await?;
    let session = state.session.take();
    state.token = None;
    state.pending_user = None;
    if let Some(session) = session {
        client::sign_out(&client::new_client()?, &config, &session).await?;
    }
    Ok(())
}
