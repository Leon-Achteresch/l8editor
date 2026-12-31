use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;
use tokio::sync::oneshot;

pub const CONFIRM_EVENT: &str = "ai:confirm";
pub const CONFIRM_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ConfirmRequest {
    pub id: String,
    pub tool: String,
    pub args: Value,
    pub expires_in_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thread: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Answer {
    Approved,
    Declined,
    Expired,
}

#[derive(Default)]
pub struct Confirmations {
    pending: Mutex<HashMap<String, oneshot::Sender<bool>>>,
    next: AtomicU64,
}

struct Pending<'a> {
    confirmations: &'a Confirmations,
    id: String,
}

impl Drop for Pending<'_> {
    fn drop(&mut self) {
        self.confirmations.take(&self.id);
    }
}

impl Confirmations {
    fn take(&self, id: &str) -> Option<oneshot::Sender<bool>> {
        self.pending.lock().ok()?.remove(id)
    }

    pub async fn ask(
        &self,
        tool: &str,
        args: &Value,
        timeout: Duration,
        announce: impl FnOnce(&ConfirmRequest) -> Result<(), String>,
    ) -> Answer {
        let id = format!("confirm-{}", self.next.fetch_add(1, Ordering::Relaxed));
        let (answer, answered) = oneshot::channel();
        match self.pending.lock() {
            Ok(mut pending) => {
                pending.insert(id.clone(), answer);
            }
            Err(_) => return Answer::Declined,
        }
        let pending = Pending { confirmations: self, id };
        let request = ConfirmRequest { id: pending.id.clone(), tool: tool.to_string(), args: args.clone(), expires_in_ms: timeout.as_millis() as u64, thread: None };
        if announce(&request).is_err() {
            return Answer::Declined;
        }
        match tokio::time::timeout(timeout, answered).await {
            Ok(Ok(true)) => Answer::Approved,
            Ok(_) => Answer::Declined,
            Err(_) => Answer::Expired,
        }
    }

    pub fn answer(&self, id: &str, approve: bool) -> bool {
        self.take(id).is_some_and(|answer| answer.send(approve).is_ok())
    }
}

#[tauri::command]
pub fn ai_confirm(confirmations: tauri::State<'_, Confirmations>, id: String, approve: bool) -> bool {
    confirmations.answer(&id, approve)
}

#[cfg(test)]
#[path = "confirm_tests.rs"]
mod tests;
