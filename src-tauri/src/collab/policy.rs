use super::delta;
use super::projection::{each_property, mentions_file, values};
use l8engine_engine::find_command;
use l8engine_engine::project::limits::{MAX_GROUP_DEPTH, nests_deeper};
use l8engine_engine::project::{Comp, Footage, ItemId, ItemKind, Layer, Project, storable};
use serde::Serialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::io::Write;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::time::{Duration, Instant};

pub const MAX_COMMAND_BYTES: usize = 1 << 20;
const MAX_STEPS: usize = 1000;
const MAX_ITEMS: usize = 5000;
const MAX_LAYERS: usize = 5000;
const MAX_COMP_LAYERS: usize = 1000;
const MAX_COPIES: u64 = 5000;
const MAX_LAYER_BYTES: i64 = 4 << 20;
const LISTS: [&str; 5] = ["layers", "items", "edges", "targets", "comps"];
const MAX_SECONDS: f64 = 86_400.0;
pub const MAX_GROWTH: i64 = 32 << 20;
pub const MAX_PROJECT: i64 = 96 << 20;
pub const MAX_STATE_BYTES: usize = (MAX_PROJECT + MAX_GROWTH) as usize;
const MAX_WORK: Duration = Duration::from_secs(3);
const BATCH: &str = "engine.batch";
const HOST_ONLY: &str = "Das kann nur, wer die Sitzung gestartet hat.";
const SAVED_BY_HOST: &str = "Gespeichert wird beim Gastgeber. Beim Verlassen kannst du eine Kopie behalten.";
pub const TOO_BIG: &str = "Diese Änderung ist für die gemeinsame Sitzung zu groß.";
pub const TOO_SLOW: &str = "Diese Änderung dauert für die gemeinsame Sitzung zu lange.";
const UNUSABLE: &str = "Diese Änderung enthält Werte, die sich nicht speichern lassen.";

