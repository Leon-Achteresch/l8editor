use crate::l8engine::Engine;
use l8engine_automation::Backend;
use l8engine_automation::confine::{Confinement, Lookup, names_files, writes_files};
use l8engine_automation::tools::{self, Reply};
use l8engine_engine::Session;
use l8engine_engine::commands::scripts::RUNS_SCRIPTS;
use l8engine_engine::project::ItemKind;
use l8engine_engine::{command_specs, find_command};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};

pub const ENGINE_CHANGED: &str = "engine:changed";

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Tier {
    Read,
    Edit,
    Confirm,
}

const READ_TOOLS: &[&str] = &[
    "command_list",
    "list_commands",
    "describe_command",
    "doc_inspect",
    "render_preview",
    "get_project",
    "get_comp",
    "get_layer",
    "get_property",
    "list_effects",
    "list_fonts",
    "get_state",
    "history",
];
const CONFIRM_TOOLS: &[&str] = &["open_project", "save_project", "run_script"];
pub(crate) const COMMAND_TOOLS: &[&str] = &["execute_command", "command_run", "batch", "command_batch"];
const FILE_TOOLS: &[(&str, &str)] = &[("run_script", "script.run"), ("open_project", "file.open"), ("save_project", "file.save"), ("render_frame", "comp.saveFrameAs"), ("render_preview", "comp.saveFrameAs")];
const PROPERTY_WORDS: &[&str] = &["propert", "key", "attribute", "transform"];
const SHORTEST_WORD: usize = 3;
const MAX_SIMILAR: usize = 4;
const COMP_FROM_MEDIA: &str = "file.newCompFromSelection";
const EXPORT: &str = "renderQueue.export";
const LASTING_COMMANDS: &[&str] = &[
    "anim.clearRecentPresets",
    "comp.deletePreset",
    "comp.savePreset",
    "edit.purge",
    "edit.purgeUndo",
    "effect.plugins.load",
    "face.model.download",
    "face.model.install",
    "face.model.remove",
    "face.model.select",
    "jobs.cancel",
    "renderQueue.stop",
    "roto.model.download",
    "roto.model.install",
    "roto.model.remove",
    "roto.model.select",
    "speech.model.download",
    "speech.model.remove",
    "speech.model.select",
    "view.assign3dShortcut",
    "view.customRgb",
    "view.extendedViewer",
];
const PROJECT_GROUPS: &[&str] = &[
    "addon", "anim", "audio", "camera", "clip", "color", "command", "comp", "contentFill", "edit", "editor", "effect", "engine", "essential", "expr", "face",
    "footage", "item", "jobs", "keys", "layer", "light", "liquify", "markers", "mask", "material", "motion", "objectMatte", "paint", "path", "paths",
    "project", "prop", "puppet", "render", "renderQueue", "roto", "scene3d", "scopes", "shape", "speech", "text", "time", "track", "transition", "variants", "view", "warp",
];
const BEYOND_PROJECT: &[&str] = &["anim.effectPresets", "comp.presets", "effect.plugins.list", "face.models", "render.backend", "roto.models", "view.displayColor"];
const FILES_BESIDE_SOURCE: &str = "shapesFromVector";
const READ_ROOTS: &str = "(automation read roots:";
const WRITE_ROOTS: &str = "(automation write roots:";
const UNREACHABLE: &[&str] = &["it is outside the automation roots", "it can't be resolved"];
const NOT_SAVED: &str = "the project has no file yet";
pub const SAVE_FIRST: &str = "Das Projekt hat noch keinen Ort auf deinem Rechner. Speichere es zuerst selbst oder wähle einen vollen Pfad in deinem Standardordner für Exporte.";
const NEVER_CONFINED: &str = "is not available while file access is confined";
pub const NO_READING_HERE: &str = "Diese Datei liegt außerhalb der Ordner dieses Projekts, die KI darf sie nicht lesen. Öffne oder importiere sie selbst.";
pub const NO_WRITING_HERE: &str = "Hier darf die KI nichts speichern. Erlaubt sind der Ordner des gespeicherten Projekts und dein Standardordner für Exporte.";
pub const BY_HAND_ONLY: &str = "Diesen Befehl darf die KI nicht ausführen. Er geht nur von Hand.";
const PROJECT_TOOLS: &[&str] = &["save_project", "render_frame", "render_preview"];
const PROJECT_WRITES: &[&str] = &["comp.saveFrameAs", "comp.saveFrameAsExr", "comp.saveFrameAsPsd", "file.exportLottie", "file.import", "file.save", "file.saveCopy", "renderQueue.export", "text.importSrt"];
const READS_OR_OWN_FILE: &[&str] = &["file.import", "file.save", "text.importSrt"];
const BLOCKED_TOOLS: &[&str] = &["control", "script_ui"];

