use super::session::Ui;
use crate::confirm::Answer;
use serde_json::Value;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

#[derive(Default)]
pub struct TestUi {
    pub approve: bool,
    pub locked: Option<&'static str>,
    pub asked: Arc<AtomicUsize>,
    pub changes: Arc<AtomicUsize>,
    pub while_asking: Arc<Mutex<Option<Arc<AtomicBool>>>>,
}

impl Ui for TestUi {
    async fn confirm(&self, _tool: &str, _args: &Value) -> Answer {
        self.asked.fetch_add(1, Ordering::Relaxed);
        if let Some(flag) = self.while_asking.lock().unwrap().as_ref() {
            flag.store(true, Ordering::Relaxed);
        }
        if self.approve { Answer::Approved } else { Answer::Declined }
    }

    async fn may_edit(&self) -> Result<(), String> {
        self.locked.map_or(Ok(()), |locked| Err(locked.to_owned()))
    }

    fn changed(&self) {
        self.changes.fetch_add(1, Ordering::Relaxed);
    }
}