pub const SHARED: &[&str] = &[
    "anim.addKeyframe",
    "anim.applyBuiltinPreset",
    "anim.applyPeakPattern",
    "audio.setFades",
    "camera.dolly",
    "camera.fromView",
    "camera.linkFocusToLayer",
    "camera.linkFocusToPoi",
    "camera.orbit",
    "camera.orbitNull",
    "camera.pan",
    "camera.setFocusToLayer",
    "comp.addMarker",
    "comp.cropToLayerBounds",
    "comp.deleteAllMarkers",
    "comp.new",
    "comp.renderer",
    "comp.responsiveTime",
    "comp.scale",
    "comp.setPosterTime",
    "comp.setSwitch",
    "comp.setTimelineTracks",
    "comp.settings",
    "comp.trimToWorkArea",
    "comp.workArea",
    "comp.workAreaToSelection",
    "edit.clear",
    "edit.copy",
    "edit.cut",
    "edit.duplicate",
    "edit.extractWorkArea",
    "edit.label",
    "edit.liftWorkArea",
    "edit.paste",
    "edit.pasteReversedKeyframes",
    "edit.redo",
    "edit.splitLayer",
    "edit.undo",
    "effect.apply",
    "effect.applyLast",
    "effect.copy",
    "effect.duplicate",
    "effect.paste",
    "effect.remove",
    "effect.removeAll",
    "effect.reorder",
    "effect.reset",
    "effect.setLabel",
    "effect.swapTintColors",
    "effect.toggle",
    "keys.copy",
    "keys.delete",
    "keys.easyEase",
    "keys.easyEaseIn",
    "keys.easyEaseOut",
    "keys.interpolation",
    "keys.move",
    "keys.nudge",
    "keys.nudgeBackward",
    "keys.nudgeBackward10",
    "keys.nudgeForward",
    "keys.nudgeForward10",
    "keys.paste",
    "keys.quickOffset",
    "keys.set",
    "keys.setEase",
    "keys.setLabel",
    "keys.setMuted",
    "keys.setSpatialTangents",
    "keys.setupLoop",
    "keys.timeReverse",
    "keys.toggleHold",
    "keys.toggleTransform",
    "keys.transform",
    "keys.velocity",
    "layer.addItem",
    "layer.addMarker",
    "layer.addMask",
    "layer.addShapeItem",
    "layer.addTextAnimator",
    "layer.addTextAnimatorProperty",
    "layer.align",
    "layer.applyTextPreset",
    "layer.arrange",
    "layer.autoOrient",
    "layer.cameraSettings",
    "layer.castsShadows",
    "layer.centerAnchor",
    "layer.deleteAllMarkers",
    "layer.distribute",
    "layer.enablePerChar3D",
    "layer.enableTimeRemap",
    "layer.environment",
    "layer.expressions",
    "layer.fade",
    "layer.frameBlending",
    "layer.freezeFrame",
    "layer.freezeOnLastFrame",
    "layer.hideOtherVideo",
    "layer.lightSettings",
    "layer.markersLock",
    "layer.mask.featherFalloff",
    "layer.mask.invert",
    "layer.mask.lock",
    "layer.mask.lockOthers",
    "layer.mask.mode",
    "layer.mask.motionBlur",
    "layer.mask.remove",
    "layer.mask.removeAll",
    "layer.mask.reset",
    "layer.mask.set",
    "layer.mask.shape",
    "layer.mask.unlockAll",
    "layer.moveEarlier",
    "layer.moveEarlier10",
    "layer.moveInToStart",
    "layer.moveLater",
    "layer.moveLater10",
    "layer.moveOutToEnd",
    "layer.new3dPrimitive",
    "layer.newAdjustment",
    "layer.newCamera",
    "layer.newLight",
    "layer.newNull",
    "layer.newPrimitive",
    "layer.newShape",
    "layer.newSolid",
    "layer.newText",
    "layer.nudge",
    "layer.precompose",
    "layer.quality",
    "layer.quickOffset",
    "layer.rename",
    "layer.replaceSource",
    "layer.sampling",
    "layer.sequence",
    "layer.setBlendMode",
    "layer.setComment",
    "layer.setMask",
    "layer.setParent",
    "layer.setSwitch",
    "layer.setText",
    "layer.setTrackMatte",
    "layer.setTransform",
    "layer.settings",
    "layer.showAllVideo",
    "layer.slip",
    "layer.slipBack",
    "layer.slipForward",
    "layer.stretchInToTime",
    "layer.stretchOutToTime",
    "layer.style.add",
    "layer.style.bevelEmboss",
    "layer.style.colorOverlay",
    "layer.style.convertToEditable",
    "layer.style.dropShadow",
    "layer.style.globalLight",
    "layer.style.gradientOverlay",
    "layer.style.innerGlow",
    "layer.style.innerShadow",
    "layer.style.outerGlow",
    "layer.style.remove",
    "layer.style.removeAll",
    "layer.style.satin",
    "layer.style.showAll",
    "layer.style.stroke",
    "layer.style.toggle",
    "layer.timeReverse",
    "layer.timeStretch",
    "layer.timing",
    "layer.trackMatte",
    "layer.transform",
    "layer.unlockAll",
    "light.controlWithCamera",
    "light.environmentBackground",
    "markers.convert",
    "markers.delete",
    "markers.set",
    "mask.addVertex",
    "mask.convertVertex",
    "mask.deleteVertices",
    "mask.featherPoint.add",
    "mask.featherPoint.remove",
    "mask.featherPoint.set",
    "mask.insertVertex",
    "mask.moveVertices",
    "mask.new",
    "mask.remove",
    "mask.removeAll",
    "mask.setClosed",
    "mask.setVertex",
    "material.duplicateAssign",
    "material.preset",
    "material.reset",
    "material.set",
    "path.convertToBezier",
    "path.freeTransform",
    "path.groupShapes",
    "path.rotoBezier",
    "path.setFirstVertex",
    "path.ungroupShapes",
    "project.delete",
    "project.duplicate",
    "project.move",
    "project.newFolder",
    "project.rename",
    "project.setComment",
    "project.setLabel",
    "prop.addKey",
    "prop.duplicateGroup",
    "prop.editGradient",
    "prop.moveGroup",
    "prop.removeGroup",
    "prop.renameGroup",
    "prop.reset",
    "prop.separateDimensions",
    "prop.set",
    "prop.setGroupEnabled",
    "prop.toggleAnimation",
    "prop.toggleKey",
    "scene3d.cameraMove",
    "scene3d.focus",
    "scene3d.lighting",
    "scene3d.make3d",
    "shape.dashes.add",
    "shape.dashes.remove",
    "shape.fillStroke",
    "shape.newPath",
    "shape.newShape",
    "shape.stroke.taper",
    "shape.stroke.wave",
    "text.importSrt",
    "text.removeAllAnimators",
    "text.replaceMatches",
    "transition.apply",
    "transition.applyDefault",
    "transition.edit",
    "transition.remove",
    "view.addGuide",
    "view.addPercentGuide",
    "view.applyGuideProfile",
    "view.clearGuides",
    "view.convertGuides",
    "view.moveGuide",
    "view.removeGuide",
];

