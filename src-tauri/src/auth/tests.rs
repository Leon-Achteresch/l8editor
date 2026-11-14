use super::client::{safe_error, session_cookie, validate_config};
use super::types::AuthConfig;
fn config() -> AuthConfig {
    AuthConfig {
        project_id: "l8editor".into(),
        endpoint: "https://fra.cloud.appwrite.io/v1".into(),
        convex_site: "https://wandering-weasel-482.eu-west-1.convex.site".into(),
    }
}
#[test]
fn credentials_can_only_be_sent_to_configured_cloud_services() {
    assert!(validate_config(&config()).is_ok());
    for url in [
        "http://fra.cloud.appwrite.io/v1",
        "https://cloud.appwrite.io.evil.example/v1",
        "https://evil@fra.cloud.appwrite.io/v1",
        "https://fra.cloud.appwrite.io/v1?key=secret",
    ] {
        assert!(
            validate_config(&AuthConfig {
                endpoint: url.into(),
                ..config()
            })
            .is_err()
        );
    }
    assert!(
        validate_config(&AuthConfig {
            convex_site: "https://evil.example".into(),
            ..config()
        })
        .is_err()
    );
}
#[test]
fn server_error_details_never_escape_the_native_boundary() {
    assert_eq!(safe_error(401, "user_invalid_token"), "AUTH_CODE");
    assert_eq!(
        safe_error(401, "unknown sensitive response"),
        "AUTH_EXPIRED"
    );
    assert_eq!(safe_error(403, "user_access_denied"), "AUTH_ACCESS");
    assert_eq!(safe_error(429, "private response"), "AUTH_RATE_LIMIT");
    assert_eq!(safe_error(500, "internal details"), "AUTH_NETWORK");
}
#[test]
fn extracts_only_the_current_project_session_cookie() {
    use reqwest::header::{HeaderMap, HeaderValue, SET_COOKIE};
    let mut headers = HeaderMap::new();
    headers.append(
        SET_COOKIE,
        HeaderValue::from_static("a_session_other=foreign; Secure"),
    );
    headers.append(
        SET_COOKIE,
        HeaderValue::from_static("a_session_l8editor=session-secret; Secure; HttpOnly; Path=/"),
    );
    assert_eq!(
        session_cookie(&headers, "l8editor").unwrap(),
        "session-secret"
    );
    assert!(session_cookie(&headers, "missing").is_err());
}

fn read_request(socket: &mut impl std::io::Read) {
    let mut request = Vec::new();
    let mut chunk = [0_u8; 4096];
    loop {
        let read = socket.read(&mut chunk).unwrap();
        assert!(read > 0, "request ended early");
        request.extend_from_slice(&chunk[..read]);
        let Some(end) = request.windows(4).position(|window| window == b"\r\n\r\n") else {
            continue;
        };
        let headers = String::from_utf8_lossy(&request[..end]).to_ascii_lowercase();
        let length = headers
            .lines()
            .find_map(|line| line.strip_prefix("content-length:"))
            .map_or(0, |value| value.trim().parse::<usize>().unwrap());
        if request.len() >= end + 4 + length {
            return;
        }
    }
}

