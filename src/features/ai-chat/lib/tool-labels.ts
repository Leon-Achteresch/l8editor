import { EDITOR_COMMAND_LABELS } from "@/editor/lib/editor-command-labels";
import { FLIP_COMMAND, FLIPS } from "@/editor/lib/flip-layers";
import { PROPERTY_LABELS } from "@/editor/inspector/lib/property-labels";
import type { AiCommandStep } from "../types/ai-command-step";
import type { AiConfirmStep } from "../types/ai-confirm-step";

const COMMAND_LABELS: Readonly<Record<string, string>> = {
  ...EDITOR_COMMAND_LABELS,
  "file.import": "Dateien importieren", "file.importProject": "Projekt importieren", "file.save": "Projekt speichern", "file.saveAs": "Projekt unter neuem Namen speichern",
  "footage.relink": "Medium neu verknüpfen", "renderQueue.export": "Komposition exportieren", "renderQueue.render": "Renderliste exportieren",
  "comp.new": "Neue Komposition", "comp.settings": "Komposition ändern", "footage.missing": "Fehlende Medien suchen",
  "keys.select": "Keyframes auswählen", "keys.set": "Keyframes ändern", "prop.set": "Wert ändern", "prop.addKey": "Keyframe setzen", "time.set": "Abspielkopf setzen",
  "layer.applyTextPreset": "Textanimation", "layer.arrange": "Reihenfolge ändern", "layer.autoTrace": "Bild vektorisieren", "layer.sceneEditDetection": "Szenen erkennen",
  "addon.create": "Add-on einfügen", "addon.list": "Add-ons nachschlagen", "addon.update": "Add-on ändern", "motion.apply": "Animation anwenden", "scene3d.template": "3D-Vorlage einfügen", "scene3d.make3d": "In 3D umwandeln",
  "project.select": "Medien auswählen", "file.newCompFromSelection": "Komposition aus Medien anlegen", "file.closeProject": "Projekt schließen", "app.quit": "l8editor beenden",
  "prefs.get": "Einstellungen lesen", "prefs.set": "Einstellungen ändern", "prefs.reset": "Einstellungen zurücksetzen", "edit.purgeUndo": "Verlauf löschen", "mediaBrowser.list": "Ordner ansehen", "script.run": "Skript ausführen", "file.runScript": "Skript ausführen", "file.executeFile": "Datei ausführen",
  "layer.centerAnchor": "Ankerpunkt zentrieren", "layer.setTransform": "Position, Größe oder Drehung ändern", "text.importSrt": "Untertitel importieren",
  "layer.transform": "Ebene ausrichten oder einpassen", "layer.align": "Ebenen ausrichten", "layer.distribute": "Ebenen verteilen", "layer.setSwitch": "Schalter der Ebene ändern", "layer.setTrackMatte": "Track-Matte ändern", "layer.slip": "Inhalt der Ebene verschieben",
  "layer.fade": "Ein- und ausblenden", "layer.addShapeItem": "Form ergänzen", "layer.newPrimitive": "3D-Form", "layer.new3dPrimitive": "3D-Form", "layer.addTextAnimator": "Text animieren", "shape.newPath": "Pfad zeichnen", "shape.newShape": "Form zeichnen", "mask.new": "Neue Maske", "mask.remove": "Maske entfernen",
  "transition.apply": "Übergang einfügen", "transition.edit": "Übergang ändern", "motion.presets": "Animationen nachschlagen", "motion.state": "Animation lesen", "material.preset": "Material ändern", "material.set": "Material ändern",
  "scene3d.cameraMove": "Kamerafahrt", "scene3d.focus": "Kamera scharf stellen", "scene3d.lighting": "3D-Licht ändern", "addon.read": "Add-on lesen",
  "comp.info": "Komposition lesen", "comp.open": "Komposition öffnen", "comp.workArea": "Arbeitsbereich ändern", "comp.scale": "Komposition skalieren", "project.summary": "Projekt lesen", "project.usage": "Verwendung nachschlagen", "project.rename": "Umbenennen", "project.duplicate": "Duplizieren", "project.delete": "Aus dem Projekt löschen",
  "prop.get": "Wert lesen", "prop.reset": "Wert zurücksetzen", "prop.toggleKey": "Keyframe setzen oder entfernen", "keys.info": "Keyframes lesen", "keys.move": "Keyframes verschieben", "keys.setEase": "Tempo der Keyframes ändern", "time.go": "Abspielkopf setzen", "time.step": "Abspielkopf setzen",
  "effect.list": "Effekte nachschlagen", "effect.remove": "Effekt entfernen", "effect.duplicate": "Effekt duplizieren", "effect.reorder": "Effekte umsortieren", "effect.reset": "Effekt zurücksetzen", "effect.toggle": "Effekt ein- oder ausschalten",
  "audio.setFades": "Ton ein- und ausblenden", "audio.loudness": "Lautstärke messen", "speech.models": "Sprachmodelle lesen", "speech.model.select": "Sprachmodell wählen", "speech.model.download": "Sprachmodell laden", "speech.transcribe": "Sprache lesen", "audio.silences": "Pausen suchen", "audio.beats": "Takt suchen", "markers.set": "Marker setzen", "markers.delete": "Marker löschen", "edit.history.list": "Verlauf lesen",
  "text.fonts": "Schriften nachschlagen", "text.presets": "Textanimationen nachschlagen", "text.searchContent": "Text suchen", "text.replaceMatches": "Text ersetzen", "renderQueue.list": "Renderliste lesen",
  "layer.select": "Ebene auswählen", "layer.setBlendMode": "Füllmethode ändern", "layer.setParent": "Übergeordnete Ebene", "layer.setText": "Text ändern", "layer.timing": "Zeit der Ebene ändern",
  "engine.batch": "Mehrere Schritte ausführen", "property.set": "Wert ändern", "prop.select": "Wert auswählen", "prop.toggleAnimation": "Keyframes ein- oder ausschalten", "prop.setGroupEnabled": "Gruppe ein- oder ausblenden", "prop.removeGroup": "Gruppe löschen", "prop.duplicateGroup": "Gruppe duplizieren", "prop.renameGroup": "Gruppe umbenennen", "prop.moveGroup": "Gruppe umsortieren",
  "edit.history.goto": "Im Verlauf zurückgehen", "edit.pasteSvg": "Grafik einfügen", "edit.purge": "Zwischenspeicher leeren", "edit.label": "Etikett ändern", "project.move": "In Ordner verschieben", "project.setLabel": "Etikett ändern",
  "comp.setTimelineTracks": "Spuren ordnen", "comp.setSwitch": "Schalter der Komposition ändern", "comp.presets": "Formate nachschlagen", "audio.speechMix": "Musik unter Sprache absenken", "anim.applyPreset": "Animation anwenden", "anim.effectPresets": "Effektvorlagen nachschlagen", "anim.reveal": "Werte anzeigen",
  "keys.nudge": "Keyframes verschieben", "layer.nudge": "Ebene verschieben", "layer.create": "Neue Ebene", "layer.setComment": "Notiz an der Ebene", "layer.setMask": "Maske ändern", "layer.mask.set": "Maske ändern", "layer.mask.mode": "Maske ändern", "layer.trackMatte": "Track-Matte ändern", "layer.quality": "Qualität der Ebene ändern", "layer.style.remove": "Ebenenstil entfernen", "layer.style.toggle": "Ebenenstil ein- oder ausschalten",
  "mask.removeAll": "Alle Masken entfernen", "mask.setClosed": "Maske schließen", "mask.setVertex": "Maske ändern", "mask.moveVertices": "Maske ändern", "color.bindRole": "Farbe verknüpfen", "scene3d.model": "3D-Modell einfügen", "camera.create": "Neue Kamera", "camera.dolly": "Kamera bewegen", "camera.pan": "Kamera bewegen", "file.importLottie": "Animation importieren",
  "roto.models": "Freistell-Modelle lesen", "roto.model.select": "Freistell-Modell wählen", "roto.model.download": "Freistell-Modell laden", "roto.model.remove": "Freistell-Modell löschen", "speech.model.remove": "Sprachmodell löschen", "renderQueue.stop": "Export anhalten", "renderQueue.remove": "Aus der Renderliste entfernen", "jobs.cancel": "Vorgang abbrechen",
};
const ENDING = /\s…$/;

