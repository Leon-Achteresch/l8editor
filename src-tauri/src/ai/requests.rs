use std::collections::HashMap;
use std::sync::Mutex;
use tokio::sync::oneshot;

pub const CANCELLED: &str = "Anfrage abgebrochen.";
const MAX_REQUEST_ID_CHARS: usize = 64;
const INVALID: &str = "Ungültige Anfrage";

#[derive(Default)]
pub struct AiRequests(Mutex<HashMap<String, oneshot::Sender<()>>>);

struct Registered<'a> {
    requests: &'a AiRequests,
    id: &'a str,
}

impl Drop for Registered<'_> {
    fn drop(&mut self) {
        self.requests.finish(self.id);
    }
}

impl AiRequests {
    fn register(&self, id: &str) -> Result<oneshot::Receiver<()>, String> {
        if id.is_empty() || id.len() > MAX_REQUEST_ID_CHARS {
            return Err(INVALID.into());
        }
        let (cancel, cancelled) = oneshot::channel();
        let mut requests = self.0.lock().map_err(|_| INVALID.to_string())?;
        if requests.contains_key(id) {
            return Err(INVALID.into());
        }
        requests.insert(id.to_string(), cancel);
        Ok(cancelled)
    }

    fn finish(&self, id: &str) -> Option<oneshot::Sender<()>> {
        self.0.lock().ok()?.remove(id)
    }

    pub fn is_running(&self, id: &str) -> bool {
        self.0.lock().is_ok_and(|requests| requests.contains_key(id))
    }

    pub fn cancel(&self, id: &str) -> bool {
        self.finish(id).is_some_and(|cancel| cancel.send(()).is_ok())
    }

    pub async fn run<T>(
        &self,
        id: &str,
        work: impl std::future::Future<Output = Result<T, String>>,
    ) -> Result<T, String> {
        let cancelled = self.register(id)?;
        let _registered = Registered { requests: self, id };
        tokio::select! {
            result = work => result,
            _ = cancelled => Err(CANCELLED.to_string()),
        }
    }
}

#[tauri::command]
pub fn ai_cancel(requests: tauri::State<'_, AiRequests>, id: String) -> bool {
    requests.cancel(&id)
}
