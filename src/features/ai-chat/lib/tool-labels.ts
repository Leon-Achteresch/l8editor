import { EDITOR_COMMAND_LABELS } from "@/editor/lib/editor-command-labels";
import { PROPERTY_LABELS } from "@/editor/inspector/lib/property-labels";

const COMMAND_LABELS: Readonly<Record<string, string>> = {
  ...EDITOR_COMMAND_LABELS,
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
  undo: "Rückgängig machen",
};

export function toolLabel(name: string) {
  return TOOL_LABELS[name] ?? name;
}

function commandOf(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const id = "command" in value ? value.command : "id" in value ? value.id : null;
  return typeof id === "string" ? id : null;
}

function commandsOf(input: unknown): string[] {
  if (!input || typeof input !== "object") return [];
  return ("steps" in input && Array.isArray(input.steps) ? input.steps : [input]).flatMap((step: unknown) => commandOf(step) ?? []);
}

export function commandNames(input: unknown): string | null {
  return commandsOf(input).join(", ") || null;
}

function propertyName(path: string) {
  const id = path.split("/").at(-1)?.split("#")[0] ?? "";
  const words = id.replace(/([A-Z])/g, " $1");
  return PROPERTY_LABELS.get(words.charAt(0).toUpperCase() + words.slice(1)) ?? path;
}

export function toolDetail(input: unknown): string | null {
  const commands = commandsOf(input).map((id) => COMMAND_LABELS[id]?.replace(ENDING, "") ?? id);
  if (commands.length) return [...new Set(commands)].join(", ");
  if (!input || typeof input !== "object") return null;
  if ("effect" in input && typeof input.effect === "string") return input.effect;
  return "path" in input && typeof input.path === "string" ? propertyName(input.path) : null;
}
