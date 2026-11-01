//! Omit unchanged command metadata only when the caller has its exact revision.
use serde_json::{Value, json};

const MAX_SAFE_COMMAND_REVISION: u64 = 9_007_199_254_740_991;

#[derive(Default)]
pub struct CommandCache {
    commands: Option<Value>,
    revision: u64,
}

impl CommandCache {
    pub fn compact(&mut self, response: &mut Value, known_revision: Option<u64>) {
        let Some(response) = response.as_object_mut() else {
            return;
        };
        let Some(commands) = response.get("commands") else {
            return;
        };
        if self.commands.as_ref() != Some(commands) {
            self.commands = Some(commands.clone());
            self.revision = self
                .revision
                .saturating_add(1)
                .min(MAX_SAFE_COMMAND_REVISION);
        }
        // At the JS integer limit always send the data instead of reusing an
        // ambiguous revision. A remount or a lost response also requests data.
        if known_revision == Some(self.revision) && self.revision < MAX_SAFE_COMMAND_REVISION {
            response.remove("commands");
        }
        response.insert("commandsRevision".into(), json!(self.revision));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn state(enabled: bool) -> Value {
        json!({"commands":[{"id":"edit.undo","enabled":enabled}],"snapshot":{"time":1}})
    }

    #[test]
    fn publishes_changes_and_reuses_only_a_confirmed_revision() {
        let mut cache = CommandCache::default();
        let mut first = state(false);
        cache.compact(&mut first, None);
        let first_revision = first["commandsRevision"].as_u64().unwrap();
        assert!(first["commands"].is_array());
        let mut same = state(false);
        cache.compact(&mut same, Some(first_revision));
        assert!(same.get("commands").is_none());
        assert_eq!(same["snapshot"], first["snapshot"]);
        let mut changed = state(true);
        cache.compact(&mut changed, Some(first_revision));
        assert!(changed["commands"].is_array());
        assert_ne!(changed["commandsRevision"], first["commandsRevision"]);
        // Another client has the old revision, even though the native cache
        // already contains the new commands. It must still receive the data.
        let mut other_client = state(true);
        cache.compact(&mut other_client, Some(first_revision));
        assert!(other_client["commands"].is_array());
        let mut remount = state(true);
        cache.compact(&mut remount, None);
        assert!(remount["commands"].is_array());
    }

    #[test]
    fn never_reuses_a_revision_at_the_javascript_integer_limit() {
        let mut cache = CommandCache {
            revision: MAX_SAFE_COMMAND_REVISION,
            ..Default::default()
        };
        let mut first = state(false);
        cache.compact(&mut first, Some(MAX_SAFE_COMMAND_REVISION));
        assert!(first["commands"].is_array());
        let mut changed = state(true);
        cache.compact(&mut changed, Some(MAX_SAFE_COMMAND_REVISION));
        assert!(changed["commands"].is_array());
    }
}
