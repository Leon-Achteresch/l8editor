use super::*;
use std::cell::RefCell;
use std::collections::HashMap;

#[derive(Default)]
struct MemoryStore(RefCell<HashMap<String, String>>);

impl SecretStore for MemoryStore {
    fn get(&self, account: &str) -> Result<Option<String>, String> {
        Ok(self.0.borrow().get(account).cloned())
    }
    fn set(&self, account: &str, secret: &str) -> Result<(), String> {
        self.0.borrow_mut().insert(account.into(), secret.into());
        Ok(())
    }
    fn delete(&self, account: &str) -> Result<(), String> {
        self.0.borrow_mut().remove(account);
        Ok(())
    }
}

struct MissingStore;

impl SecretStore for MissingStore {
    fn get(&self, _: &str) -> Result<Option<String>, String> {
        Err(STORAGE_ERROR.into())
    }
    fn set(&self, _: &str, _: &str) -> Result<(), String> {
        Err(STORAGE_ERROR.into())
    }
    fn delete(&self, _: &str) -> Result<(), String> {
        Err(STORAGE_ERROR.into())
    }
}

#[test]
fn status_reveals_only_whether_a_key_is_set_and_its_last_four_characters() {
    let store = MemoryStore::default();
    assert_eq!(status(&store, "anthropic"), Ok(KeyStatus { set: false, last4: None }));
    let saved = set(&store, "anthropic", "  sk-ant-secret-WXYZ \n").unwrap();
    assert_eq!(saved, KeyStatus { set: true, last4: Some("WXYZ".into()) });
    assert_eq!(status(&store, "anthropic").unwrap(), saved);
    assert_eq!(read(&store, "anthropic").unwrap().as_deref(), Some("sk-ant-secret-WXYZ"));
    let serialized = serde_json::to_string(&saved).unwrap();
    assert!(!serialized.contains("secret"));
}

#[test]
fn deleting_removes_the_key() {
    let store = MemoryStore::default();
    set(&store, "anthropic", "sk-ant-123456789").unwrap();
    assert_eq!(delete(&store, "anthropic"), Ok(KeyStatus { set: false, last4: None }));
    assert_eq!(read(&store, "anthropic"), Ok(None));
}

#[test]
fn a_missing_keychain_reports_an_error_instead_of_a_missing_key() {
    assert_eq!(status(&MissingStore, "anthropic"), Err(STORAGE_ERROR.into()));
    assert_eq!(set(&MissingStore, "anthropic", "sk-ant-123456789"), Err(STORAGE_ERROR.into()));
    assert_eq!(delete(&MissingStore, "anthropic"), Err(STORAGE_ERROR.into()));
}

#[test]
fn unknown_providers_and_malformed_keys_are_refused() {
    let store = MemoryStore::default();
    assert!(set(&store, "custom", "sk-ant-123456789").is_err());
    assert!(set(&store, "anthropic", "sk-ant-1").is_err());
    assert!(set(&store, "anthropic", "").is_err());
    assert!(set(&store, "anthropic", "sk ant").is_err());
    assert!(set(&store, "anthropic", &"x".repeat(MAX_KEY_CHARS + 1)).is_err());
    assert!(store.0.borrow().is_empty());
}
