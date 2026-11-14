import type { toReactHotkey } from "../lib/shortcuts";
import type { ShortcutBinding } from "./shortcuts";

export interface ShortcutChord {
  key: string;
  hotkey: ReturnType<typeof toReactHotkey>;
  bindings: ShortcutBinding[];
}
