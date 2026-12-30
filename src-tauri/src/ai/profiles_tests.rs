use super::*;
use std::cell::RefCell;
use std::collections::HashMap;

#[derive(Default)]
pub struct MemoryStore(RefCell<HashMap<String, String>>);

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
    let profiles = list(&store);
    let profile = |id| profiles.iter().find(|profile| profile.id == id).unwrap();
    let text = serde_json::to_string(&profiles).unwrap();
    assert!(!text.contains("secret"));
    assert!(profiles.iter().all(|profile| profile.ready));
    assert_eq!(profile(ProfileId::Anthropic).key_last4.as_deref(), Some("WXYZ"));
    assert_eq!(profile(ProfileId::Custom).key_last4.as_deref(), Some("9876"));
}

#[test]
fn an_own_server_may_use_a_short_key_that_is_never_shown() {
    let store = MemoryStore::default();
    set_custom(&store, "http://192.168.0.5:8080/v1", Some(" EMPTY ")).unwrap();
    assert_eq!(resolve(&store, ProfileId::Custom).unwrap().key.as_deref(), Some("EMPTY"));
    let custom = list(&store).into_iter().find(|profile| profile.id == ProfileId::Custom).unwrap();
    assert_eq!((custom.ready, custom.key_last4), (true, None));
    assert!(set_custom(&store, "http://192.168.0.5:8080/v1", Some("two words")).is_err());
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

struct BrokenStore;

impl SecretStore for BrokenStore {
    fn get(&self, _: &str) -> Result<Option<String>, String> {
        Err("Der System-Schlüsselbund ist nicht verfügbar.".into())
    }
    fn set(&self, _: &str, _: &str) -> Result<(), String> {
        Err("Der System-Schlüsselbund ist nicht verfügbar.".into())
    }
    fn delete(&self, _: &str) -> Result<(), String> {
        Err("Der System-Schlüsselbund ist nicht verfügbar.".into())
    }
}

#[test]
fn a_broken_keychain_does_not_hide_the_profiles_that_need_no_key() {
    let ready: Vec<ProfileId> = list_when(&BrokenStore, true).into_iter().filter(|profile| profile.ready).map(|profile| profile.id).collect();
    assert_eq!(ready, [ProfileId::Codex, ProfileId::Claude, ProfileId::Ollama, ProfileId::Lmstudio]);
}

#[test]
fn cli_profiles_have_no_address_and_no_key() {
    for id in [ProfileId::Codex, ProfileId::Claude] {
        assert!(id.cli_when(true).unwrap().is_some());
        assert!(resolve(&MemoryStore::default(), id).is_err());
    }
    assert!(ProfileId::Anthropic.cli().unwrap().is_none());
}

#[test]
fn the_constant_hides_only_claude_code_and_brings_it_back_unchanged() {
    let store = MemoryStore::default();
    let ids = |claude_code| list_when(&store, claude_code).into_iter().map(|profile| profile.id).collect::<Vec<_>>();
    let others = [ProfileId::Codex, ProfileId::Anthropic, ProfileId::Ollama, ProfileId::Lmstudio, ProfileId::Custom];
    assert_eq!(ids(false), others);
    assert_eq!(ids(true), [ProfileId::Codex, ProfileId::Claude, ProfileId::Anthropic, ProfileId::Ollama, ProfileId::Lmstudio, ProfileId::Custom]);
    assert!(others.iter().all(|id| id.cli_when(false) == id.cli_when(true)));
    let text = serde_json::to_string(&list_when(&store, false)).unwrap();
    assert!(!text.contains("Claude"), "{text}");
    let shown = list_when(&store, true).into_iter().find(|profile| profile.id == ProfileId::Claude).unwrap();
    assert_eq!((shown.label, shown.ready, shown.default_model), ("Claude (über Claude Code)", true, Some(DEFAULT_MODEL)));
    assert_eq!(ProfileId::Claude.cli_when(true), Ok(Some(CliKind::Claude)));
    assert_eq!(ProfileId::Claude.cli_when(false), Err(NOT_OFFERED.into()));
    assert_eq!(ProfileId::Claude.cli(), ProfileId::Claude.cli_when(CLAUDE_CODE_PROFILE));
    assert_eq!(list(&store), list_when(&store, CLAUDE_CODE_PROFILE));
}

#[test]
fn no_shipped_build_turns_claude_code_on() {
    let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let manifest = std::fs::read_to_string(folder.join("Cargo.toml")).unwrap();
    assert!(manifest.contains("claude-code = []"));
    assert!(!manifest.lines().any(|line| line.trim_start().starts_with("default") && line.contains("claude-code")));
    let workflows = std::fs::read_dir(folder.join("../.github/workflows")).unwrap().map(|entry| entry.unwrap().path());
    let files: Vec<_> = [folder.join("tauri.conf.json"), folder.join("../package.json")].into_iter().chain(workflows).collect();
    for file in files {
        let text = std::fs::read_to_string(&file).unwrap();
        assert!(!text.contains("claude-code") && !text.contains("all-features"), "{}", file.display());
    }
    assert_eq!(CLAUDE_CODE_PROFILE, cfg!(feature = "claude-code"));
}

#[test]
fn a_receiver_has_the_address_the_profile_list_shows() {
    let store = MemoryStore::default();
    keys::set(&store, "anthropic", "sk-ant-secret-WXYZ").unwrap();
    set_custom(&store, "https://llm.example.com/v1/", None).unwrap();
    let profiles = list(&store);
    assert!(profiles.len() >= 5);
    for profile in profiles {
        assert_eq!(Receiver::read(&store, profile.id).unwrap().address(), profile.base_url.as_deref(), "{:?}", profile.id);
    }
}
