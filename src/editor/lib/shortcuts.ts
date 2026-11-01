import { parseHotkey } from "@tanstack/react-hotkeys";
import { z } from "zod";

export const shortcutTableSchema = z.object({
  preset: z.string(),
  commands: z.array(z.object({ key: z.string(), command: z.string(), label: z.string(), scope: z.string(), params: z.record(z.string(), z.unknown()).nullable().optional(), keys: z.array(z.string()) })),
});

export function toReactHotkey(shortcut: string) {
  const physical = shortcut.startsWith("Physical+");
  const source = shortcut.replace(/^Physical\+/, "").replace(/\bCmd\+/g, "Mod+").replace(/\bCtrl\+/g, "Control+");
  const parts = source.replace(/Num\+$/, "[NumpadAdd]").split("+");
  let key = parts.at(-1) ?? "";
  const numKeys: Record<string, string> = { "Num*": "NumpadMultiply", "Num+": "NumpadAdd", "Num-": "NumpadSubtract", "Num/": "NumpadDivide", "Num.": "NumpadDecimal", "NumEnter": "NumpadEnter" };
  key = numKeys[key] ?? key.replace(/^Num(\d)$/, "Numpad$1");
  parts[parts.length - 1] = key;
  if (physical || key.startsWith("Numpad")) parts[parts.length - 1] = `[${key}]`;
  return parseHotkey(parts.join("+"));
}

export function editorOwnsKeyboard() {
  const active = document.activeElement;
  if (document.querySelector('[role="dialog"], dialog[open], [role="alertdialog"], [role="menu"], [role="listbox"]')) return false;
  return !(active instanceof HTMLElement && (active.closest('input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"],[role="slider"],[role="spinbutton"]') || active.isContentEditable));
}
