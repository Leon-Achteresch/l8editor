//! Read-only suggestions for the first output module. This command neither changes queue
//! templates nor grants replacement consent. Applying a plan needs a separate atomic contract.
use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};

use l8engine_project::ItemId;
use l8engine_project::render_queue::{RenderQueueItem, sequence_parts};
use serde_json::{Value, json};

use super::{CommandSpec, bad};
use crate::{Result, Session, query};

const COMMAND: &str = "renderQueue.previewProjectFolders";
const MAX_ITEMS: usize = 100;
const MAX_DEPTH: usize = 64;
const MAX_OUTPUTS: usize = 512;

fn invalid(reason: impl Into<String>) -> crate::EngineError {
    bad(COMMAND, reason)
}

/// Portable literal segments only. Do not sanitize: two different folder names must never
/// silently become the same output folder, or turn into name-template/frame tokens.
fn segment(name: &str) -> Result<()> {
    let stem = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ["COM", "LPT"].iter().any(|prefix| stem.strip_prefix(prefix).is_some_and(|n| matches!(n, "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9")));
    if name.is_empty()
        || name.trim() != name
        || name == "."
        || name == ".."
        || name.ends_with('.')
        || name.len() > 255
        || reserved
        || name.chars().any(|c| c.is_control() || "/\\:*?\"<>|[]#".contains(c))
    {
        return Err(invalid(format!("Ungültiger Ausgabe-Pfadabschnitt: {name:?}. Namen werden nicht automatisch ersetzt.")));
    }
    Ok(())
}

fn root(value: &Value) -> Result<PathBuf> {
    let name = value.as_str().ok_or_else(|| invalid("Absoluten, bestehenden Zielordner angeben."))?;
    let path = Path::new(name);
    if !path.is_absolute()
        || name.chars().any(invalid_root_character)
        || name.split(['/', '\\']).any(|p| p == "." || p == "..")
        || path.components().any(|p| matches!(p, Component::ParentDir | Component::CurDir))
    {
        return Err(invalid("Zielordner muss absolut sein, ohne Traversal oder Vorlagenzeichen."));
    }
    let canonical = path.canonicalize().map_err(|_| invalid("Zielordner ist nicht lesbar oder existiert nicht."))?;
    if !canonical.is_dir() || canonical.to_str().is_none_or(|p| p.chars().any(invalid_root_character)) {
        return Err(invalid("Zielordner ist kein unterstützter Ordner."));
    }
    Ok(canonical)
}

fn invalid_root_character(c: char) -> bool {
    c.is_control() || "[]#".contains(c) || (c == '\\' && !cfg!(windows))
}

fn folders(s: &Session, comp: ItemId) -> Result<Vec<String>> {
    let mut parent = s.project.item(comp).ok_or_else(|| invalid("Komposition existiert nicht mehr."))?.parent;
    let mut seen = HashSet::new();
    let mut names = Vec::new();
    while let Some(id) = parent {
        if names.len() == MAX_DEPTH || !seen.insert(id) {
            return Err(invalid("Projektordner-Hierarchie ist zyklisch oder zu tief."));
        }
        let item = s.project.item(id).filter(|item| item.is_folder()).ok_or_else(|| invalid("Projektordner fehlt oder ist kein Ordner."))?;
        segment(&item.name)?;
        names.push(item.name.clone());
        parent = item.parent;
    }
    names.reverse();
    Ok(names)
}

fn filename(s: &Session, item: &RenderQueueItem) -> Result<String> {
    let output = s.resolve_output(item).ok_or_else(|| invalid("Für jede Auswahl muss eine gültige Hauptausgabe feststehen."))?;
    let name = Path::new(&output).file_name().and_then(|n| n.to_str()).ok_or_else(|| invalid("Ausgabedateiname fehlt."))?;
    if item.output.format.is_sequence() && name.contains('#') {
        let (before, width, after) = sequence_parts(name);
        if width > 32 || name.len() > 255 {
            return Err(invalid("Frameplatzhalter ist zu lang."));
        }
        segment(&format!("{before}frame{after}"))?;
    } else {
        segment(name)?;
    }
    Ok(name.to_string())
}

/// Bound expansion before calling the existing renderer, which materializes every segment.
/// Movie segment size depends on encoding; use the conservative one-frame-per-segment bound.
fn bounded_outputs(s: &Session, item: &RenderQueueItem) -> Result<Vec<(RenderQueueItem, String)>> {
    let comp = s.project.comp(item.comp).ok_or_else(|| invalid("Komposition existiert nicht mehr."))?;
    let frames = item.settings.frame_count(comp);
    let export = &s.prefs.export;
    let sequence = item.output.format.is_sequence();
    if (sequence && export.segment_sequences && frames.div_ceil(u64::from(export.segment_sequence_files.max(1))) > MAX_OUTPUTS as u64)
        || (!sequence && export.segment_movies && frames > MAX_OUTPUTS as u64)
    {
        return Err(invalid("Zu viele mögliche Segmente für diese Vorschau; Segmentierung reduzieren."));
    }
    s.outputs_of(item, None).map_err(|status| invalid(format!("Renderliste ist nicht vollständig prüfbar: {status:?}")))
}

