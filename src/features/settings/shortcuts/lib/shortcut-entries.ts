import { HIDDEN_COMMANDS } from "@/editor/lib/editor-command-actions";
import { unsupportedFrontendCommand } from "@/editor/lib/frontend-command-support";
import { reachableShortcut } from "@/editor/shortcuts/lib/keyboard-layout";
import { shortcutLabel } from "@/editor/shortcuts/lib/shortcut-labels";
import { toReactHotkey } from "@/editor/shortcuts/lib/shortcuts";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { templateKeys } from "./shortcut-presets";
import type { KeyboardLayout } from "@/editor/shortcuts/types/keyboard-layout";
import type { ShortcutCommand, ShortcutEntry, ShortcutFilter, ShortcutGroup, ShortcutList, ShortcutOwner } from "../types/shortcut-table";

const GROUPS: Record<string, string> = {
  File: "Datei", Edit: "Bearbeiten", Composition: "Komposition", Layer: "Ebene", Effect: "Effekt", Animation: "Animation", View: "Ansicht", "Tools & Panels": "Werkzeuge",
};
const COMMAND_GROUPS: Record<string, string> = {
  time: "Zeitmarke", keys: "Animation", anim: "Animation", prop: "Animation", layer: "Ebene", path: "Ebene", edit: "Bearbeiten", comp: "Komposition", file: "Datei", project: "Datei",
};
const GROUP_ORDER = ["Werkzeuge", "Zeitmarke", "Bearbeiten", "Datei", "Komposition", "Ebene", "Animation", "Effekt", "Ansicht", "Weitere"];
const API_ONLY = "Commands";
const APPLICATION = "Application";
const FOREIGN_WINDOWS = /^(window|help)\./;
const NATIVE_QUIT = "app.quit";

const chords = new Map<string, string>();

function chord(keys: string, layout: KeyboardLayout) {
  const reachable = reachableShortcut(keys, layout);
  let identity = chords.get(reachable);
  if (identity === undefined) {
    identity = JSON.stringify(toReactHotkey(reachable));
    chords.set(reachable, identity);
  }
  return identity;
}

function offered({ command, key, path }: ShortcutCommand) {
  if (FOREIGN_WINDOWS.test(command) || command === NATIVE_QUIT || HIDDEN_COMMANDS.has(command) || unsupportedFrontendCommand(command)) return false;
  return (path[0] !== API_ONLY && command !== "app.settings") || Boolean(shortcutLabel(key));
}

function scopesOverlap(a: string, b: string) {
  return a === b || a === APPLICATION || b === APPLICATION;
}

function sameKeys(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((keys) => b.includes(keys));
}

export function shortcutOwners(entries: readonly ShortcutEntry[], { command }: Pick<ShortcutEntry, "command">, keys: string, layout: KeyboardLayout): ShortcutOwner[] {
  const wanted = chord(keys, layout);
  return entries.flatMap((entry) => {
    if (entry.command.key === command.key || !scopesOverlap(entry.command.scope, command.scope)) return [];
    const remaining = entry.command.keys.filter((own) => chord(own, layout) !== wanted);
    return remaining.length < entry.command.keys.length ? [{ entry, remaining }] : [];
  });
}

export function shortcutEntries({ preset, commands }: Pick<ShortcutList, "preset" | "commands">, layout: KeyboardLayout): ShortcutEntry[] {
  const identify = (keys: string) => chord(keys, layout);
  const entries = commands.filter(offered).map((command): ShortcutEntry => {
    const label = shortcutLabel(command.key);
    const template = templateKeys(preset, command);
    return {
      command, label: label ?? command.label, template, changed: !sameKeys(command.keys, template), conflicts: [],
      group: (command.path[0] === API_ONLY ? COMMAND_GROUPS[command.command.split(".")[0] ?? ""] : GROUPS[command.path[0] ?? ""]) ?? "Weitere",
      menu: label ? undefined : command.path.slice(1).join(" › ") || undefined,
    };
  });
  const users = new Map<string, ShortcutEntry[]>();
  for (const entry of entries) for (const identity of new Set(entry.command.keys.map(identify))) users.set(identity, [...(users.get(identity) ?? []), entry]);
  return entries.map((entry) => {
    const others = new Set(entry.command.keys.flatMap((keys) => users.get(identify(keys)) ?? []));
    others.delete(entry);
    return { ...entry, conflicts: [...others].filter((other) => scopesOverlap(other.command.scope, entry.command.scope)).map((other) => other.label) };
  });
}

export function filterShortcuts(entries: readonly ShortcutEntry[], filter: ShortcutFilter, query: string) {
  const words = query.toLocaleLowerCase("de").split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (words.length) {
      const text = [entry.label, entry.command.label, entry.group, ...entry.command.keys.map((keys) => formatCommandShortcut(keys) ?? keys)].join(" ").toLocaleLowerCase("de");
      if (!words.every((word) => text.includes(word))) return false;
    }
    if (filter === "assigned") return words.length > 0 || entry.command.keys.length > 0 || entry.changed;
    if (filter === "changed") return entry.changed;
    return filter === "all" || entry.conflicts.length > 0;
  });
}

export function groupShortcuts(entries: readonly ShortcutEntry[]): ShortcutGroup[] {
  return GROUP_ORDER.map((title) => ({ title, entries: entries.filter((entry) => entry.group === title) })).filter((group) => group.entries.length);
}
