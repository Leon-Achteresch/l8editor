import { OPEN_OVERLAY } from "@/components/motion/lib/palette-shortcut";
import { isFileDialogCommand } from "@/features/desktop/lib/file-dialogs";
import { studioAllowsShortcut } from "@/features/studio/shell/lib/preview-keys";
import { parseHotkey } from "@tanstack/react-hotkeys";
import { z } from "zod";
import { physicalKeyCode } from "./physical-key-code";

const NUMPAD_CODES = new Map<string, string>([
  ["Num*", "NumpadMultiply"], ["Num+", "NumpadAdd"], ["Num-", "NumpadSubtract"],
  ["Num/", "NumpadDivide"], ["Num.", "NumpadDecimal"], ["NumEnter", "NumpadEnter"],
]);

export const shortcutTableSchema = z.object({
  preset: z.string(),
  commands: z.array(z.object({ key: z.string(), command: z.string(), label: z.string(), scope: z.string(), params: z.record(z.string(), z.unknown()).nullable().optional(), keys: z.array(z.string()) })),
});

const KEEPS_ALT_LETTERS = /Win|Linux/i;

function platform() {
  return globalThis.navigator?.platform ?? "";
}

export function usesMacKeyboard() {
  return /Mac|iPad|iPhone/i.test(platform());
}

export function toReactHotkey(shortcut: string) {
  const physical = shortcut.startsWith("Physical+");
  const source = shortcut.replace(/^Physical\+/, "").replace(/\bCmd\+/g, "Mod+").replace(/\bCtrl\+/g, "Control+");
  const parts = source.split(/\+(?!$)/);
  const last = parts.length - 1;
  const key = parts[last];
  const position = NUMPAD_CODES.get(key) ?? key.replace(/^Num(\d)$/, "Numpad$1");
  // Option changes event.key on macOS (for example N becomes ~).
  const optionLetter = !KEEPS_ALT_LETTERS.test(platform()) && parts.includes("Alt") && /^[A-Z]$/i.test(key);
  if (physical || optionLetter || position.startsWith("Numpad") || /^Key[A-Z]$/.test(key)) {
    parts[last] = `[${physicalKeyCode(position)}]`;
  }
  return parseHotkey(parts.join("+"));
}

export function acceptsShortcutInInput(command?: string) {
  return command !== undefined && (isFileDialogCommand(command) || command === "file.newProject" || command === "app.find");
}

export function selectedClipFocused() {
  return document.activeElement?.closest(".layer-name,.layer-duration-bar,.timeline-track-clip")?.getAttribute("aria-pressed") === "true";
}

export function editorOwnsKeyboard(command?: string) {
  const active = document.activeElement;
  if (document.querySelector(OPEN_OVERLAY) || !studioAllowsShortcut(command)) return false;
  if (acceptsShortcutInInput(command)) return true;
  if (!(active instanceof HTMLElement)) return true;
  if (active.closest('input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"]') || active.isContentEditable) return false;
  return command === "edit.undo" || command === "edit.redo" || !active.closest('[role="slider"]:not(.track-trim-handle),[role="spinbutton"]');
}
