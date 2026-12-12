use crate::l8engine::Engine;
use crate::license::{Licenses, VARIANTS_LOCKED};
use serde_json::Value;

#[tauri::command]
pub async fn variants_queue(
    app: tauri::AppHandle,
    engine: tauri::State<'_, Engine>,
    licenses: tauri::State<'_, Licenses>,
    params: Value,
) -> Result<Value, String> {
    licenses.require_pro(VARIANTS_LOCKED).await?;
    let engine = engine.inner().clone();
    let result = tauri::async_runtime::spawn_blocking(move || engine.call("variants.queue".into(), params))
        .await
        .map_err(|e| format!("Engine-Auftrag fehlgeschlagen: {e}"))??;
    crate::agent_tools::notify_changed(&app).map_err(|e| e.to_string())?;
    Ok(result)
}

#[cfg(test)]
#[path = "variants_tests.rs"]
mod tests;
