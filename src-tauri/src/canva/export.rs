use std::io::Write;
use std::time::Duration;
use tauri::Manager;

const MAX_EXPORT_BYTES: usize = 100 * 1024 * 1024;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const READ_TIMEOUT: Duration = Duration::from_secs(120);
const MAX_REDIRECTS: usize = 5;
const EXPORT_HOST: &str = "canva.com";
const INVALID_URL: &str = "Ungültige Download-Adresse für den Canva-Export.";
const TOO_LARGE: &str = "Der Export überschreitet das Importlimit von 100 MB.";

pub fn export_url(url: &str) -> Result<reqwest::Url, String> {
    let url = reqwest::Url::parse(url).map_err(|_| INVALID_URL)?;
    let host = url.host_str().unwrap_or_default();
    let canva = host == EXPORT_HOST || host.ends_with(&format!(".{EXPORT_HOST}"));
    if url.scheme() != "https" || !canva || url.port().is_some() {
        return Err(INVALID_URL.into());
    }
    Ok(url)
}

async fn download(url: reqwest::Url) -> Result<Vec<u8>, String> {
    let client = reqwest::Client::builder()
        .connect_timeout(CONNECT_TIMEOUT)
        .read_timeout(READ_TIMEOUT)
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() < MAX_REDIRECTS && export_url(attempt.url().as_str()).is_ok() {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()
        .map_err(|_| "Download konnte nicht starten.")?;
    let mut response = client
        .get(url)
        .send()
        .await
        .map_err(|_| "Canva-Export konnte nicht geladen werden.")?;
    if !response.status().is_success() {
        return Err("Canva-Export konnte nicht geladen werden.".into());
    }
    if response.content_length().is_some_and(|length| length > MAX_EXPORT_BYTES as u64) {
        return Err(TOO_LARGE.into());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "Download des Canva-Exports wurde unterbrochen.")?
    {
        if bytes.len() + chunk.len() > MAX_EXPORT_BYTES {
            return Err(TOO_LARGE.into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

#[tauri::command]
pub async fn canva_save_export(
    app: tauri::AppHandle,
    url: String,
    extension: String,
) -> Result<String, String> {
    if !matches!(extension.as_str(), "png" | "mp4" | "pdf") {
        return Err("Ungültiges Exportformat.".into());
    }
    let bytes = download(export_url(&url)?).await?;
    if bytes.is_empty() {
        return Err("Der Canva-Export ist leer.".into());
    }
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

#[cfg(test)]
mod tests {
    use super::export_url;

    #[test]
    fn only_https_downloads_from_canva_are_accepted() {
        assert!(export_url("https://export-download.canva.com/abc/design.png?X-Amz-Signature=1").is_ok());
        assert!(export_url("https://canva.com/file.mp4").is_ok());
        for url in [
            "http://export-download.canva.com/design.png",
            "https://export-download.canva.com.evil.example/design.png",
            "https://evilcanva.com/design.png",
            "https://export-download.canva.com:8443/design.png",
            "file:///etc/passwd",
            "kein url",
        ] {
            assert!(export_url(url).is_err(), "{url}");
        }
    }
}
