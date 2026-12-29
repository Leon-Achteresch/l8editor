use super::keys::Keychain;
use super::profiles::{self, Endpoint, ProfileId, Protocol};
use super::provider::{ChatRequest, ChatResponse, StreamEvent};
use super::{anthropic, cli, openai_compatible};
use crate::keychain::run_keychain;
use std::collections::BTreeSet;
use std::sync::{Mutex, PoisonError};

const EFFORT_WORDS: [&str; 3] = ["effort", "thinking", "reasoning"];
static WITHOUT_EFFORT: Mutex<BTreeSet<(String, String)>> = Mutex::new(BTreeSet::new());

pub async fn chat(
    endpoint: &Endpoint,
    request: &ChatRequest,
    on_event: impl FnMut(StreamEvent),
) -> Result<ChatResponse, String> {
    request.validate()?;
    let mut on_event = on_event;
    if request.effort.is_none() {
        return send(endpoint, request, &mut on_event).await;
    }
    let model = (endpoint.base_url.clone(), request.model.clone());
    if !without_effort().contains(&model) {
        let mut started = false;
        let first = send(endpoint, request, |event| {
            started = true;
            on_event(event);
        });
        match first.await {
            Err(error) if !started && refuses_effort(&error) => {
                without_effort().insert(model);
            }
            answered => return answered,
        }
    }
    send(endpoint, &ChatRequest { effort: None, ..request.clone() }, &mut on_event).await
}

fn without_effort() -> std::sync::MutexGuard<'static, BTreeSet<(String, String)>> {
    WITHOUT_EFFORT.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(super) fn refuses_effort(error: &str) -> bool {
    let error = error.to_ascii_lowercase();
    EFFORT_WORDS.iter().any(|word| error.contains(word))
}

async fn send(endpoint: &Endpoint, request: &ChatRequest, on_event: impl FnMut(StreamEvent)) -> Result<ChatResponse, String> {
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
