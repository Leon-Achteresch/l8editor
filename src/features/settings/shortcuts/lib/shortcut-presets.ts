import afterEffects from "../after-effects-preset.json";
import premiere from "../premiere-preset.json";
import type { ShortcutTemplate } from "../types/shortcut-table";

export const DEFAULT_PRESET = "L8 Engine Default";
export const OWN_PRESET = "Eigene Kürzel";
export const PREMIERE_PRESET: ShortcutTemplate = premiere;
export const AFTER_EFFECTS_PRESET: ShortcutTemplate = afterEffects;
const TEMPLATES = [AFTER_EFFECTS_PRESET, PREMIERE_PRESET];

export function presetTemplate(name: string) {
  return TEMPLATES.find((template) => template.name === name);
}

export function presetLabel(name: string) {
  return name === DEFAULT_PRESET ? "l8editor" : name;
}

export function presetOptions(presets: readonly string[]) {
  return [...new Set([DEFAULT_PRESET, ...TEMPLATES.map((template) => template.name), ...presets])].map((name) => ({ value: name, label: presetLabel(name) }));
}

export function templateKeys(preset: string, command: { key: string; defaults: readonly string[] }) {
  const overrides = presetTemplate(preset)?.overrides ?? {};
  return Object.hasOwn(overrides, command.key) ? overrides[command.key] : command.defaults;
}
