use super::file::{self, Added};
use super::{Studio, consent, show};
use crate::studio::host::StudioHost;
use crate::studio::tools::FONT;
use crate::studio::tools::input::{flag, list, text};
use serde_json::Value;
use std::path::Path;

const NEEDS: &str = "font braucht search oder add mit dem Namen einer Familie.";
const REFUSED: &str = "Nicht geladen: Der Nutzer möchte keine Schriften von Google laden. Nimm eine aus list_fonts und frag in dieser Antwort nicht noch einmal.";
const INTERRUPTED: &str = "Der Auftrag wurde unterbrochen.";

async fn may_load(host: &StudioHost<'_>, input: &Value) -> Result<(), String> {
    if consent::read(&host.root).google_fonts {
        return Ok(());
    }
    if host.memory.fonts_refused() {
        return Err(REFUSED.into());
    }
    if let Err(error) = host.ask_first(FONT, input).await {
        host.memory.refuse_fonts();
        return Err(if error == crate::ai::agent::DECLINED { REFUSED.into() } else { error });
    }
    consent::set(&host.root, true).map(drop)
}

fn told(added: &[Added]) -> String {
    let lines = added.iter().map(|font| {
        let weights = font.weights.iter().map(u16::to_string).collect::<Vec<_>>().join(", ");
        let example = font.weights.last().copied().unwrap_or(400);
        format!("- „{}“: {weights}{}. In Code-Szenen \"{}:{example}\"", font.family, if font.italic { ", kursiv" } else { "" }, font.family)
    });
    format!("Die Schrift liegt im Projekt und gilt für Textebenen und Code-Szenen:\n{}", lines.collect::<Vec<_>>().join("\n"))
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<String, String> {
    let google = &host.studio.fonts;
    if let Some(wanted) = text(input, "search") {
        may_load(host, input).await?;
        return google.search(wanted).await;
    }
    let family = text(input, "add").ok_or(NEEDS)?;
    host.project_folder().await?;
    may_load(host, input).await?;
    let weights: Vec<u16> = list(input, "weights").iter().filter_map(Value::as_u64).filter_map(|weight| u16::try_from(weight).ok()).collect();
    let fetched = google.fetch(family, &weights, flag(input, "italic").unwrap_or(false)).await?;
    let project = host.read(|session| Ok(session.path.clone())).await?.ok_or(crate::studio::host::NOT_SAVED)?;
    let (studio, thread): (Studio, String) = (host.studio.clone(), host.turn.thread.clone());
    let kept = tauri::async_runtime::spawn_blocking(move || {
        let (name, text) = &fetched.license;
        studio.alone(&thread, || file::keep(Path::new(&project), &fetched.fonts, Some((name, text))))
    });
    let added = kept.await.map_err(|_| INTERRUPTED.to_string())??;
    host.read(|session| {
        show(session);
        Ok(())
    })
    .await?;
    Ok(told(&added))
}