const TOOL_LABELS: Readonly<Record<string, string>> = {
  command_list: "Befehle nachschlagen",
  describe_command: "Befehl nachschlagen",
  command_run: "Befehl ausführen",
  command_batch: "Mehrere Schritte ausführen",
  get_project: "Projekt lesen",
  get_comp: "Komposition lesen",
  get_layer: "Ebene lesen",
  get_property: "Wert lesen",
  set_property: "Wert ändern",
  add_keyframe: "Keyframes setzen",
  add_effect: "Effekt hinzufügen",
  list_effects: "Effekte nachschlagen",
  list_fonts: "Schriften nachschlagen",
  explain_term: "Begriff nachschlagen",
  render_preview: "Vorschau prüfen",
  compare_style: "Mit der Vorlage vergleichen",
  undo: "Rückgängig machen",
  open_project: "Projekt öffnen",
  save_project: "Projekt speichern",
  run_script: "Skript ausführen",
  render_frame: "Einzelbild speichern",
  look: "Bilder ansehen",
  code_scene: "Szene rechnen",
  space: "Raum prüfen",
  transcript: "Sprache lesen",
  rough_cut: "Rohschnitt bauen",
  captions: "Untertitel setzen",
  add_graphic: "Grafik einfügen",
  check_video: "Video prüfen",
  export_video: "Video exportieren",
  save_style: "Stil speichern",
  tasks: "Aufgaben planen",
  ask_user: "Rückfrage stellen",
};

