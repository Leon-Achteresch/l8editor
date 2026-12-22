import { expect, it, vi } from "vitest";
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

it.each([
  ["6", "-", "Digit6", "Minus"],
  ["Minus", ")", "Minus", "Digit6"],
  ["A", "q", "KeyA", "KeyQ"],
  ["OpenBracket", "ü", "BracketLeft", "Quote"],
  ["]", "+", "BracketRight", "Equal"],
  ["Backtick", "Dead", "Backquote", "Quote"],
  ["Num+", "+", "NumpadAdd", "Equal"],
])("matches the engine's physical %s position independently of the typed character", (position, key, code, otherCode) => {
  const shortcut = toReactHotkey(`Physical+Ctrl+${position}`);
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key, code, ctrlKey: true }), shortcut)).toBe(true);
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key, code: otherCode, ctrlKey: true }), shortcut)).toBe(false);
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key, code }), shortcut)).toBe(false);
});

it("follows the printed letter with Alt on Windows, where a German keyboard swaps Y and Z", () => {
  vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
  const hotkey = toReactHotkey("Alt+Z");
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key: "z", code: "KeyY", altKey: true }), hotkey)).toBe(true);
  expect(matchesKeyboardEvent(new KeyboardEvent("keydown", { key: "y", code: "KeyZ", altKey: true }), hotkey)).toBe(false);
});
