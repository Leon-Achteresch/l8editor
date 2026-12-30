use super::job::Stage;
use crate::studio::Studio;
use l8engine_automation::base64;
use sha2::{Digest, Sha256};
use tauri::http::{Method, Request, Response, StatusCode, header};
use tauri::{Manager, Runtime, UriSchemeContext, UriSchemeResponder};

pub const SCHEME: &str = "l8scene";
#[cfg(any(windows, target_os = "android"))]
const BASE: &str = "http://l8scene.localhost";
#[cfg(not(any(windows, target_os = "android")))]
const BASE: &str = "l8scene://localhost";
#[cfg(any(windows, target_os = "android"))]
const SOURCE: &str = BASE;
#[cfg(not(any(windows, target_os = "android")))]
const SOURCE: &str = "l8scene:";
const BOOT: &str = include_str!("boot.js");
const HTML: &str = "text/html; charset=utf-8";
const PLAIN: &str = "text/plain; charset=utf-8";
const CLOSED: &str = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox";

pub fn address(token: &str, group: &str, index: usize) -> String {
    format!("{BASE}/{token}/{group}/{index}")
}

fn boot() -> String {
    BOOT.replace("\r\n", "\n")
}

pub fn policy() -> String {
    let script = base64::encode(&Sha256::digest(boot().as_bytes()));
    let own = format!("{SOURCE} data: blob:");
    format!(
        "default-src 'none'; script-src 'sha256-{script}' 'unsafe-eval'; style-src 'unsafe-inline'; connect-src {own}; img-src {own}; font-src {own}; media-src {own}; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; webrtc 'block'; sandbox allow-scripts"
    )
}

fn page() -> String {
    let boot = boot();
    format!("<!doctype html><html lang=\"de\"><head><meta charset=\"utf-8\"><title>Szene</title><style>html,body{{margin:0;overflow:hidden;background:transparent}}</style></head><body><script>{boot}</script></body></html>")
}

fn respond(status: StatusCode, mime: &str, policy: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    let response = Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, mime)
        .header(header::CONTENT_SECURITY_POLICY, policy)
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header("cross-origin-resource-policy", "cross-origin")
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::REFERRER_POLICY, "no-referrer")
        .header(header::X_DNS_PREFETCH_CONTROL, "off")
        .body(body);
    response.unwrap_or_default()
}

fn query(request: &Request<Vec<u8>>) -> (f64, Option<u32>) {
    let pairs = request.uri().query().unwrap_or_default().split('&').filter_map(|pair| pair.split_once('='));
    let (mut time, mut width) = (0.0, None);
    for (key, value) in pairs {
        match key {
            "t" => time = value.parse().ok().filter(|time: &f64| time.is_finite() && *time >= 0.0).unwrap_or(0.0),
            "w" => width = value.parse::<f64>().ok().filter(|width| *width >= 1.0).map(|width| width.round() as u32),
            _ => {}
        }
    }
    (time, width)
}

pub fn answer(stage: &Stage, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let missing = || respond(StatusCode::NOT_FOUND, PLAIN, CLOSED, b"404".to_vec());
    if request.method() != Method::GET {
        return missing();
    }
    let path = request.uri().path();
    if path.is_empty() || path == "/" {
        return respond(StatusCode::OK, HTML, &policy(), page().into_bytes());
    }
    let mut parts = path.strip_prefix('/').unwrap_or_default().split('/');
    let (Some(token), Some(group), Some(index), None) = (parts.next(), parts.next(), parts.next(), parts.next()) else { return missing() };
    let Some(job) = stage.by_token(token) else { return missing() };
    let served = job.assets.serve(group, index, query(request), &job.cancel);
    job.alive();
    match served {
        Some(served) if !job.is_cancelled() => respond(StatusCode::OK, served.mime, CLOSED, served.bytes),
        _ => missing(),
    }
}

pub fn serve<R: Runtime>(context: UriSchemeContext<'_, R>, request: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let app = context.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let stage = app.try_state::<Studio>().map(|studio| studio.stage.clone()).unwrap_or_default();
        responder.respond(answer(&stage, &request));
    });
}
