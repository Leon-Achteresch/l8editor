import { expect, it } from "vitest";
import { formatCommandShortcut } from "./command-shortcut";

it("formats the primary chord without overflowing rows with alternate bindings", () => {
  expect(formatCommandShortcut("Cmd+Shift+S / F3", "MacIntel")).toBe("⌘ ⇧ S");
  expect(formatCommandShortcut("Ctrl+Alt+N", "MacIntel")).toBe("⌃ ⌥ N");
  expect(formatCommandShortcut("Physical+Cmd+P", "MacIntel")).toBe("⌘ P");
  expect(formatCommandShortcut(undefined)).toBeUndefined();
});

it.each(["Win32", "Linux x86_64"])("labels the primary modifier for %s keyboards", platform => {
  expect(formatCommandShortcut("Physical+Cmd+Shift+P", platform)).toBe("Strg Umschalt P");
  expect(formatCommandShortcut("Mod+Space", platform)).toBe("Strg Leertaste");
  expect(formatCommandShortcut("Ctrl++", platform)).toBe("Strg +");
  expect(formatCommandShortcut("Num+", platform)).toBe("Num+");
});