pub fn tier(name: &str, args: &Value) -> Result<Tier, String> {
    let tool = tools::find(name).ok_or_else(|| format!("Unbekanntes Werkzeug `{name}`"))?;
    if tool.bridge_only || BLOCKED_TOOLS.contains(&name) || name.starts_with("ui_") {
        return Err(format!("`{name}` ist in l8editor nicht verfügbar"));
    }
    let given = |key: &str| args.get(key).is_some_and(|value| !value.is_null());
    let writes_frame = matches!(name, "render_frame" | "render_preview") && given("path");
    let jumps_in_history = name == "history" && given("goto");
    if READ_TOOLS.contains(&name) && !writes_frame && !jumps_in_history {
        return Ok(Tier::Read);
    }
    let confirms = CONFIRM_TOOLS.contains(&name)
        || writes_frame
        || names_files(args)
        || (COMMAND_TOOLS.contains(&name) && confirms_any(args));
    Ok(if confirms { Tier::Confirm } else { Tier::Edit })
}

fn confirms_any(args: &Value) -> bool {
    let steps = unpacked(args.get("steps"));
    std::iter::once(args)
        .chain(steps.as_array().into_iter().flatten())
        .any(|step| command_of(step).is_some_and(|id| confirms_command(id, &unpacked(step.get("params")))))
}

pub(crate) fn unpacked(value: Option<&Value>) -> Value {
    match value {
        Some(Value::String(text)) => serde_json::from_str(text).unwrap_or_default(),
        Some(value) => value.clone(),
        None => Value::Null,
    }
}

pub(crate) fn command_of(value: &Value) -> Option<&str> {
    ["command", "id"].iter().filter_map(|key| value.get(*key)).find(|id| !id.is_null()).and_then(Value::as_str)
}

fn confirms_command(id: &str, params: &Value) -> bool {
    if id == "engine.batch" {
        return confirms_any(params);
    }
    if id == COMP_FROM_MEDIA {
        return names_files(params) || params.get("addToRenderQueue").is_some_and(|queue| !matches!(queue, Value::Null | Value::Bool(false)));
    }
    let in_project = id.split('.').next().is_some_and(|group| PROJECT_GROUPS.contains(&group));
    let beside_source = id == "layer.create" && params["op"].as_str().is_some_and(|op| op == FILES_BESIDE_SOURCE || op.starts_with('$'));
    let beyond_project = !in_project || beside_source || BEYOND_PROJECT.contains(&id);
    beyond_project || LASTING_COMMANDS.contains(&id) || id == "renderQueue.render" || writes_files(id) || names_files(params) || RUNS_SCRIPTS.contains(&id)
}

pub async fn may_ask(engine: &Engine, name: &str, args: &Value) -> Result<u64, String> {
    let (name, args) = (name.to_string(), args.clone());
    let checked = engine.with(move |backend| {
        let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
        refused_anyway(session, &name, &args).map(|()| session.script_ui.project_epoch)
    })?;
    crate::ai::answer_undo::reply(checked).await?
}

fn words(id: &str) -> Vec<String> {
    let mut words = vec![String::new()];
    for letter in id.chars() {
        if !letter.is_ascii_alphanumeric() || letter.is_ascii_uppercase() {
            words.push(String::new());
        }
        if let (true, Some(word)) = (letter.is_ascii_alphanumeric(), words.last_mut()) {
            word.push(letter.to_ascii_lowercase());
        }
    }
    words.retain(|word| word.len() >= SHORTEST_WORD);
    words
}

