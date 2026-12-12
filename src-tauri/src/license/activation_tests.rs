use super::*;
use crate::ai::profiles::Protocol;
use crate::ai::test_server::{body_of, serve};

#[test]
fn only_plain_keys_count_as_purchase_keys() {
    assert!(is_purchase_key(" L8EDITOR-2F9A-77C1_x "));
    assert!(is_purchase_key("\u{feff}L8EDITOR-2F9A"));
    assert!(!is_purchase_key(""));
    assert!(!is_purchase_key("payload.signature"));
    assert!(!is_purchase_key("{\"payload\":\"a\"}"));
    assert!(!is_purchase_key(&"a".repeat(201)));
}

#[tokio::test]
async fn a_valid_purchase_key_returns_the_signed_license() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", "application/json", r#"{"payload":"cGF5","signature":"c2ln"}"#, false);
    let license = exchange_purchase_key(&served.endpoint.base_url, " KEY-1 ").await.unwrap();
    assert_eq!(license, LicenseEnvelope { payload: "cGF5".into(), signature: "c2ln".into() });
    assert_eq!(body_of(&served.request.recv().unwrap()), serde_json::json!({ "key": "KEY-1" }));
}

#[tokio::test]
async fn a_rejected_key_shows_the_reason_from_the_website() {
    let served = serve(Protocol::OpenAiCompatible, "403 Forbidden", "application/json", r#"{"error":"Dieser Kauf wurde erstattet."}"#, false);
    let error = exchange_purchase_key(&served.endpoint.base_url, "KEY-1").await.unwrap_err();
    assert_eq!(error, "Dieser Kauf wurde erstattet.");
}

#[tokio::test]
async fn a_malformed_answer_is_reported() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", "application/json", r#"{"license":true}"#, false);
    assert_eq!(exchange_purchase_key(&served.endpoint.base_url, "KEY-1").await.unwrap_err(), INVALID_ANSWER);
}

#[tokio::test]
async fn a_failing_website_points_to_the_license_file() {
    let served = serve(Protocol::OpenAiCompatible, "504 Gateway Timeout", "text/html", "<html>timeout</html>", false);
    assert_eq!(exchange_purchase_key(&served.endpoint.base_url, "KEY-1").await.unwrap_err(), OFFLINE);
}

#[tokio::test]
async fn an_unreachable_website_points_to_the_license_file() {
    let error = exchange_purchase_key("http://127.0.0.1:9/api/license", "KEY-1").await.unwrap_err();
    assert_eq!(error, OFFLINE);
}
