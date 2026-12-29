use super::keys::Keychain;
use super::profiles::{self, Endpoint, ProfileId, Protocol};
use super::provider::{ChatRequest, ChatResponse, StreamEvent};
use super::{anthropic, cli, openai_compatible};
use crate::keychain::run_keychain;

pub async fn chat(
    endpoint: &Endpoint,
    request: &ChatRequest,
    on_event: impl FnMut(StreamEvent),
) -> Result<ChatResponse, String> {
    request.validate()?;
    match endpoint.protocol {
        Protocol::Anthropic => anthropic::chat(endpoint, request, on_event).await,
        Protocol::OpenAiCompatible => openai_compatible::chat(endpoint, request, on_event).await,
    }
}

pub async fn models(endpoint: &Endpoint) -> Result<Vec<String>, String> {
    match endpoint.protocol {
        Protocol::Anthropic => anthropic::models(endpoint).await,
        Protocol::OpenAiCompatible => openai_compatible::models(endpoint).await,
    }
}

pub async fn endpoint(profile: ProfileId) -> Result<Endpoint, String> {
    run_keychain(move || profiles::resolve(&Keychain, profile)).await
}

#[tauri::command]
pub async fn ai_models(profile: ProfileId) -> Result<Vec<String>, String> {
    match profile.cli()? {
        Some(kind) => cli::models(kind).await,
        None => models(&endpoint(profile).await?).await,
    }
}