fn similar(id: &str) -> Vec<&'static str> {
    let wanted = words(id);
    let shares = |word: &String| wanted.iter().any(|wanted| wanted.starts_with(word.as_str()) || word.starts_with(wanted.as_str()));
    let mut found: Vec<(usize, &str)> = command_specs().iter().map(|spec| (words(spec.id).iter().filter(|word| shares(word)).count(), spec.id)).filter(|(score, _)| *score > 0).collect();
    found.sort_by_key(|(score, id)| (std::cmp::Reverse(*score), id.len()));
    found.into_iter().take(MAX_SIMILAR).map(|(_, id)| id).collect()
}

fn unknown_command(id: &str) -> String {
    if tools::find(id).is_some() {
        return format!("`{id}` ist ein eigenes Werkzeug und kein Befehl. Ruf es direkt auf.");
    }
    let group = id.split('.').next().unwrap_or_default().to_ascii_lowercase();
    let tool = PROPERTY_WORDS.iter().any(|word| group.starts_with(word)).then_some(" Eigenschaften setzt das Werkzeug set_property, Bewegungen add_keyframe.");
    let similar = similar(id);
    let near = if similar.is_empty() { String::new() } else { format!(" Ähnliche Befehle: {}.", similar.join(", ")) };
    format!("Den Befehl `{id}` gibt es nicht.{}{near} command_list mit filter zeigt alle.", tool.unwrap_or_default())
}

pub fn check_known(name: &str, args: &Value) -> Result<(), String> {
    if !COMMAND_TOOLS.contains(&name) {
        return Ok(());
    }
    let known = |id: &str| if find_command(id).is_some() { Ok(()) } else { Err(unknown_command(id)) };
    let steps = |value: &Value| unpacked(value.get("steps")).as_array().cloned().unwrap_or_default();
    let mut open: Vec<Value> = steps(args);
    if let Some(id) = command_of(args) {
        known(id)?;
        open.extend(steps(&unpacked(args.get("params"))));
    }
    while let Some(step) = open.pop() {
        if let Some(id) = command_of(&step) {
            known(id)?;
            open.extend(steps(&unpacked(step.get("params"))));
        }
    }
    Ok(())
}

fn refused_anyway(session: &Session, name: &str, args: &Value) -> Result<(), String> {
    check_known(name, args)?;
    let (read, write) = roots(session);
    let limits = Confinement::new(&read, &write).map_err(|error| error.to_string())?.by_name();
    let check = |id: &str, params: &Value| limits.check_command(id, params).map_err(|error| plain_refusal(error.to_string()));
    let alone = |id: &str, params: &Value| {
        let project = json!({"path": session.path});
        let needs = check(id, params)?;
        needs.iter().filter(|need| **need != Lookup::RenderOutputs).try_for_each(|need| limits.check_lookup(need, &project)).map_err(|error| plain_refusal(error.to_string()))
    };
    if let Some((_, id)) = FILE_TOOLS.iter().find(|(tool, _)| *tool == name) {
        return alone(id, &json!({"path": args.get("path")}));
    }
    let steps = unpacked(args.get("steps"));
    if let (Some(id), Value::Null) = (command_of(args), &steps) {
        return alone(id, &unpacked(args.get("params")));
    }
    std::iter::once(args)
        .chain(steps.as_array().into_iter().flatten())
        .filter_map(|step| command_of(step).map(|id| (id, unpacked(step.get("params")))))
        .try_for_each(|(id, params)| check(id, &params).map(drop))
}

pub fn confinement(session: &Session) -> Result<Confinement, String> {
    let (read, write) = roots(session);
    Confinement::new(&read, &write).map_err(|error| error.to_string())
}

fn roots(session: &Session) -> (Vec<PathBuf>, Vec<PathBuf>) {
    let project = session.path.as_deref().and_then(folder_of);
    let media = session.project.items.values().filter_map(|item| match &item.kind {
        ItemKind::Footage(footage) => session.stored_path(&footage.path).ok()?.parent().map(Path::to_path_buf),
        _ => None,
    });
    let output = Some(session.prefs.export.default_output_folder.trim())
        .filter(|folder| !folder.is_empty())
        .map(PathBuf::from);
    let read = usable_roots(project.iter().cloned().chain(media));
    let write = usable_roots(project.into_iter().chain(output));
    (read, write)
}

