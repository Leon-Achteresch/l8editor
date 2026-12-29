import { DEFAULT_PRESET } from "../lib/shortcut-presets";
import type { ShortcutCommand, ShortcutList } from "../types/shortcut-table";

export function testCommand(key: string, keys: string[], options: Partial<ShortcutCommand> = {}): ShortcutCommand {
  return { key, command: key.split(" ")[0] ?? key, label: key, path: ["Edit"], scope: "Application", defaults: keys, keys, ...options };
}

export function testList(commands: ShortcutCommand[], preset = DEFAULT_PRESET): ShortcutList {
  return { preset, presets: [DEFAULT_PRESET], commands };
}
