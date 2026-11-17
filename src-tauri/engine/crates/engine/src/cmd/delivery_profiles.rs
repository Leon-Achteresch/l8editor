//! Local libraries store portable option sets, not another template registry. Reuse the
//! existing OutputModule model and append to an explicit queue item in one history entry.
use super::{CommandSpec, bad};
use crate::{Result, Session, cmd, query};
use l8engine_project::render_queue::{Channels, OutputModule, numbered_template};
use serde_json::{Value, json};

const COMMAND: &str = "renderQueue.deliveryProfile";
const MAX_MODULES: usize = 8;
const MAX_TARGET_MODULES: usize = 33;
const MAX_PLANNED_OUTPUTS: usize = 512;

/// Existing directory aliases must compare as one destination even before files exist.
/// Keep the queue's templates untouched; normalize only the collision check's path copies.
fn collision_path(path: &str) -> Result<String> {
    let mut ancestor = std::path::PathBuf::from(path);
    let mut tail = Vec::new();
    loop {
        match ancestor.canonicalize() {
            Ok(mut parent) => {
                for name in tail.iter().rev() {
                    parent.push(name);
                }
                return Ok(parent.to_string_lossy().into_owned());
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                if std::fs::symlink_metadata(&ancestor).is_ok() {
                    return Err(invalid("Ein Ausgabealias ist nicht auflösbar."));
                }
                let name = ancestor.file_name().ok_or_else(|| invalid("Ausgabepfad ist nicht prüfbar."))?.to_os_string();
                tail.push(name);
                if !ancestor.pop() {
                    return Err(invalid("Ausgabepfad ist nicht prüfbar."));
                }
            }
            Err(error) => return Err(invalid(error.to_string())),
        }
    }
}

fn invalid(message: impl Into<String>) -> crate::EngineError {
    bad(COMMAND, message)
}

fn options(module: &OutputModule) -> Value {
    let mut raw = json!(module);
    if !module.crop.use_roi {
        raw["crop"]["roi"] = Value::Null;
    }
    if let Some(object) = raw.as_object_mut() {
        for key in ["output", "destination_root", "name"] {
            object.remove(key);
        }
    }
    raw
}

/// Roundtrip equality requires every current option, exact nested fields and known enums.
/// Old/missing fields and unknown options are rejected rather than defaulted or clamped.
fn module(raw: &Value) -> Result<OutputModule> {
    let module: OutputModule = serde_json::from_value(raw.clone()).map_err(|_| invalid("Ungültige Formate oder Moduloptionen im Lieferprofil."))?;
    if options(&module) != *raw {
        return Err(invalid("Lieferprofil enthält alte, fehlende oder projektbezogene Felder."));
    }
    let valid = (1..=100).contains(&module.quality)
        && (50..=500_000).contains(&module.bitrate_kbps)
        && module.keyframe_interval <= 100_000
        && (8_000..=192_000).contains(&module.audio_sample_rate)
        && matches!(module.audio_channels, 1 | 2)
        && (6..=510).contains(&module.opus_bitrate_kbps)
        && (1..=100).contains(&module.codec.quality)
        && module.codec.level.is_none_or(|level| (10..=73).contains(&level))
        && (1..=30_000).contains(&module.resize.width)
        && (1..=30_000).contains(&module.resize.height)
        && [module.crop.top, module.crop.left, module.crop.bottom, module.crop.right].iter().all(|edge| (-20_000..=20_000).contains(edge))
        && (module.channels != Channels::Rgba || module.supports_alpha());
    if !valid {
        return Err(invalid("Lieferprofil enthält inkompatible Optionen oder Werte außerhalb der Ausgabegrenzen."));
    }
    if module.crop.use_roi || module.crop.roi.is_some() {
        return Err(invalid("Projektbezogene Viewer-ROI wird nicht in Lieferprofile übernommen. ROI zuerst deaktivieren."));
    }
    Ok(module)
}

fn modules(profile: &Value) -> Result<Vec<OutputModule>> {
    if profile.as_object().is_none_or(|object| object.len() != 2) || profile["version"] != 1 {
        return Err(invalid("Unbekannte oder beschädigte Lieferprofil-Version."));
    }
    let list = profile["modules"]
        .as_array()
        .filter(|list| !list.is_empty() && list.len() <= MAX_MODULES)
        .ok_or_else(|| invalid("Lieferprofile enthalten 1 bis 8 Ausgabemodule."))?;
    list.iter().map(module).collect()
}

fn index(s: &Session, p: &Value) -> Result<usize> {
    if s.is_rendering() {
        return Err(invalid("Lieferprofile können während des Renderns nicht verwendet werden."));
    }
    let id = p["item"].as_u64().ok_or_else(|| invalid("Genau einen Renderauftrag ausdrücklich auswählen."))?;
    s.project.render_queue.iter().position(|item| item.id == id).ok_or_else(|| invalid("Der gewählte Renderauftrag existiert nicht mehr."))
}

