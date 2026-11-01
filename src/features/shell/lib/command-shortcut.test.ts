import { expect, it } from "vitest";
import { formatCommandShortcut } from "./command-shortcut";

it("formats the primary chord without overflowing rows with alternate bindings", () => {
  expect(formatCommandShortcut("Cmd+Shift+S / F3")).toBe("⌘ ⇧ S");
  expect(formatCommandShortcut("Ctrl+Alt+N")).toBe("⌃ ⌥ N");
  expect(formatCommandShortcut("Physical+Cmd+P")).toBe("⌘ P");
  expect(formatCommandShortcut(undefined)).toBeUndefined();
});