fn plain_refusal(error: String) -> String {
    let unreachable = UNREACHABLE.iter().any(|reason| error.contains(reason));
    if unreachable && error.contains(READ_ROOTS) {
        NO_READING_HERE.into()
    } else if unreachable && error.contains(WRITE_ROOTS) {
        NO_WRITING_HERE.into()
    } else if error.contains(NOT_SAVED) {
        SAVE_FIRST.into()
    } else if error.contains(NEVER_CONFINED) {
        BY_HAND_ONLY.into()
    } else {
        error
    }
}

fn folder_of(path: &str) -> Option<PathBuf> {
    Path::new(path).parent().map(Path::to_path_buf)
}

fn replaces_nothing(session: &mut Session, id: &str, params: &Value, alone: bool) -> bool {
    if id == EXPORT {
        return alone && session.export_files(params).is_ok_and(|files| files.replaced.is_empty());
    }
    params["path"].as_str().is_none_or(|path| Path::new(path).symlink_metadata().is_err())
}

pub fn stays_in_project(session: &mut Session, name: &str, args: &Value) -> bool {
    let Some(folder) = session.path.as_deref().and_then(folder_of).filter(|folder| folder.is_dir()) else { return false };
    let Ok(limits) = Confinement::new(&[], &[folder]) else { return false };
    let mut harmless = |id: &str, params: &Value, alone: bool| {
        !confirms_command(id, params)
            || (PROJECT_WRITES.contains(&id) && limits.check_command(id, params).is_ok() && (READS_OR_OWN_FILE.contains(&id) || replaces_nothing(session, id, params, alone)))
    };
    if let Some((tool, id)) = FILE_TOOLS.iter().find(|(tool, _)| *tool == name) {
        let params = args.get("path").filter(|path| !path.is_null()).map_or_else(|| json!({}), |path| json!({"path": path}));
        return PROJECT_TOOLS.contains(tool) && harmless(id, &params, true);
    }
    let steps = unpacked(args.get("steps"));
    let calls: Vec<(&str, Value)> = std::iter::once(args)
        .chain(steps.as_array().into_iter().flatten())
        .filter_map(|step| command_of(step).map(|id| (id, unpacked(step.get("params")))))
        .collect();
    !calls.is_empty() && calls.iter().all(|(id, params)| harmless(id, params, calls.len() == 1))
}

fn usable_roots(folders: impl Iterator<Item = PathBuf>) -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = folders
        .filter(|folder| folder.is_absolute() && folder.parent().is_some() && folder.is_dir())
        .collect();
    roots.sort();
    roots.dedup();
    roots
}

pub(crate) fn run_confined(backend: &mut Backend, name: &str, args: &Value) -> Result<Reply, String> {
    tier(name, args)?;
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    let confinement = confinement(session)?;
    backend
        .scoped_confinement(confinement, |backend| tools::run(backend, name, args))
        .map_err(|_| "L8 Engine hat das Werkzeug abgebrochen.".to_string())?
        .map_err(|error| plain_refusal(error.to_string()))
}

pub fn call(
    engine: &Engine,
    name: &str,
    args: &Value,
    confirmed: bool,
    changed: impl FnOnce(),
) -> Result<Reply, String> {
    let tier = tier(name, args)?;
    if tier == Tier::Confirm && !confirmed {
        return Err(format!("`{name}` braucht eine Bestätigung in l8editor"));
    }
    may_change(engine, tier)?;
    let result = engine.tool(name.to_string(), args.clone());
    if tier != Tier::Read {
        changed();
    }
    result
}

pub fn may_change(engine: &Engine, tier: Tier) -> Result<(), String> {
    if tier != Tier::Read && engine.guest().is_some() { Err(crate::collab::GUEST_ONLY_LOOKS.into()) } else { Ok(()) }
}

pub fn notify_changed(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::Emitter;
    app.emit(ENGINE_CHANGED, ())
}

#[cfg(test)]
#[path = "agent_tools_tests.rs"]
mod tests;
