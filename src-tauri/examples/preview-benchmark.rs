#[path = "../src/addon_preview.rs"]
mod addon_preview;
#[path = "../src/agent_tools.rs"]
mod agent_tools;
#[path = "../src/agent_wait.rs"]
mod agent_wait;
#[path = "../src/ai"]
mod ai {
    pub mod answer_undo;
}
#[path = "../src/desktop.rs"]
mod desktop;
#[path = "../src/drag_layers.rs"]
mod drag_layers;
#[path = "../src/frame_keys.rs"]
mod frame_keys;
#[path = "../src/frame_store.rs"]
mod frame_store;
#[path = "../src/l8engine.rs"]
mod l8engine;
#[path = "../src/playback_priority.rs"]
mod playback_priority;
#[path = "../src/preferences.rs"]
mod preferences;
#[path = "../src/preview.rs"]
mod preview;
#[path = "../src/preview_activity.rs"]
mod preview_activity;
#[path = "../src/preview_pool.rs"]
mod preview_pool;
#[path = "../src/preview_queue.rs"]
mod preview_queue;
#[path = "../src/preview_shared.rs"]
mod preview_shared;
#[path = "../src/system_limits.rs"]
mod system_limits;
#[path = "../src/undo_run.rs"]
mod undo_run;
#[path = "../src/viewer.rs"]
mod viewer;

mod collab {
    pub const GUEST_ONLY_LOOKS: &str = "Gäste sehen nur zu.";

    pub mod guest {
        pub enum Guest {}
    }

    pub mod route {
        use super::guest::Guest;
        use crate::l8engine::Engine;
        use serde_json::Value;

        pub fn call(_: &Engine, guest: &Guest, _: String, _: Value, _: impl FnOnce(String, Value) -> Result<Value, String>) -> Result<Value, String> {
            match *guest {}
        }
    }
}

mod feedback {
    pub const REPOSITORY: &str = "Leon-Achteresch/l8editor";

    pub mod browser {
        pub fn open(url: &str) -> Result<(), String> {
            crate::desktop::open_in_browser(url)
        }
    }
}

use serde_json::Value;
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
    let inspect = std::env::args().any(|arg| arg == "--inspect");
    let native_shell = std::env::args().any(|arg| arg == "--native-shell");
    let mut context = tauri::generate_context!();
    if let Ok(url) = std::env::var("L8_PREVIEW_BENCHMARK_URL") {
        context.config_mut().build.dev_url = Some(url.parse().expect("benchmark URL"));
    }
    for window in &mut context.config_mut().app.windows {
        window.create = true;
    }
    if std::env::args().any(|arg| arg == "--responsive") {
        // Exercise responsive layouts below the production desktop minimum.
        for window in &mut context.config_mut().app.windows {
            window.min_width = Some(400.0);
            window.min_height = Some(400.0);
        }
    }
    if native_shell {
        for window in &mut context.config_mut().app.windows {
            window.background_throttling =
                Some(tauri::utils::config::BackgroundThrottlingPolicy::Disabled);
        }
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .setup(move |app| {
            app.manage(l8engine::Engine::start().map_err(std::io::Error::other)?);
            app.manage(addon_preview::AddonPreviews::default());
            app.manage(preview::Previews::default());
            app.manage(std::sync::Arc::<preview_shared::SharedFrames>::default());
            if native_shell {
                app.set_menu(desktop::menu(app.handle())?)?;
                desktop::show_main_window(app.handle());
            }
            if inspect {
                if let Some(window) = app.get_webview_window("main") {
                    window.set_title("L8 Preview Verification")?;
                }
            }
            Ok(())
        })
        .on_menu_event(|app, event| desktop::emit_action(app, event.id().as_ref()))
        .invoke_handler(tauri::generate_handler![
            addon_preview::l8engine_addon_preview,
            addon_preview::l8engine_addon_preview_stop,
            desktop::desktop_info,
            l8engine::l8engine_call,
            l8engine::l8engine_cancel_tracking,
            l8engine::l8engine_editor_update,
            l8engine::l8engine_scrub_frame,
            l8engine::l8engine_live_preview,
            drag_layers::l8engine_drag_layers,
            playback_priority::l8engine_playback_priority,
            preview::l8engine_preview,
            preview::l8engine_preview_audio,
            preview::l8engine_preview_cached,
            preview::l8engine_preview_cancel,
            preview::l8engine_preview_frame,
            preview_shared::l8engine_preview_share,
            benchmark_result,
            benchmark_progress,
            benchmark_background,
            benchmark_foreground
        ])
        .build(context)
        .expect("build preview benchmark")
        .run(|app, event| preview::cleanup_on_exit(app, &event));
}
