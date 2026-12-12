use super::*;

const DAY: u64 = 24 * 60 * 60;

fn claims() -> LicenseClaims {
    LicenseClaims { product: "l8editor-pro".into(), email: "buyer@example.com".into(), issued: "2026-01-01".into(), updates_until: "2027-01-01".into() }
}

fn licenses(snapshot: Snapshot) -> Licenses {
    Licenses { snapshot: Mutex::new(Some(snapshot)) }
}

#[test]
fn the_trial_counts_whole_days_and_then_locks_pro() {
    let trial = Snapshot::Trial { started_at: 1_000, problem: None };
    assert_eq!(entitlement_at(&trial, 1_000), Entitlement::Trial { days_left: 14, license_problem: None });
    assert_eq!(entitlement_at(&trial, 1_000 + 13 * DAY + 1), Entitlement::Trial { days_left: 1, license_problem: None });
    assert_eq!(entitlement_at(&trial, 1_000 + 14 * DAY), Entitlement::Expired { license_problem: None });
    assert!(!Entitlement::Expired { license_problem: None }.pro());
}

#[test]
fn a_license_or_a_self_built_app_keeps_pro() {
    let licensed = entitlement_at(&Snapshot::Licensed(claims()), u64::MAX);
    assert_eq!(licensed, Entitlement::Licensed { email: "buyer@example.com".into(), updates_until: "2027-01-01".into() });
    assert!(licensed.pro());
    assert!(entitlement_at(&Snapshot::SelfBuilt, u64::MAX).pro());
}

#[test]
fn the_status_reaches_the_ui_in_camel_case() {
    let value = serde_json::to_value(Entitlement::Licensed { email: "a@b.c".into(), updates_until: "2027-01-01".into() }).unwrap();
    assert_eq!(value, serde_json::json!({"state": "licensed", "email": "a@b.c", "updatesUntil": "2027-01-01"}));
    assert_eq!(serde_json::to_value(Entitlement::Trial { days_left: 3, license_problem: None }).unwrap(), serde_json::json!({"state": "trial", "daysLeft": 3}));
}

#[test]
fn an_expired_trial_refuses_with_the_given_message() {
    let expired = licenses(Snapshot::Trial { started_at: 0, problem: None });
    assert_eq!(tauri::async_runtime::block_on(expired.require_pro(MCP_LOCKED)), Err(MCP_LOCKED.to_owned()));
    let licensed = licenses(Snapshot::Licensed(claims()));
    assert_eq!(tauri::async_runtime::block_on(licensed.require_pro(MCP_LOCKED)), Ok(()));
}

#[test]
fn keys_are_read_as_payload_dot_signature_or_as_license_json() {
    assert_eq!(parse_key("  eyJwIjoxfQ.c2ln+/==\n").unwrap(), LicenseEnvelope { payload: "eyJwIjoxfQ".into(), signature: "c2ln+/==".into() });
    assert_eq!(parse_key("eyJwIjox\nfQ.c2ln\r\n+/==").unwrap(), LicenseEnvelope { payload: "eyJwIjoxfQ".into(), signature: "c2ln+/==".into() });
    assert_eq!(parse_key("\u{feff}{\"payload\":\"eyJ\",\"signature\":\"c2ln\"}").unwrap(), LicenseEnvelope { payload: "eyJ".into(), signature: "c2ln".into() });
    assert_eq!(parse_key(r#"{"payload":"eyJ","signature":"c2ln"}"#).unwrap(), LicenseEnvelope { payload: "eyJ".into(), signature: "c2ln".into() });
    for invalid in ["", "nopunkt", ".sig", "payload.", "a.b.c", "{kaputt"] {
        assert!(parse_key(invalid).is_err(), "{invalid}");
    }
}

#[test]
fn a_license_that_does_not_cover_this_build_says_why() {
    let trial = Snapshot::Trial { started_at: 0, problem: Some("Updates nur bis 2026-01-01".into()) };
    let expired = entitlement_at(&trial, 30 * DAY);
    assert_eq!(serde_json::to_value(&expired).unwrap(), serde_json::json!({"state": "expired", "licenseProblem": "Updates nur bis 2026-01-01"}));
    assert!(!expired.pro());
}
