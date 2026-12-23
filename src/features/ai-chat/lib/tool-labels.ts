import { EDITOR_COMMAND_LABELS } from "@/editor/lib/editor-command-labels";
import { PROPERTY_LABELS } from "@/editor/inspector/lib/property-labels";
import type { AiConfirmStep } from "../types/ai-confirm-step";

const COMMAND_LABELS: Readonly<Record<string, string>> = {
  ...EDITOR_COMMAND_LABELS,
  "file.import": "Dateien importieren", "file.importProject": "Projekt importieren", "file.save": "Projekt speichern", "file.saveAs": "Projekt unter neuem Namen speichern",
  "footage.relink": "Medium neu verknüpfen", "renderQueue.export": "Komposition exportieren", "renderQueue.render": "Renderliste exportieren",
  "comp.new": "Neue Komposition", "comp.settings": "Komposition ändern", "footage.missing": "Fehlende Medien suchen",
  "keys.select": "Keyframes auswählen", "keys.set": "Keyframes ändern", "prop.set": "Wert ändern", "prop.addKey": "Keyframe setzen", "time.set": "Abspielkopf setzen",
  "layer.applyTextPreset": "Textanimation", "layer.arrange": "Reihenfolge ändern", "layer.autoTrace": "Bild vektorisieren", "layer.sceneEditDetection": "Szenen erkennen",
  "layer.select": "Ebene auswählen", "layer.setBlendMode": "Füllmethode ändern", "layer.setParent": "Übergeordnete Ebene", "layer.setText": "Text ändern", "layer.timing": "Zeit der Ebene ändern",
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
};

function labelIn(labels: Readonly<Record<string, string>>, name: string) {
  return Object.hasOwn(labels, name) ? labels[name] : name;
}

export function toolLabel(name: string) {
  return labelIn(TOOL_LABELS, name);
}

function unpacked(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); }
  catch { return null; }
}

function commandsIn(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const { command, id, params, steps }: { command?: unknown; id?: unknown; params?: unknown; steps?: unknown } = { ...value };
  const name = command ?? id;
  const list = unpacked(steps);
  const inner = name === "engine.batch" ? commandsIn(unpacked(params)) : [];
  const own = typeof name === "string" && !inner.length ? [name] : inner;
  return [...own, ...(Array.isArray(list) ? list.flatMap(commandsIn) : [])];
}

function commandLabel(id: string) {
  return labelIn(COMMAND_LABELS, id).replace(ENDING, "");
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

export function toolDetail(input: unknown): string | null {
  const commands = commandsIn(input).map(commandLabel);
  if (commands.length) return [...new Set(commands)].join(", ");
  if (!input || typeof input !== "object") return null;
  if ("effect" in input && typeof input.effect === "string") return input.effect;
  return "path" in input && typeof input.path === "string" ? propertyName(input.path) : null;
}
