import { engineCall } from "@/editor/lib/engine";
import { DEFAULT_PRESET, OWN_PRESET, presetTemplate } from "./shortcut-presets";
import { parseShortcutFile } from "./shortcut-file";
import type { ShortcutAssignment, ShortcutList } from "../types/shortcut-table";

export async function selectPreset(name: string, presets: readonly string[]) {
  const template = presets.includes(name) ? undefined : presetTemplate(name);
  if (template) await engineCall("shortcuts.import", { preset: template });
  else await engineCall("shortcuts.preset", { op: "select", name });
}

export async function assignShortcuts({ preset }: Pick<ShortcutList, "preset">, { entry, keys, released = [] }: ShortcutAssignment) {
  if (preset === DEFAULT_PRESET) await engineCall("shortcuts.preset", { op: "new", name: OWN_PRESET });
  for (const owner of released) await engineCall("shortcuts.set", { command: owner.entry.command.key, keys: owner.remaining });
  await engineCall("shortcuts.set", { command: entry.command.key, keys });
}

export async function deletePreset(name: string) {
  const saved = parseShortcutFile(await engineCall("shortcuts.export", { preset: name }));
  await engineCall("shortcuts.preset", { op: "delete", name });
  return () => engineCall("shortcuts.import", { preset: saved });
}
