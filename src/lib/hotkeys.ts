import type { HotkeyChord } from "@tanstack/react-hotkeys";

export const hotkeys = {
  focusName: "Mod+K",
} as const satisfies Record<string, HotkeyChord>;