fn service(
    responses: Vec<(u16, serde_json::Value, bool)>,
) -> (String, std::thread::JoinHandle<()>) {
    use std::io::Write;
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    let handle = std::thread::spawn(move || {
        for (status, body, cookie) in responses {
            let (mut socket, _) = listener.accept().unwrap();
            socket
                .set_read_timeout(Some(std::time::Duration::from_secs(3)))
                .unwrap();
            read_request(&mut socket);
            let text = body.to_string();
            let cookie = if cookie {
                "Set-Cookie: a_session_l8editor=secret; Secure; HttpOnly\r\n"
            } else {
                ""
            };
            write!(socket, "HTTP/1.1 {status} OK\r\nContent-Type: application/json\r\n{cookie}Content-Length: {}\r\nConnection: close\r\n\r\n{text}", text.len()).unwrap();
        }
    });
    (format!("http://{address}"), handle)
}
#[test]
fn email_code_session_and_backend_refresh_keep_the_same_account() {
    use serde_json::json;
    let user = json!({"$id":"alice", "email":"alice@example.com", "emailVerification":true, "status":true, "name":"Alice"});
    let (endpoint, server) = service(vec![
        (
            200,
            json!({"userId":"alice", "expire":"2030-01-01T00:00:00.000Z", "phrase":"calm river"}),
            false,
        ),
        (201, json!({"userId":"alice"}), true),
        (200, user, false),
        (201, json!({"jwt":"appwrite-jwt"}), false),
        (
            200,
            json!({"token":"convex-jwt", "userId":"alice", "expiresAt":super::client::now()+300}),
            false,
        ),
        (204, json!({}), false),
    ]);
    let config = AuthConfig {
        endpoint: endpoint.clone(),
        convex_site: endpoint,
        ..config()
    };
    tauri::async_runtime::block_on(async {
        let http = super::client::new_client().unwrap();
        let challenge = super::client::request_code(&http, &config, "alice@example.com")
            .await
            .unwrap();
        let session = super::client::sign_in(&http, &config, &challenge.user_id, "123456")
            .await
            .unwrap();
        assert!(session.profile.email_verified);
        assert_eq!(session.profile.subject, "appwrite:l8editor:alice");
        assert_eq!(session.cookie, "secret");
        let token = super::client::backend_token(&http, &config, &session)
            .await
            .unwrap();
        assert_eq!(token.token, "convex-jwt");
        super::client::sign_out(&http, &config, &session)
            .await
            .unwrap();
    });
    server.join().unwrap();
}
#[test]
fn revoked_sessions_and_invalid_codes_never_return_an_account() {
    use serde_json::json;
    let (endpoint, server) = service(vec![(401, json!({"type":"user_invalid_token"}), false)]);
    let config = AuthConfig {
        endpoint,
        ..config()
    };
    let result = tauri::async_runtime::block_on(async {
        super::client::sign_in(
            &super::client::new_client().unwrap(),
            &config,
            "alice",
            "654321",
        )
        .await
    });
    assert_eq!(result.err().as_deref(), Some("AUTH_CODE"));
    server.join().unwrap();
}

#[test]
fn rejects_changed_disabled_or_unverified_accounts_after_code_confirmation() {
    use serde_json::json;
    for user in [
        json!({"$id":"bob", "email":"alice@example.com", "emailVerification":true, "status":true, "name":"Alice"}),
        json!({"$id":"alice", "email":"alice@example.com", "emailVerification":false, "status":true, "name":"Alice"}),
        json!({"$id":"alice", "email":"alice@example.com", "emailVerification":true, "status":false, "name":"Alice"}),
    ] {
        let (endpoint, server) = service(vec![
            (201, json!({"userId":"alice"}), true),
            (200, user, false),
        ]);
        let config = AuthConfig {
            endpoint,
            ..config()
        };
        let result = tauri::async_runtime::block_on(async {
            super::client::sign_in(
                &super::client::new_client().unwrap(),
                &config,
                "alice",
                "123456",
            )
            .await
        });
        assert_eq!(result.err().as_deref(), Some("AUTH_EXPIRED"));
        server.join().unwrap();
    }
}
#[test]
fn refuses_backend_tokens_for_another_account_or_with_an_unbounded_lifetime() {
    use serde_json::json;
    for (user_id, expires_at) in [
        ("bob", super::client::now() + 300),
        ("alice", 0),
        ("alice", super::client::now() + 3600),
    ] {
        let (endpoint, server) = service(vec![
            (201, json!({"jwt":"provider-token"}), false),
            (
                200,
                json!({"token":"backend-token", "userId":user_id, "expiresAt":expires_at}),
                false,
            ),
        ]);
        let config = AuthConfig {
            endpoint: endpoint.clone(),
            convex_site: endpoint,
            ..config()
        };
        let session = super::types::StoredSession {
            cookie: "secret".into(),
            profile: super::types::AuthProfile {
                id: "alice".into(),
                subject: "appwrite:l8editor:alice".into(),
                email: "alice@example.com".into(),
                email_verified: true,
                name: None,
                image_url: None,
            },
        };
        let result = tauri::async_runtime::block_on(async {
            super::client::backend_token(&super::client::new_client().unwrap(), &config, &session)
                .await
        });
        assert_eq!(result.err().as_deref(), Some("AUTH_EXPIRED"));
        server.join().unwrap();
    }
}