/// Check existing parents without creating them. A symlink below the explicitly chosen
/// canonical root must not redirect a suggestion outside that root.
fn contained(root: &Path, path: &Path) -> Result<()> {
    let relative = path.strip_prefix(root).map_err(|_| invalid("Ausgabe liegt außerhalb des Zielordners."))?;
    let mut current = root.to_path_buf();
    let parts = relative.components().collect::<Vec<_>>();
    for (index, part) in parts.iter().enumerate() {
        if !matches!(part, Component::Normal(_)) {
            return Err(invalid("Ausgabe enthält keinen relativen Pfadabschnitt."));
        }
        current.push(part);
        match std::fs::symlink_metadata(&current) {
            Ok(meta) if meta.file_type().is_symlink() => return Err(invalid("Ausgabe enthält einen symbolischen Link.")),
            Ok(meta) if index + 1 < parts.len() && !meta.is_dir() => return Err(invalid("Ein Ausgabe-Unterordner ist bereits eine Datei.")),
            Ok(_) => (),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => (),
            Err(_) => return Err(invalid("Ausgabe-Unterordner ist nicht prüfbar.")),
        }
    }
    Ok(())
}

fn preview(s: &mut Session, p: &Value) -> Result<Value> {
    if cfg!(target_arch = "wasm32") || s.is_rendering() {
        return Err(invalid("Ordner-Vorschau ist während des Renderns oder im Web nicht verfügbar."));
    }
    let root = root(&p["root"])?;
    let ids = p["items"]
        .as_array()
        .filter(|items| !items.is_empty() && items.len() <= MAX_ITEMS)
        .ok_or_else(|| invalid("1 bis 100 Renderaufträge explizit auswählen."))?;
    let ids = ids.iter().map(|v| v.as_u64().ok_or_else(|| invalid("Ungültige Renderauftrag-ID."))).collect::<Result<Vec<_>>>()?;
    let selected = ids.iter().copied().collect::<HashSet<_>>();
    if selected.len() != ids.len() || selected.iter().any(|id| !s.project.render_queue.iter().any(|item| item.id == *id)) {
        return Err(invalid("Auswahl ist doppelt oder nicht mehr vorhanden."));
    }
    let mut rows = Vec::new();
    let mut planned = Vec::new();
    let mut output_count = 0;
    for original in &s.project.render_queue {
        let mut item = original.clone();
        if selected.contains(&item.id) {
            if item.settings.storage_overflow && s.storage_quota.is_some() {
                return Err(invalid("Aktiven Speicherüberlauf zuerst deaktivieren; er kann andere Zielordner verwenden."));
            }
            let names = folders(s, item.comp)?;
            let mut path = root.clone();
            path.extend(&names);
            path.push(filename(s, &item)?);
            contained(&root, &path)?;
            item.output.output = path.to_string_lossy().into_owned();
            let mut primary = item.clone();
            primary.extra_outputs.clear();
            let outputs = bounded_outputs(s, &primary)?;
            for (_, path) in &outputs {
                contained(&root, Path::new(path))?;
            }
            rows.push(json!({"item":item.id,"comp":item.comp.0,
                "compName":s.project.item(item.comp).map(|comp| &comp.name),
                "relativeFolder":names.join("/"),"before":s.resolve_output(original),
                "path":item.output.output,"outputs":outputs.iter().map(|(_,path)| path).collect::<Vec<_>>() }));
        }
        // Include additional modules and unselected items in the existing renderer collision
        // guard. An unrelated empty module writes nothing, but must not hide later modules.
        let mut outputs = Vec::new();
        for module in item.output_modules().filter(|module| !module.output.trim().is_empty()) {
            let mut single = item.clone();
            single.output = module.clone();
            single.extra_outputs.clear();
            let module_outputs = bounded_outputs(s, &single)?;
            output_count += module_outputs.len();
            if output_count > MAX_OUTPUTS {
                return Err(invalid("Vorschau ist auf 512 aufgelöste Ausgaben begrenzt."));
            }
            outputs.extend(module_outputs);
        }
        planned.push(outputs);
    }
    let refused = s.check_outputs(&planned);
    if let Some(refusal) = refused.first() {
        return Err(invalid(&refusal.reason));
    }
    let duplicates = s.duplicate_outputs(&planned, &refused).map_err(invalid)?;
    if let Some(duplicate) = duplicates.first() {
        return Err(invalid(duplicate.reason()));
    }
    Ok(json!({"revision":s.revision,"requestedRoot":p["root"],"root":root,"items":rows}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![query!(
        "renderQueue.previewProjectFolders",
        "Project Folder Output Preview",
        "{items:[id], root} → read-only first-module folder suggestions; no write or replacement consent",
        preview
    )]
}

#[cfg(test)]
mod tests;