const LOCAL_AREAS: &[&str] = &["app.", "cache.", "help.", "l8.", "learn.", "playback.", "prefs.", "shortcuts.", "storage.", "time.", "view."];

const LOCAL: &[&str] = &[
    "comp.activateRecent",
    "comp.close",
    "comp.open",
    "comp.revealInProject",
    "edit.deselectAll",
    "edit.purge",
    "edit.selectAll",
    "edit.selectLabelGroup",
    "file.newProject",
    "file.open",
    "file.openDemoProject",
    "file.openRecent",
    "footage.clearInOut",
    "footage.open",
    "footage.setIn",
    "footage.setOut",
    "footage.setTime",
    "jobs.cancel",
    "keys.deselectAll",
    "keys.select",
    "keys.selectAll",
    "keys.selectEqual",
    "keys.selectFollowing",
    "keys.selectLabelGroup",
    "keys.selectPrevious",
    "layer.extendSelectionNext",
    "layer.extendSelectionPrevious",
    "layer.mask.hideLocked",
    "layer.mask.selectNext",
    "layer.mask.selectPrevious",
    "layer.revealExpressionErrors",
    "layer.revealSource",
    "layer.select",
    "layer.selectNext",
    "layer.selectPrevious",
    "mask.interpolationOptions",
    "mask.selectVertices",
    "paint.options",
    "project.select",
    "prop.deselect",
    "prop.select",
    "shape.toolOptions",
    "text.fonts",
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Place {
    Shared,
    Local,
    Refused(&'static str),
}

pub fn place(command: &str, params: &Value) -> Place {
    if command == BATCH {
        return match steps(params) {
            Some(steps) if steps.iter().all(|step| place(step, &Value::Null) == Place::Local) => Place::Local,
            Some(steps) if steps.iter().all(in_batch) => Place::Shared,
            _ => Place::Refused(HOST_ONLY),
        };
    }
    if SHARED.contains(&command) {
        return Place::Shared;
    }
    let query = find_command(command).is_some_and(|spec| !spec.journal);
    if query || LOCAL.contains(&command) || LOCAL_AREAS.iter().any(|area| command.starts_with(area)) {
        return Place::Local;
    }
    Place::Refused(if command.starts_with("file.save") { SAVED_BY_HOST } else { HOST_ONLY })
}

pub fn allow(command: &str, params: &Value) -> Result<(), &'static str> {
    if overlong(params) {
        return Err(TOO_BIG);
    }
    if command == BATCH {
        let steps = steps(params).filter(|steps| !steps.is_empty() && steps.len() <= MAX_STEPS).ok_or(HOST_ONLY)?;
        return if steps.iter().all(in_batch) { Ok(()) } else { Err(HOST_ONLY) };
    }
    if SHARED.contains(&command) { Ok(()) } else { Err(HOST_ONLY) }
}

fn in_batch(step: &&str) -> bool {
    SHARED.contains(step) || SELECTIONS.contains(step)
}

pub fn restores(command: &str) -> bool {
    matches!(command, "edit.undo" | "edit.redo")
}

fn overlong(params: &Value) -> bool {
    match params {
        Value::Object(fields) => fields
            .iter()
            .any(|(name, value)| (LISTS.contains(&name.as_str()) && value.as_array().is_some_and(|list| list.len() > MAX_LAYERS)) || overlong(value)),
        Value::Array(values) => values.iter().any(overlong),
        _ => false,
    }
}

const SELECTIONS: &[&str] =
    &["comp.open", "edit.deselectAll", "keys.deselectAll", "keys.select", "layer.select", "project.select", "prop.deselect", "prop.select", "time.set"];

fn steps(params: &Value) -> Option<Vec<&str>> {
    params.get("steps")?.as_array()?.iter().map(|step| step.get("command").or_else(|| step.get("id")).and_then(Value::as_str)).collect()
}

pub fn accept_restored(before: &Project, after: &Project) -> Result<(), &'static str> {
    if owned_by_host(before, after) { Ok(()) } else { Err(HOST_ONLY) }
}

