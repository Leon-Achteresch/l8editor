//! Request-scoped signals interrupt a blocking analysis without entering its owner-thread queue.
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};

const MAX_TRACKING_ID_LENGTH: usize = 64;

#[derive(Clone, Default)]
pub(super) struct TrackingRequests {
    active: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>,
}

pub(super) struct TrackingRequest {
    id: String,
    registry: TrackingRequests,
    pub flag: Arc<AtomicBool>,
}

impl TrackingRequests {
    pub fn prepare(
        &self,
        command: &str,
        params: &Value,
    ) -> Result<Option<TrackingRequest>, String> {
        let (command, arguments) = if command == "l8.editorUpdate" {
            (params["command"].as_str().unwrap_or(""), &params["params"])
        } else {
            (command, params)
        };
        if command != "engine.batch" {
            return Ok(None);
        }
        let Some(id) = arguments.get("cancellationId") else {
            return Ok(None);
        };
        let id = id
            .as_str()
            .filter(|id| {
                !id.is_empty()
                    && id.len() <= MAX_TRACKING_ID_LENGTH
                    && id
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
            })
            .ok_or("Ungültige Tracking-Kennung")?;
        if arguments["atomic"] == false
            || !arguments["steps"].as_array().is_some_and(|steps| {
                steps.iter().any(|step| {
                    step["command"] == "track.analyze" && step["params"]["wait"] == true
                })
            })
        {
            return Err("Abbruchkennung erfordert eine atomare Tracking-Analyse".into());
        }
        let mut active = self
            .active
            .lock()
            .map_err(|_| "Tracking-Verbindung ist nicht verfügbar")?;
        if active.contains_key(id) {
            return Err("Tracking-Auftrag läuft bereits".into());
        }
        let flag = Arc::new(AtomicBool::new(false));
        active.insert(id.to_string(), flag.clone());
        Ok(Some(TrackingRequest {
            id: id.to_string(),
            registry: self.clone(),
            flag,
        }))
    }

    pub fn cancel(&self, id: &str) -> bool {
        let Ok(active) = self.active.lock() else {
            return false;
        };
        let Some(flag) = active.get(id) else {
            return false;
        };
        flag.store(true, Ordering::Relaxed);
        true
    }

    pub fn cancel_all(&self) {
        for flag in self.active.lock().iter().flat_map(|active| active.values()) {
            flag.store(true, Ordering::Relaxed);
        }
    }
}

impl Drop for TrackingRequest {
    fn drop(&mut self) {
        if let Ok(mut active) = self.registry.active.lock() {
            if active
                .get(&self.id)
                .is_some_and(|flag| Arc::ptr_eq(flag, &self.flag))
            {
                active.remove(&self.id);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn parameters(id: &str) -> Value {
        json!({"cancellationId":id,"steps":[{"command":"track.analyze","params":{"wait":true}}]})
    }
    #[test]
    fn signals_are_scoped_to_the_registered_request_and_removed_after_completion() {
        let registry = TrackingRequests::default();
        let first = registry
            .prepare("engine.batch", &parameters("first"))
            .unwrap()
            .unwrap();
        let second = registry
            .prepare("engine.batch", &parameters("second"))
            .unwrap()
            .unwrap();
        assert!(!registry.cancel("unrelated"));
        assert!(registry.cancel("first"));
        assert!(first.flag.load(Ordering::Relaxed));
        assert!(!second.flag.load(Ordering::Relaxed));
        assert!(
            registry
                .prepare("engine.batch", &parameters("first"))
                .is_err()
        );
        drop(first);
        assert!(!registry.cancel("first"));
        assert!(!second.flag.load(Ordering::Relaxed));
        registry.cancel_all();
        assert!(second.flag.load(Ordering::Relaxed));
        drop(second);
        assert!(!registry.cancel("second"));
    }
    #[test]
    fn registration_precedes_execution_and_cancel_does_not_require_the_owner_thread() {
        let registry = TrackingRequests::default();
        let pending = registry
            .prepare(
                "l8.editorUpdate",
                &json!({"command":"engine.batch","params":parameters("pending")}),
            )
            .unwrap()
            .unwrap();
        let cancel = registry.clone();
        std::thread::spawn(move || assert!(cancel.cancel("pending")))
            .join()
            .unwrap();
        assert!(pending.flag.load(Ordering::Relaxed));
    }
    #[test]
    fn malformed_duplicate_and_non_atomic_cancellation_requests_are_rejected() {
        let registry = TrackingRequests::default();
        for id in [
            "",
            "space value",
            "../path",
            &"a".repeat(MAX_TRACKING_ID_LENGTH + 1),
        ] {
            assert!(registry.prepare("engine.batch", &parameters(id)).is_err());
        }
        assert!(
            registry
                .prepare(
                    "engine.batch",
                    &parameters(&"a".repeat(MAX_TRACKING_ID_LENGTH))
                )
                .is_ok()
        );
        let mut parameters = parameters("atomic");
        parameters["atomic"] = json!(false);
        assert!(registry.prepare("engine.batch", &parameters).is_err());
        parameters["atomic"] = json!(true);
        parameters["steps"] = json!([]);
        assert!(registry.prepare("engine.batch", &parameters).is_err());
        assert!(
            registry
                .prepare("project.summary", &parameters)
                .unwrap()
                .is_none()
        );
    }
}
