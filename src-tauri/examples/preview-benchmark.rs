//! Run alongside `bun run dev`: cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark
//! Uses a separate, disposable session and the real WebView/IPC/bitmap decoder.
#[path = "../src/l8engine.rs"]
mod l8engine;
#[path = "../src/preview.rs"]
mod preview;
#[path = "../src/preview_activity.rs"]
mod preview_activity;
#[path = "../src/preview_batch.rs"]
mod preview_batch;
#[path = "../src/preview_benchmark.rs"]
mod preview_benchmark;
#[path = "../src/preview_encoding.rs"]
mod preview_encoding;
#[path = "../src/preview_pool.rs"]
mod preview_pool;
#[path = "../src/preview_reuse.rs"]
mod preview_reuse;
#[path = "../src/preview_store.rs"]
mod preview_store;
#[path = "../src/viewer.rs"]
mod viewer;

use serde_json::Value;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Manager;

#[tauri::command]
fn benchmark_result(app: tauri::AppHandle, result: Value) {
    println!("PREVIEW_WEBVIEW {result}");
    app.exit(
        if result.get("error").is_some() || result["budgetPassed"] == false {
            1
        } else {
            0
        },
    );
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
    if std::env::args().any(|arg| arg == "--profile-native") {
        preview_benchmark::profile_full_range();
        return;
    }
    let started = AtomicBool::new(false);
    let inspect = std::env::args().any(|arg| arg == "--inspect");
    let mut context = tauri::generate_context!();
    let standalone = std::env::var("L8_PREVIEW_BENCHMARK_URL").ok();
    if let Some(url) = &standalone {
        context.config_mut().build.dev_url = Some(url.parse().expect("benchmark URL"));
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            app.manage(l8engine::Engine::start().map_err(std::io::Error::other)?);
            app.manage(preview::PreviewJobs::default());
            app.manage(preview_store::PreviewStores::default());
            if inspect {
                if let Some(window) = app.get_webview_window("main") {
                    window.set_title("L8 Preview Verification")?;
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            l8engine::l8engine_call,
            l8engine::l8engine_editor_update,
            l8engine::l8engine_scrub_frame,
            preview::l8engine_preview,
            preview::l8engine_preview_cancel,
            preview_store::l8engine_preview_read_block,
            preview_store::l8engine_preview_release,
            benchmark_result,
            benchmark_baseline,
            benchmark_progress,
            benchmark_background,
            benchmark_foreground
        ])
        .on_page_load(move |window, payload| {
            if !inspect
                && standalone.is_none()
                && payload.event() == tauri::webview::PageLoadEvent::Finished
                && !started.swap(true, Ordering::Relaxed)
            {
                window
                    .eval(include_str!("../../scripts/benchmark-preview.mjs"))
                    .expect("start WebView benchmark");
            }
        })
        .build(context)
        .expect("build preview benchmark")
        .run(|app, event| preview_store::cleanup_on_exit(app, &event));
}