fn owned_by_host(before: &Project, after: &Project) -> bool {
    before.render_queue == after.render_queue
        && before.render_templates == after.render_templates
        && before.render_prefs == after.render_prefs
        && before.settings == after.settings
}

pub fn accept(before: &Project, after: &Project) -> Result<(), &'static str> {
    if !owned_by_host(before, after) {
        return Err(HOST_ONLY);
    }
    within_count(before, after)?;
    let copied = copies(after);
    if copied > MAX_COPIES && copied > copies(before) {
        return Err(TOO_BIG);
    }
    if !storable(&[[[&delta::between(before, after)]]]) {
        return Err(UNUSABLE);
    }
    let mut files: Option<HashSet<String>> = None;
    let mut known = |path: &str| files.get_or_insert_with(|| named_files(before)).contains(path);
    for (id, item) in &after.items {
        let old = before.items.get(id);
        let footage = match &item.kind {
            ItemKind::Footage(footage) if old.is_none_or(|old| old.kind != item.kind) => Some(footage),
            _ => None,
        };
        let proxy = item.proxy.as_ref().filter(|proxy| old.is_none_or(|old| old.proxy.as_ref() != Some(proxy))).map(|proxy| &proxy.footage);
        if footage.into_iter().chain(proxy).flat_map(paths).any(|path| !known(path)) {
            return Err(HOST_ONLY);
        }
        let ItemKind::Comp(comp) = &item.kind else {
            continue;
        };
        let known_comp = old.and_then(|old| old.as_comp());
        if comp.duration.seconds() > MAX_SECONDS && known_comp.is_none_or(|old| old.duration != comp.duration) {
            return Err(TOO_BIG);
        }
        let touched = touched(known_comp, comp);
        for layer in &touched {
            let known = known_comp.and_then(|old| old.layer(layer.id));
            let stretched = reaches_too_far(layer) && !known.is_some_and(reaches_too_far);
            let bytes = weight(&***layer);
            if stretched || (bytes > MAX_LAYER_BYTES && bytes > known.map_or(0, weight)) {
                return Err(TOO_BIG);
            }
        }
        if touched.into_iter().flat_map(|layer| files_of(layer)).any(|path| !known(&path)) {
            return Err(HOST_ONLY);
        }
    }
    Ok(())
}

fn touched<'a>(before: Option<&Comp>, after: &'a Comp) -> Vec<&'a Arc<Layer>> {
    let untouched: HashSet<*const Layer> = before.into_iter().flat_map(|comp| comp.layers.as_arcs()).map(Arc::as_ptr).collect();
    after.layers.as_arcs().iter().filter(|layer| !untouched.contains(&Arc::as_ptr(layer))).collect()
}

fn copies(project: &Project) -> u64 {
    let mut known: HashMap<ItemId, u64> = HashMap::new();
    let mut started = HashSet::new();
    let mut open: Vec<ItemId> = project.comps().map(|(id, _)| *id).collect();
    while let Some(id) = open.last().copied() {
        let Some(comp) = project.comp(id).filter(|_| !known.contains_key(&id)) else {
            open.pop();
            continue;
        };
        let inner: Vec<ItemId> = comp.layers.iter().filter_map(|layer| layer.source.item()).filter(|item| project.comp(*item).is_some()).collect();
        let waiting: HashSet<ItemId> = inner.iter().filter(|item| !known.contains_key(item)).copied().collect();
        if waiting.is_empty() {
            let copied = inner.iter().filter_map(|item| known.get(item)).fold(comp.layers.len() as u64, |sum, more| sum.saturating_add(*more));
            known.insert(id, copied);
        } else if started.insert(id) {
            open.extend(waiting);
        } else {
            return u64::MAX;
        }
    }
    known.into_values().max().unwrap_or(0)
}

pub struct Budget {
    started: Instant,
    grown: AtomicI64,
    stop: Arc<AtomicBool>,
}

impl Budget {
    pub fn new(grown: i64, stop: Arc<AtomicBool>) -> Self {
        Self { started: Instant::now(), grown: AtomicI64::new(grown), stop }
    }

    pub fn deadline(&self) -> Instant {
        self.started + MAX_WORK
    }