fn inspect(s: &mut Session, p: &Value) -> Result<Value> {
    let index = index(s, p)?;
    let item = &s.project.render_queue[index];
    let profile = match p.get("profile") {
        Some(profile) => profile.clone(),
        None => json!({"version":1,"modules":item.output_modules().map(options).collect::<Vec<_>>()}),
    };
    let modules = modules(&profile)?;
    Ok(json!({"item":item.id,"revision":s.revision,"prefsRevision":s.prefs_revision,"profile":profile,
        "summaries":modules.iter().map(|module|format!("{} · {}",module.format.label(),module.channels.label())).collect::<Vec<_>>()}))
}

fn apply(s: &mut Session, p: &Value) -> Result<Value> {
    let index = index(s, p)?;
    if p["confirmAppend"].as_bool() != Some(true) {
        return Err(invalid("Das Anhängen der Ausgabemodule ausdrücklich bestätigen."));
    }
    if p["expectedRevision"].as_u64() != Some(s.revision) || p["expectedPrefsRevision"].as_u64() != Some(s.prefs_revision) {
        return Err(invalid("Ziel ist veraltet. Lieferprofil erneut prüfen."));
    }
    let mut added = modules(&p["profile"])?;
    let original = &s.project.render_queue[index];
    if original.output.output.trim().is_empty() {
        return Err(invalid("Am Ziel zuerst eine Hauptausgabe festlegen."));
    }
    if original.extra_outputs.len() + 1 + added.len() > MAX_TARGET_MODULES {
        return Err(invalid(format!("Ein Auftrag ist hier auf {MAX_TARGET_MODULES} Ausgabemodule begrenzt.")));
    }
    let mut proposed = original.clone();
    for (offset, module) in added.iter_mut().enumerate() {
        if s.exporter.as_ref().is_some_and(|exporter| !exporter.formats().contains(&module.format)) {
            return Err(invalid("Ein Profilformat ist in diesem Renderer nicht verfügbar."));
        }
        let ordinal = (original.extra_outputs.len() + offset + 2) as u32;
        let mut naming = original.output.clone();
        naming.output = numbered_template(&original.output.output, ordinal);
        naming.set_format(module.format);
        if !module.format.is_sequence() && naming.output.contains('#') {
            return Err(invalid("Benutzerdefinierten Frameplatzhalter am Hauptziel zuerst für die Filmformate anpassen."));
        }
        module.output = naming.output;
        module.destination_root = original.output.destination_root.clone();
        module.name = "Custom".into();
        proposed.extra_outputs.push(module.clone());
    }
    let mut all = Vec::new();
    let mut fresh = Vec::new();
    let mut count = 0;
    for (position, original) in s.project.render_queue.iter().enumerate() {
        let item = if position == index { &proposed } else { original };
        let mut outputs = Vec::new();
        for (module_index, module) in item.output_modules().enumerate().filter(|(_, module)| !module.output.trim().is_empty()) {
            let is_new = position == index && module_index > original.extra_outputs.len();
            let mut single = item.clone();
            single.output = module.clone();
            single.extra_outputs.clear();
            if position != index {
                single.output.destination_root = None;
            }
            let resolved = super::project_folder_outputs::bounded_outputs(s, &single)?;
            count += resolved.len();
            if count > MAX_PLANNED_OUTPUTS {
                return Err(invalid("Zu viele aufgelöste Ausgaben für dieses Lieferprofil."));
            }
            // Appending requeues the whole target. Its unchanged guarded modules must
            // therefore still satisfy N10's new-files-only rule before we change it.
            if is_new || (position == index && module.destination_root.is_some()) {
                fresh.extend(resolved.clone());
            }
            for (mut item, path) in resolved {
                // A named format set must have distinct destinations; do not turn an
                // accidental collision into a successful-looking skipped encoding.
                item.settings.skip_existing = false;
                outputs.push((item, collision_path(&path)?));
            }
        }
        all.push(outputs);
    }
    if let Some(refusal) = s.check_outputs(&[fresh]).first() {
        return Err(invalid(&refusal.reason));
    }
    if let Some(collision) = s.duplicate_outputs(&all, &[]).map_err(invalid)?.first() {
        return Err(invalid(collision.reason()));
    }
    let count = added.len();
    s.edit("Append Delivery Profile", None, |project, _| {
        let item = &mut project.render_queue[index];
        item.extra_outputs.extend(added);
        super::render_queue::requeue(item);
        Ok(())
    })?;
    Ok(json!({"item":s.project.render_queue[index].id,"added":count,"revision":s.revision}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!("renderQueue.deliveryProfile", "Delivery Profile Options", "{item,profile?} → validated portable options and current target revision", inspect),
        cmd!(
            "renderQueue.applyDeliveryProfile",
            "Append Delivery Profile",
            [],
            None,
            "{item,profile,expectedRevision,expectedPrefsRevision,confirmAppend:true} → append modules without replacing existing outputs",
            super::always,
            apply
        ),
    ]
}

#[cfg(test)]
mod tests;
