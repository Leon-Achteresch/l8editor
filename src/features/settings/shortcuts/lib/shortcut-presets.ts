import premiere from "../premiere-preset.json";

export const DEFAULT_PRESET = "L8 Engine Default";
export const OWN_PRESET = "Eigene Kürzel";
export const PREMIERE_PRESET: { name: string; overrides: Record<string, string[]> } = premiere;

export function presetLabel(name: string) {
  return name === DEFAULT_PRESET ? "After Effects" : name;
}

export function presetOptions(presets: readonly string[]) {
  return [...new Set([DEFAULT_PRESET, PREMIERE_PRESET.name, ...presets])].map((name) => ({ value: name, label: presetLabel(name) }));
}

export function templateKeys(preset: string, command: { key: string; defaults: readonly string[] }) {
  return (preset === PREMIERE_PRESET.name && Object.hasOwn(PREMIERE_PRESET.overrides, command.key) ? PREMIERE_PRESET.overrides[command.key] : undefined) ?? command.defaults;
}
