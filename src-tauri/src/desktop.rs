use serde::Serialize;
use tauri::{
    menu::{Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    AppHandle, Emitter, Manager,
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopInfo {
    version: String,
    platform: &'static str,
    arch: &'static str,
    updates_configured: bool,
}

#[tauri::command]
pub fn desktop_info(app: AppHandle) -> DesktopInfo {
    DesktopInfo {
        version: app.package_info().version.to_string(),
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        updates_configured: app.config().plugins.0.get("updater").is_some_and(|config| {
            config
                .get("pubkey")
                .and_then(serde_json::Value::as_str)
                .is_some_and(|key| !key.is_empty())
                && config
                    .get("endpoints")
                    .and_then(serde_json::Value::as_array)
                    .is_some_and(|endpoints| !endpoints.is_empty())
        }),
    }
}

pub fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let settings = MenuItemBuilder::with_id("desktop.settings", "Einstellungen …")
        .accelerator("CmdOrCtrl+,")
        .build(app)?;
    let quit = MenuItemBuilder::with_id("desktop.quit", "L8 Editor beenden")
        .accelerator("CmdOrCtrl+Q")
        .build(app)?;
    let application = SubmenuBuilder::new(app, "L8 Editor")
        .item(&settings)
        .text("desktop.updates", "Nach Updates suchen …")
        .separator();
    #[cfg(target_os = "macos")]
    let application = application.hide().hide_others().show_all().separator();
    let application = application.item(&quit).build()?;
    let file = SubmenuBuilder::new(app, "Datei")
        .text("file.open", "Projekt öffnen …")
        .text("file.save", "Speichern")
        .text("file.saveAs", "Speichern unter …")
        .separator()
        .text("file.import", "Medien importieren …")
        .build()?;
    let edit = SubmenuBuilder::new(app, "Bearbeiten")
        .text("edit.undo", "Rückgängig")
        .text("edit.redo", "Wiederholen")
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;
    let window = SubmenuBuilder::new(app, "Fenster")
        .minimize()
        .maximize()
        .build()?;
    MenuBuilder::new(app)
        .items(&[&application, &file, &edit, &window])
        .build()
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn emit_action(app: &AppHandle, action: &str) {
    if let Err(error) = app.emit_to("main", "desktop:action", action) {
        eprintln!("Desktop action could not be delivered: {error}");
    }
}