function labelIn(labels: Readonly<Record<string, string>>, name: string) {
  return Object.hasOwn(labels, name) ? labels[name] : name;
}

export function toolLabel(name: string) {
  return labelIn(TOOL_LABELS, name);
}

export function unpacked(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); }
  catch { return null; }
}

export function commandSteps(value: unknown): AiCommandStep[] {
  if (!value || typeof value !== "object") return [];
  const { command, id, params, steps }: { command?: unknown; id?: unknown; params?: unknown; steps?: unknown } = { ...value };
  const name = command ?? id;
  const list = unpacked(steps);
  const inner = name === "engine.batch" ? commandSteps(unpacked(params)) : [];
  const own = typeof name === "string" && !inner.length ? [{ id: name, params }] : inner;
  return [...own, ...(Array.isArray(list) ? list.flatMap(commandSteps) : [])];
}

function commandsIn(value: unknown) {
  return commandSteps(value).map((step) => step.id);
}

function commandLabel(id: string) {
  return labelIn(COMMAND_LABELS, id).replace(ENDING, "");
}

function stepLabel({ id, params }: AiCommandStep) {
  const values = unpacked(params);
  const op = id === FLIP_COMMAND && values && typeof values === "object" && "op" in values ? values.op : null;
  return FLIPS.find((flip) => flip.params.op === op)?.label ?? commandLabel(id);
}

export function confirmSteps(tool: string, input: unknown): AiConfirmStep[] {
  const counts = new Map<string, number>();
  for (const id of commandsIn(input)) counts.set(id, (counts.get(id) ?? 0) + 1);
  if (!counts.size) return [{ id: tool, label: toolLabel(tool), count: 1 }];
  return [...counts].map(([id, count]) => ({ id, label: commandLabel(id), count }));
}

function propertyName(path: string) {
  const id = path.split("/").at(-1)?.split("#")[0] ?? "";
  const words = id.replace(/([A-Z])/g, " $1");
  return PROPERTY_LABELS.get(words.charAt(0).toUpperCase() + words.slice(1)) ?? path;
}

export function commandNames(input: unknown): string[] {
  return [...new Set(commandSteps(input).map(stepLabel))];
}

export function toolDetail(input: unknown): string | null {
  const commands = commandNames(input);
  if (commands.length) return commands.join(", ");
  if (!input || typeof input !== "object") return null;
  if ("effect" in input && typeof input.effect === "string") return input.effect;
  return "path" in input && typeof input.path === "string" ? propertyName(input.path) : null;
}
