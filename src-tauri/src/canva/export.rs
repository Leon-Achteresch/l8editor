use std::io::Write;
use tauri::Manager;

#[tauri::command]
pub fn canva_save_export(
    app: tauri::AppHandle,
    bytes: Vec<u8>,
    extension: String,
) -> Result<String, String> {
    if !matches!(extension.as_str(), "png" | "mp4" | "pdf")
        || bytes.is_empty()
        || bytes.len() > 100 * 1024 * 1024
    {
        return Err("Ungültiger Canva-Export (maximal 100 MB).".into());
    }
    // Persistent app data: project media must survive application restarts.
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|_| "Medienordner nicht verfügbar.")?
        .join("canva");
    std::fs::create_dir_all(&directory)
        .map_err(|_| "Medienordner konnte nicht erstellt werden.")?;
    let mut file = tempfile::Builder::new()
        .prefix("canva-")
        .suffix(&format!(".{extension}"))
        .tempfile_in(directory)
        .map_err(|_| "Export konnte nicht gespeichert werden.")?;
    file.write_all(&bytes)
        .map_err(|_| "Export konnte nicht geschrieben werden.")?;
    let (_, path) = file
        .keep()
        .map_err(|_| "Export konnte nicht erhalten werden.")?;
    Ok(path.to_string_lossy().into_owned())
}
