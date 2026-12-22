import { printedShortcut } from "@/editor/shortcuts/lib/keyboard-layout";
import { shortcutKeys } from "@/components/motion/lib/shortcut-keys";

const ARROWS = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
const MAC_KEYS: Record<string, string> = {
  Cmd: "⌘", Mod: "⌘", Shift: "⇧", Alt: "⌥", Ctrl: "⌃", Control: "⌃",
  Space: "␣", Enter: "↵", Backspace: "⌫", Delete: "⌦", Escape: "Esc", ...ARROWS,
};

const PC_KEYS: Record<string, string> = {
  Cmd: "Strg", Mod: "Strg", Ctrl: "Strg", Control: "Strg", Shift: "Umschalt",
  Space: "Leertaste", Enter: "Enter", Backspace: "Rücktaste", Delete: "Entf", Insert: "Einfg", Escape: "Esc",
  Home: "Pos1", End: "Ende", PageUp: "Bild ↑", PageDown: "Bild ↓", ...ARROWS,
};

export function formatCommandShortcut(hint: string | undefined, platform = globalThis.navigator?.platform) {
  if (!hint) return undefined;
  const primary = printedShortcut(hint.split(" / ")[0]);
  const symbols = /Mac|iPad|iPhone/i.test(platform ?? "") ? MAC_KEYS : PC_KEYS;
  return shortcutKeys(primary)[0]?.map(key => symbols[key] ?? key).join(" ");
}
