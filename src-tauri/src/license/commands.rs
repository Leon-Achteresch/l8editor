use super::entitlement::{Entitlement, Licenses, parse_key};
use super::activation::{ACTIVATION_URL, exchange_purchase_key, is_purchase_key};
use super::verify::build_sells_pro;
use super::{LicenseStatus, save_license, verify_current_build_license};
use std::io::Read;

pub const PURCHASE_URL: &str = "https://l8editor.app/pro";
const MAX_LICENSE_FILE_BYTES: u64 = 16 * 1024;
const SELF_BUILT: &str = "Dieser Eigenbau hat alle Funktionen und braucht keine Lizenz.";

#[tauri::command]
pub async fn license_status(licenses: tauri::State<'_, Licenses>) -> Result<Entitlement, String> {
    licenses.entitlement().await
}

#[tauri::command]
pub async fn license_activate(licenses: tauri::State<'_, Licenses>, key: String) -> Result<Entitlement, String> {
    activate(&licenses, &key).await
}

#[tauri::command]
pub async fn license_import(licenses: tauri::State<'_, Licenses>, path: String) -> Result<Entitlement, String> {
    let text = read_license_file(&path)?;
    activate(&licenses, &text).await
}

#[tauri::command]
pub fn license_open_purchase() -> Result<(), String> {
    crate::desktop::open_in_browser(PURCHASE_URL)
}

async fn activate(licenses: &Licenses, text: &str) -> Result<Entitlement, String> {
    let envelope = match parse_key(text) {
        Ok(envelope) => envelope,
        Err(_) if is_purchase_key(text) => {
            if !build_sells_pro() {
                return Err(SELF_BUILT.into());
            }
            exchange_purchase_key(ACTIVATION_URL, text).await?
        }
        Err(error) => return Err(error),
    };
    match verify_current_build_license(&envelope)? {
        LicenseStatus::UnlicensedBuild => Err(SELF_BUILT.into()),
        LicenseStatus::Licensed(claims) => {
            save_license(&envelope).await?;
            licenses.remember(claims).await;
            licenses.entitlement().await
        }
    }
}

fn read_license_file(path: &str) -> Result<String, String> {
    let file = std::fs::File::open(path).map_err(|_| "Die Lizenzdatei lässt sich nicht öffnen.".to_owned())?;
    let mut bytes = Vec::new();
    file.take(MAX_LICENSE_FILE_BYTES + 1).read_to_end(&mut bytes).map_err(|_| "Die Lizenzdatei lässt sich nicht lesen.".to_owned())?;
    if bytes.len() as u64 > MAX_LICENSE_FILE_BYTES {
        return Err("Die Lizenzdatei ist zu groß.".into());
    }
    String::from_utf8(bytes).map_err(|_| "Die Lizenzdatei ist ungültig.".to_owned())
}
