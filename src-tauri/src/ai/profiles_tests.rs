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

#[test]
fn local_profiles_need_no_key_and_anthropic_needs_one() {
    let store = MemoryStore::default();
    let ollama = resolve(&store, ProfileId::Ollama).unwrap();
    assert_eq!(ollama.base_url, "http://localhost:11434/v1");
    assert!(ollama.key.is_none());
    assert_eq!(resolve(&store, ProfileId::Lmstudio).unwrap().base_url, "http://localhost:1234/v1");
    assert!(resolve(&store, ProfileId::Anthropic).is_err());
    keys::set(&store, "anthropic", "sk-ant-secret-WXYZ").unwrap();
    let anthropic = resolve(&store, ProfileId::Anthropic).unwrap();
    assert_eq!(anthropic.protocol, Protocol::Anthropic);
    assert_eq!(anthropic.key.as_deref(), Some("sk-ant-secret-WXYZ"));
}

#[test]
fn a_custom_key_is_stored_with_its_address() {
    let store = MemoryStore::default();
    assert!(resolve(&store, ProfileId::Custom).is_err());
    set_custom(&store, "https://llm.example.com/v1/", Some("custom-secret-9876")).unwrap();
    let custom = resolve(&store, ProfileId::Custom).unwrap();
    assert_eq!(custom.base_url, "https://llm.example.com/v1");
    assert_eq!(custom.key.as_deref(), Some("custom-secret-9876"));
    set_custom(&store, "https://other.example.com/v1", None).unwrap();
    assert!(resolve(&store, ProfileId::Custom).unwrap().key.is_none());
}

#[test]
fn the_profile_list_never_contains_a_key() {
    let store = MemoryStore::default();
    keys::set(&store, "anthropic", "sk-ant-secret-WXYZ").unwrap();
    set_custom(&store, "http://192.168.0.5:8080/v1", Some("custom-secret-9876")).unwrap();
    let profiles = list(&store).unwrap();
    let text = serde_json::to_string(&profiles).unwrap();
    assert!(!text.contains("secret"));
    assert!(profiles.iter().all(|profile| profile.ready));
    assert_eq!(profiles[0].key_last4.as_deref(), Some("WXYZ"));
    assert_eq!(profiles[3].key_last4.as_deref(), Some("9876"));
}

#[test]
fn only_plain_http_addresses_are_accepted() {
    assert!(valid_base_url("http://localhost:11434/v1").is_ok());
    for bad in ["ftp://host/v1", "file:///etc/passwd", "https://user:pw@host/v1", "https://host/v1?x=1", "not a url", ""] {
        assert!(valid_base_url(bad).is_err(), "{bad}");
    }
    let store = MemoryStore::default();
    assert!(set_custom(&store, "file:///tmp", Some("custom-secret-9876")).is_err());
    assert!(store.0.borrow().is_empty());
}