    pub fn check(&self, before: &Project, after: &Project) -> Result<(), &'static str> {
        if self.started.elapsed() > MAX_WORK || self.stop.load(Ordering::Relaxed) {
            return Err(TOO_SLOW);
        }
        if std::ptr::eq(before, after) {
            return Ok(());
        }
        within_count(before, after)?;
        within_depth(before, after)?;
        let more = growth(before, after);
        if self.grown.fetch_add(more, Ordering::Relaxed) + more > MAX_GROWTH { Err(TOO_BIG) } else { Ok(()) }
    }
}

pub fn growth(before: &Project, after: &Project) -> i64 {
    let (added, removed) = exchanged(before, after);
    added - removed
}

pub fn exchanged(before: &Project, after: &Project) -> (i64, i64) {
    (weight(&delta::between(before, after)), weight(&delta::between(after, before)))
}

pub fn weight(value: &impl Serialize) -> i64 {
    struct Scale(i64);

    impl Write for Scale {
        fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
            self.0 += bytes.len() as i64;
            Ok(bytes.len())
        }

        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    let mut scale = Scale(0);
    serde_json::to_writer(&mut scale, value).map_or(i64::MAX / 4, |()| scale.0)
}

fn within_count(before: &Project, after: &Project) -> Result<(), &'static str> {
    if after.items.len() > MAX_ITEMS.max(before.items.len()) || layer_count(after) > MAX_LAYERS.max(layer_count(before)) {
        return Err(TOO_BIG);
    }
    let crowded = after.comps().any(|(id, comp)| comp.layers.len() > MAX_COMP_LAYERS.max(before.comp(*id).map_or(0, |known| known.layers.len())));
    if crowded { Err(TOO_BIG) } else { Ok(()) }
}

fn within_depth(before: &Project, after: &Project) -> Result<(), &'static str> {
    let deep = |layer: &Layer| nests_deeper(&layer.props, MAX_GROUP_DEPTH);
    let deeper = after.comps().any(|(id, comp)| {
        let old = before.comp(*id);
        !old.is_some_and(|old| std::ptr::eq(old, comp))
            && touched(old, comp).into_iter().any(|layer| deep(layer) && !old.and_then(|old| old.layer(layer.id)).is_some_and(deep))
    });
    if deeper { Err(TOO_BIG) } else { Ok(()) }
}

fn reaches_too_far(layer: &Layer) -> bool {
    let mut far = [layer.start_time, layer.in_point, layer.out_point].iter().any(|time| time.seconds().abs() > MAX_SECONDS);
    each_property(&layer.props, &mut |property| far |= property.keys.iter().any(|key| key.time.seconds().abs() > MAX_SECONDS));
    far
}

fn layer_count(project: &Project) -> usize {
    project.comps().map(|(_, comp)| comp.layers.len()).sum()
}

fn paths(footage: &Footage) -> impl Iterator<Item = &str> {
    std::iter::once(&footage.path).chain(&footage.sequence).map(String::as_str)
}

fn files_of(layer: &Layer) -> Vec<String> {
    let mut found = Vec::new();
    each_property(&layer.props, &mut |property| found.extend(values(property).filter(|text| mentions_file(property, text)).map(str::to_owned)));
    found
}

fn named_files(project: &Project) -> HashSet<String> {
    let footage = project.items.values().flat_map(|item| {
        let own = match &item.kind {
            ItemKind::Footage(footage) => Some(footage),
            _ => None,
        };
        own.into_iter().chain(item.proxy.as_ref().map(|proxy| &proxy.footage))
    });
    let mut files: HashSet<String> = footage.flat_map(paths).map(str::to_owned).collect();
    for (_, comp) in project.comps() {
        files.extend(comp.layers.iter().flat_map(files_of));
    }
    files
}

#[cfg(test)]
mod tests {
    use super::*;
    use l8engine_automation::confine::writes_files;
    use l8engine_engine::commands::scripts::RUNS_SCRIPTS;
    use serde_json::json;

    #[test]
    fn every_listed_command_exists_and_none_touches_files_or_scripts() {
        for command in SHARED {
            assert!(find_command(command).is_some(), "{command}");
            assert!(!writes_files(command) && !RUNS_SCRIPTS.contains(command), "{command}");
        }
        let mut sorted = SHARED.to_vec();
        sorted.sort_unstable();
        sorted.dedup();
        assert_eq!(sorted, SHARED);
    }

