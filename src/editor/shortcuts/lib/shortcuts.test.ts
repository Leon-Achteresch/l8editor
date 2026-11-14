import { expect, it } from "vitest";
import { matchesKeyboardEvent } from "@tanstack/react-hotkeys";
import { toReactHotkey } from "./shortcuts";
it("translates engine modifiers and distinguishes keypad from top-row digits", () => {
  expect(toReactHotkey("Cmd+Shift+D").shift).toBe(true);
  expect(toReactHotkey("Ctrl+Alt+ArrowRight").ctrl).toBe(true);
  const keypad = toReactHotkey("Num0");
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key: "0", code: "Numpad0" }), keypad)).toBe(true);
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key: "0", code: "Digit0" }), keypad)).toBe(false);
  expect(toReactHotkey("Physical+KeyQ").code).toBe("KeyQ");
});

it("matches Alt letter shortcuts by physical key when macOS changes the character", () => {
  const hotkey = toReactHotkey("Alt+Shift+P");
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key: "∏", code: "KeyP", altKey: true, shiftKey: true }), hotkey)).toBe(true);
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key: "P", code: "KeyQ", altKey: true, shiftKey: true }), hotkey)).toBe(false);
});
