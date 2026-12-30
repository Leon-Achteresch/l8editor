use super::files::{new_id, read_json, valid_id, write_json};
use super::types::Style;
use std::path::{Path, PathBuf};

pub const KEY: &str = "styles";
const FOLDER: &str = "styles";
const BUILTIN: &str = include_str!("builtin-styles.json");
const MAX_NAME: usize = 60;
const MAX_DESCRIPTION: usize = 300;
const MAX_INSTRUCTIONS: usize = 6_000;
const MAX_IMAGE_CHARS: usize = 600_000;
const IMAGE_START: &str = "data:image/";
const NO_NAME: &str = "Der Stil braucht einen Namen.";
const NO_INSTRUCTIONS: &str = "Der Stil braucht eine Beschreibung des Looks.";
const TOO_LONG: &str = "Der Stil ist zu lang. Höchstens 6000 Zeichen.";
const FIXED: &str = "Mitgelieferte Stile lassen sich nicht löschen.";

fn file_of(root: &Path, id: &str) -> Result<PathBuf, String> {
    Ok(root.join(FOLDER).join(format!("{}.json", valid_id(id)?)))
}

pub fn builtin() -> Vec<Style> {
    let styles: Vec<Style> = serde_json::from_str(BUILTIN).unwrap_or_default();
    styles.into_iter().map(|style| Style { builtin: true, ..style }).collect()
}

fn own(root: &Path) -> Vec<Style> {
    let entries = std::fs::read_dir(root.join(FOLDER)).into_iter().flatten().flatten();
    let mut styles: Vec<Style> = entries
        .filter_map(|entry| {
            let id = entry.file_name().to_string_lossy().strip_suffix(".json").filter(|id| valid_id(id).is_ok())?.to_string();
            let style: Style = read_json(&entry.path()).ok()?.ready()?;
            Some(Style { id, builtin: false, ..style })
        })
        .collect();
    styles.sort_by_key(|style| style.name.to_lowercase());
    styles
}

pub fn list(root: &Path) -> Vec<Style> {
    builtin().into_iter().chain(own(root)).collect()
}

fn cut(text: &str, most: usize) -> String {
    text.trim().chars().take(most).collect()
}

pub fn save(root: &Path, style: Style) -> Result<Style, String> {
    let kept = |id: &str| valid_id(id).is_ok() && !builtin().iter().any(|style| style.id == id);
    let style = Style {
        id: if kept(&style.id) { style.id } else { new_id()? },
        name: cut(&style.name, MAX_NAME),
        description: cut(&style.description, MAX_DESCRIPTION),
        instructions: style.instructions.trim().to_string(),
        builtin: false,
        image: style.image.filter(|image| image.starts_with(IMAGE_START) && image.len() <= MAX_IMAGE_CHARS),
    };
    if style.name.is_empty() {
        return Err(NO_NAME.into());
    }
    if style.instructions.is_empty() {
        return Err(NO_INSTRUCTIONS.into());
    }
    if style.instructions.chars().count() > MAX_INSTRUCTIONS {
        return Err(TOO_LONG.into());
    }
    write_json(&file_of(root, &style.id)?, &style)?;
    Ok(style)
}

pub fn delete(root: &Path, id: &str) -> Result<(), String> {
    if builtin().iter().any(|style| style.id == id) {
        return Err(FIXED.into());
    }
    match std::fs::remove_file(file_of(root, id)?) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(super::files::explain("Der Stil wurde nicht gelöscht", &error)),
        _ => Ok(()),
    }
}

#[cfg(test)]
#[path = "styles_tests.rs"]
mod tests;