    #[test]
    fn everything_unlisted_is_closed_including_commands_added_later() {
        let specs = l8engine_engine::commands::command_specs();
        assert!(specs.len() > 2 * SHARED.len(), "{}", specs.len());
        for id in specs.iter().map(|spec| spec.id) {
            let (listed, batch) = (SHARED.contains(&id), json!({"steps":[{"command":id}]}));
            assert_eq!(allow(id, &json!({})).is_ok(), listed, "{id}");
            assert_eq!(allow(BATCH, &batch).is_ok(), listed || SELECTIONS.contains(&id), "{id} im Stapel");
            assert_eq!(place(id, &json!({})) == Place::Shared, listed, "{id} beim Gast");
        }
        for unknown in ["", "neu.befehl", "motion.future", "clip.future", "audio.future", "color.future", "renderQueue.future", "PROP.SET", "prop.set "] {
            assert!(allow(unknown, &json!({})).is_err() && allow(BATCH, &json!({"steps":[{"command":unknown}]})).is_err(), "{unknown}");
        }
        let guarded = ["audio.", "clip.", "color.", "motion.", "renderQueue.", "file.", "script.", "variants."];
        let open: Vec<&str> = SHARED.iter().copied().filter(|id| guarded.iter().any(|area| id.starts_with(area))).collect();
        assert_eq!(open, ["audio.setFades"]);
    }

    #[test]
    fn guests_never_reach_files_exports_scripts_or_settings() {
        for command in [
            "file.save",
            "file.saveAs",
            "file.import",
            "file.open",
            "file.collectFiles",
            "renderQueue.add",
            "renderQueue.render",
            "comp.saveFrameAs",
            "script.run",
            "prefs.set",
            "shortcuts.set",
            "effect.plugins.load",
            "layer.openSource",
            "layer.newModel",
            "scene3d.model",
            "scene3d.template",
            "footage.relink",
            "file.replaceFootage",
            "prop.setExpression",
            "motion.sketch",
            "keys.exponentialScale",
            "keys.wiggle",
            "keys.smooth",
            "mask.interpolate",
            "layer.addTextSelector",
            "prop.pickWhip",
            "camera.exportBlender",
            "edit.history.goto",
            "l8.workspaceRestore",
            "variants.queue",
            "engine.batch",
            "unknown.command",
        ] {
            assert!(allow(command, &json!({})).is_err(), "{command}");
            assert!(allow("engine.batch", &json!({"steps":[{"command":"prop.set"},{"command":command}]})).is_err(), "{command} im Stapel");
        }
        assert!(allow("engine.batch", &json!({"steps":[{"command":"engine.batch","params":{"steps":[]}}]})).is_err());
        assert!(allow("engine.batch", &json!({"steps":[{"command":"layer.select"},{"id":"prop.set"}]})).is_ok());
        assert!(allow("engine.batch", &json!({"steps": vec![json!({"command":"prop.set"}); MAX_STEPS + 1]})).is_err());
    }

    #[test]
    fn a_guest_keeps_looking_around_on_its_own_and_sends_only_edits() {
        for command in ["layer.select", "time.set", "comp.open", "project.summary", "l8.editorState", "prefs.set", "view.res.half", "file.open", "layer.tree"] {
            assert_eq!(place(command, &json!({})), Place::Local, "{command}");
        }
        for command in ["prop.set", "layer.newText", "edit.undo", "edit.copy", "view.addGuide"] {
            assert_eq!(place(command, &json!({})), Place::Shared, "{command}");
        }
        for command in ["file.import", "renderQueue.add", "layer.sceneEditDetection", "file.saveAs"] {
            assert!(matches!(place(command, &json!({})), Place::Refused(_)), "{command}");
        }
        assert_eq!(place("file.save", &json!({})), Place::Refused(SAVED_BY_HOST));
        assert_eq!(place("engine.batch", &json!({"steps":[{"command":"layer.select"}]})), Place::Local);
        assert_eq!(place("engine.batch", &json!({"steps":[{"command":"layer.select"},{"command":"prop.set"}]})), Place::Shared);
        assert!(matches!(place("engine.batch", &json!({"steps":[{"command":"prop.set"},{"command":"file.import"}]})), Place::Refused(_)));
    }
}
