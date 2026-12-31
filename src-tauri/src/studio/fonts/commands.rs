use super::file::Added;
use crate::l8engine::Engine;
use crate::studio::Studio;
use crate::studio::commands::work;
use crate::studio::consent::{self, Consents, Topic};
use crate::studio::host::read;
use crate::studio::names::same_file;
use crate::studio::{threads, versions};
use std::path::Path;
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn studio_fonts_add(app: AppHandle, studio: State<'_, Studio>, engine: State<'_, Engine>, thread: String, files: Vec<String>) -> Result<Vec<Added>, String> {
    let key = thread.clone();
    let (project, added) = work(&app, &studio, &key, move |root| {
        let project = threads::meta(root, &thread)?.project.ok_or(versions::NO_PROJECT)?;
        if !Path::new(&project).parent().is_some_and(Path::is_dir) {
            return Err(versions::FOLDER_GONE.into());
        }
        let added = super::import(Path::new(&project), &files)?;
        Ok((project, added))
    })
    .await?;
    let shown = read(&engine, move |session| {
        let is_open = session.path.as_deref().is_some_and(|open| same_file(open, &project));
        if is_open {
            super::show(session);
        }
        Ok(is_open)
    });
    if shown.await? {
        let _ = crate::agent_tools::notify_changed(&app);
    }
    Ok(added)
}

#[tauri::command]
pub async fn studio_font_consent(app: AppHandle, studio: State<'_, Studio>) -> Result<Consents, String> {
    work(&app, &studio, consent::KEY, |root| Ok(consent::read(root))).await
}

#[tauri::command]
pub async fn studio_font_consent_set(app: AppHandle, studio: State<'_, Studio>, google_fonts: bool) -> Result<Consents, String> {
    work(&app, &studio, consent::KEY, move |root| consent::set(root, Topic::GoogleFonts, google_fonts)).await
}
