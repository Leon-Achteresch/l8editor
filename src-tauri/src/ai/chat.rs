use super::keys::Keychain;
use super::profiles::{self, Endpoint, ProfileId, Protocol};
use super::provider::{ChatRequest, ChatResponse, StreamEvent};
use super::requests::AiRequests;
use super::{anthropic, openai_compatible};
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
pub async fn ai_chat(
    requests: tauri::State<'_, AiRequests>,
    id: String,
    profile: ProfileId,
    request: ChatRequest,
    on_event: tauri::ipc::Channel<StreamEvent>,
) -> Result<ChatResponse, String> {
    requests
        .run(&id, async {
            let endpoint = endpoint(profile).await?;
            chat(&endpoint, &request, |event| {
                let _ = on_event.send(event);
            })
            .await
        })
        .await
}

#[tauri::command]
pub async fn ai_models(profile: ProfileId) -> Result<Vec<String>, String> {
    models(&endpoint(profile).await?).await
}
