//! Run alongside `bun run dev`: cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark
//! Uses a separate, disposable session and the real WebView/IPC/bitmap decoder.
#[path = "../src/l8engine.rs"]
mod l8engine;
#[path = "../src/preview.rs"]
mod preview;
#[path = "../src/preview_batch.rs"]
mod preview_batch;
#[path = "../src/preview_reuse.rs"]
mod preview_reuse;
#[path = "../src/viewer.rs"]
mod viewer;

use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Manager;

#[tauri::command]
fn benchmark_result(app: tauri::AppHandle, result: Value) {
    println!("PREVIEW_WEBVIEW {result}");
    app.exit(if result.get("error").is_some() { 1 } else { 0 });
}

#[tauri::command]
fn benchmark_baseline() -> bool {
    std::env::args().any(|arg| arg == "--baseline")
}

#[tauri::command]
fn benchmark_progress(result: Value) {
    println!("PREVIEW_CASE {result}");
}

#[tauri::command]
fn benchmark_background(window: tauri::WebviewWindow) -> Result<(), String> {
    window.hide().map_err(|error| error.to_string())
}

#[tauri::command]
fn benchmark_foreground(window: tauri::WebviewWindow) -> Result<bool, String> {
    let was_hidden = !window.is_visible().map_err(|error| error.to_string())?;
    window.show().map_err(|error| error.to_string())?;
    Ok(was_hidden)
}

fn main() {
    let started = AtomicBool::new(false);
    let inspect = std::env::args().any(|arg| arg == "--inspect");
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            app.manage(l8engine::Engine::start().map_err(std::io::Error::other)?);
            app.manage(preview::PreviewJobs::default());
            if inspect {
                if let Some(window) = app.get_webview_window("main") {
                    window.set_title("L8 Preview Verification")?;
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            l8engine::l8engine_call,
            preview::l8engine_preview,
            preview::l8engine_preview_cancel,
            benchmark_result,
            benchmark_baseline,
            benchmark_progress,
            benchmark_background,
            benchmark_foreground
        ])
        .on_page_load(move |window, payload| {
            if !inspect
                && payload.event() == tauri::webview::PageLoadEvent::Finished
                && !started.swap(true, Ordering::Relaxed)
            {
                window
                    .eval(include_str!("../../scripts/benchmark-preview.mjs"))
                    .expect("start WebView benchmark");
            }
        })
        .run(tauri::generate_context!())
        .expect("run preview benchmark");
}
