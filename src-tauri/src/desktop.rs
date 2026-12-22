use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager,
    menu::{Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopInfo {
    version: String,
    platform: &'static str,
    arch: &'static str,
    updates_configured: bool,
}

const PACKAGE_MANAGER_MARKER: &str = "managed-by-package-manager";

fn managed_by_package_manager(executable: &std::path::Path) -> bool {
    executable
        .parent()
        .is_some_and(|directory| directory.join(PACKAGE_MANAGER_MARKER).exists())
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
        }) && !std::env::current_exe()
            .is_ok_and(|path| managed_by_package_manager(&path)),
    }
}

const SPACE_RESERVE: u64 = 200 * 1024 * 1024;

fn missing_space(free: u64, download: u64, app: u64) -> Option<u64> {
    let needed = download
        .saturating_mul(2)
        .saturating_add(app)
        .saturating_add(SPACE_RESERVE);
    needed.checked_sub(free).filter(|missing| *missing > 0)
}

#[tauri::command]
pub async fn update_missing_space(download: u64) -> Option<u64> {
    tauri::async_runtime::spawn_blocking(move || {
        let app = std::env::var_os("APPIMAGE")
            .map(std::path::PathBuf::from)
            .or_else(|| std::env::current_exe().ok())?;
        let size = std::fs::metadata(&app).map_or(0, |file| file.len());
        [app.parent()?, &std::env::temp_dir()]
            .into_iter()
            .filter_map(l8engine_engine::sysinfo::disk_space)
            .filter_map(|(_, free)| missing_space(free, download, size))
            .max()
    })
    .await
    .ok()
    .flatten()
}

const ISSUE_DRAFT_PATH: &str = "/Leon-Achteresch/l8editor/issues/new";

#[tauri::command]
pub fn open_issue_draft(url: String) -> Result<(), String> {
    let parsed = tauri::Url::parse(&url).map_err(|_| "Ungültiger Issue-Link.")?;
    if parsed.scheme() != "https"
        || parsed.host_str() != Some("github.com")
        || parsed.path() != ISSUE_DRAFT_PATH
        || !parsed.username().is_empty()
        || parsed.password().is_some()
        || parsed.port().is_some()
    {
        return Err("Ungültiger Issue-Link.".into());
    }
    open_in_browser(parsed.as_str())
}

pub fn open_in_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let opened = std::process::Command::new("open")
        .arg(url)
        .status()
        .is_ok_and(|status| status.success());
    #[cfg(target_os = "windows")]
    let opened = std::process::Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", url])
        .status()
        .is_ok_and(|status| status.success());
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let opened = std::process::Command::new("xdg-open")
        .arg(url)
        .spawn()
        .map(|mut child| {
            std::thread::spawn(move || {
                let _ = child.wait();
            });
        })
        .is_ok();
    if opened {
        Ok(())
    } else {
        Err("Browser konnte nicht geöffnet werden.".into())
    }
}

pub fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let settings = MenuItemBuilder::with_id("desktop.settings", "Einstellungen …")
        .accelerator("CmdOrCtrl+,")
        .build(app)?;
    let quit = MenuItemBuilder::with_id("desktop.quit", "l8editor beenden")
        .accelerator("CmdOrCtrl+Q")
        .build(app)?;
    let application = SubmenuBuilder::new(app, "l8editor")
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

#[cfg(test)]
mod tests {
    use super::{PACKAGE_MANAGER_MARKER, SPACE_RESERVE, managed_by_package_manager, missing_space};

    #[test]
    fn an_update_needs_room_for_the_download_the_new_app_and_a_reserve() {
        assert_eq!(missing_space(SPACE_RESERVE + 250, 100, 50), None);
        assert_eq!(missing_space(SPACE_RESERVE + 249, 100, 50), Some(1));
        assert_eq!(missing_space(0, 0, 0), Some(SPACE_RESERVE));
        assert_eq!(missing_space(u64::MAX, u64::MAX, u64::MAX), None);
    }

    #[test]
    fn package_managers_switch_off_the_updater_with_a_marker_next_to_the_app() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let executable = directory.path().join("l8editor");
        assert!(!managed_by_package_manager(&executable));
        std::fs::write(directory.path().join(PACKAGE_MANAGER_MARKER), "").expect("marker");
        assert!(managed_by_package_manager(&executable));
    }
}
