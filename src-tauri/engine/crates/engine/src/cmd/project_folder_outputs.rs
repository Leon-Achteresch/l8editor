//! Explicit project-folder destinations: preview, then atomic revision-bound adoption.
//! Adopted modules retain a persistent new-files-only root for the existing renderer.
use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};

use l8engine_project::ItemId;
use l8engine_project::render_queue::{RenderQueueItem, log_path, portable_name, sequence_parts, sequence_path};
use serde_json::{Value, json};

use super::{CommandSpec, bad};
use crate::{Result, Session, cmd, query};

const COMMAND: &str = "renderQueue.previewProjectFolders";
const MAX_ITEMS: usize = 100;
const MAX_DEPTH: usize = 64;
const MAX_OUTPUTS: usize = 512;
const MAX_GUARDED_FILES: u64 = 100_000;

fn invalid(reason: impl Into<String>) -> crate::EngineError {
    bad(COMMAND, reason)
}

/// Portable literal segments only. Do not sanitize: two different folder names must never
/// silently become the same output folder, or turn into name-template/frame tokens.
fn segment(name: &str) -> Result<()> {
    if !portable_name(name) || name.len() > 255 || name.contains(['[', ']', '#']) {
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
    ordinary(&canonical).ok_or_else(|| invalid("Zielordner liegt nicht auf einem Laufwerk oder einer Netzwerkfreigabe."))
}

#[cfg(not(windows))]
fn ordinary(canonical: &Path) -> Option<PathBuf> {
    Some(canonical.to_path_buf())
}

#[cfg(windows)]
fn ordinary(canonical: &Path) -> Option<PathBuf> {
    use std::path::Prefix;
    let mut parts = canonical.components();
    let Some(Component::Prefix(prefix)) = parts.next() else { return None };
    let mut path = PathBuf::from(match prefix.kind() {
        Prefix::VerbatimDisk(drive) => format!(r"{}:\", char::from(drive)),
        Prefix::VerbatimUNC(server, share) => format!(r"\\{}\{}\", server.to_str()?, share.to_str()?),
        _ => return None,
    });
    path.extend(parts.filter(|part| matches!(part, Component::Normal(_))));
    path.canonicalize().is_ok_and(|same| same == canonical).then_some(path)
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
pub(super) fn bounded_outputs(s: &Session, item: &RenderQueueItem) -> Result<Vec<(RenderQueueItem, String)>> {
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
        let Component::Normal(name) = part else {
            return Err(invalid("Ausgabe enthält keinen relativen Pfadabschnitt."));
        };
        if !name.to_str().is_some_and(portable_name) {
            return Err(invalid(format!("Ungültiger Ausgabe-Pfadabschnitt: {name:?}.")));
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

/// Called again by render preflight. The exporter independently opens every folder without
/// following links and creates files exclusively at the actual write, including render logs.
pub(crate) fn check_guarded_output(s: &Session, item: &RenderQueueItem, path: &str) -> std::result::Result<(), String> {
    let Some(stored_root) = &item.output.destination_root else { return Ok(()) };
    if !cfg!(any(unix, windows)) {
        return Err("Projektordner-Ausgabe braucht das Dateisystem des Rechners.".into());
    }
    if item.settings.storage_overflow && s.storage_quota.is_some() {
        return Err("Speicherüberlauf ist für geschützte Ordnerziele nicht zulässig.".into());
    }
    let checked_root = root(&json!(stored_root)).map_err(|e| e.to_string())?;
    if checked_root != Path::new(stored_root) {
        return Err("Zielordner hat sich geändert. Ordnerziele erneut prüfen.".into());
    }
    let comp = s.project.comp(item.comp).ok_or("Komposition fehlt.")?;
    let count = if item.output.format.is_sequence() { item.settings.frame_count(comp) } else { 1 };
    if count > MAX_GUARDED_FILES {
        return Err(format!("Ordnerziele sind auf {MAX_GUARDED_FILES} Dateien je Segment begrenzt."));
    }
    for index in 0..count {
        let file = if item.output.format.is_sequence() { sequence_path(path, item.settings.first_frame(comp) + index as i64) } else { path.to_string() };
        contained(&checked_root, Path::new(&file)).map_err(|e| e.to_string())?;
        match std::fs::symlink_metadata(&file) {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
            Ok(_) => return Err(format!("Zieldatei existiert bereits; Ordnerziele überschreiben keine Dateien: {file}")),
            Err(e) => return Err(e.to_string()),
        }
    }
    let log = log_path(path);
    contained(&checked_root, Path::new(&log)).map_err(|e| e.to_string())?;
    match std::fs::symlink_metadata(&log) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Ok(_) => Err(format!("Renderlog existiert bereits: {log}")),
        Err(e) => Err(e.to_string()),
    }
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
            item.output.destination_root = Some(root.to_string_lossy().into_owned());
            let mut primary = item.clone();
            primary.extra_outputs.clear();
            let outputs = bounded_outputs(s, &primary)?;
            for (_, path) in &outputs {
                contained(&root, Path::new(path))?;
            }
            rows.push(json!({"item":item.id,"comp":item.comp.0,
                "compName":s.project.item(item.comp).map(|comp| &comp.name),
                "relativeFolder":names.join("/"),"before":s.resolve_output(original),"template":original.output.output,
                "path":item.output.output,"outputs":outputs.iter().map(|(_,path)| path).collect::<Vec<_>>() }));
        }
        // Include additional modules and unselected items in the existing renderer collision
        // guard. An unrelated empty module writes nothing, but must not hide later modules.
        let mut outputs = Vec::new();
        for (module_index, module) in item.output_modules().enumerate().filter(|(_, module)| !module.output.trim().is_empty()) {
            let mut single = item.clone();
            single.output = module.clone();
            // Unchanged outputs still take part in source/collision checks, but their old
            // files are not being adopted here (a completed guarded job may already exist).
            if module_index != 0 || !selected.contains(&item.id) {
                single.output.destination_root = None;
            }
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
    Ok(json!({"revision":s.revision,"prefsRevision":s.prefs_revision,"requestedRoot":p["root"],"root":root,"items":rows}))
}

fn apply(s: &mut Session, p: &Value) -> Result<Value> {
    let expected = &p["preview"];
    if p["freezeNames"].as_bool() != Some(true) {
        return Err(invalid("Dateinamen ausdrücklich festschreiben; Namensvorlagen werden ersetzt."));
    }
    if expected["revision"].as_u64() != Some(s.revision) || expected["prefsRevision"].as_u64() != Some(s.prefs_revision) {
        return Err(invalid("Vorschau ist veraltet. Ordnerziele erneut prüfen."));
    }
    let ids = expected["items"].as_array().ok_or_else(|| invalid("Geprüfte Auswahl fehlt."))?.iter().map(|item| item["item"].clone()).collect::<Vec<_>>();
    let actual = preview(s, &json!({"items":ids,"root":expected["requestedRoot"]}))?;
    if actual != *expected {
        return Err(invalid("Auswahl oder Ausgabeziele haben sich geändert. Erneut prüfen."));
    }
    let mut changes = Vec::new();
    for row in actual["items"].as_array().ok_or_else(|| invalid("Auswahl fehlt."))? {
        let id = row["item"].as_u64().ok_or_else(|| invalid("Auftrag fehlt."))?;
        let index = s.project.render_queue.iter().position(|item| item.id == id).ok_or_else(|| invalid("Auftrag existiert nicht mehr."))?;
        let mut module = s.project.render_queue[index].output.clone();
        super::render_queue::apply_output(&mut module, &s.project.render_templates, None, &json!({"output":row["path"]}), COMMAND)?;
        module.destination_root = actual["root"].as_str().map(str::to_string);
        changes.push((index, module));
    }
    s.edit("Project Folder Outputs", None, |project, _| {
        for (index, module) in changes {
            let item = &mut project.render_queue[index];
            item.output = module;
            super::render_queue::requeue(item);
        }
        Ok(())
    })?;
    Ok(json!({"applied":ids,"revision":s.revision}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!(
            "renderQueue.previewProjectFolders",
            "Project Folder Output Preview",
            "{items:[id], root} → read-only first-module folder suggestions; no write or replacement consent",
            preview
        ),
        cmd!(
            "renderQueue.applyProjectFolders",
            "Apply Project Folder Outputs",
            [],
            None,
            "{preview,freezeNames:true} → atomically freeze the checked primary names, new files only",
            super::always,
            apply
        ),
    ]
}

#[cfg(test)]
mod tests;

#[cfg(test)]
mod output_tests;
