import { expect, it } from "vitest";
import { recordedShortcut } from "./recorded-shortcut";

const press = (key: string, code: string, modifiers: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>> = {}, graph = false) =>
  ({ key, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, getModifierState: (name: string) => graph && name === "AltGraph", ...modifiers });

it.each([
  [press("k", "KeyK", { ctrlKey: true }), "Cmd+K"],
  [press("Z", "KeyY", { ctrlKey: true, shiftKey: true }), "Cmd+Shift+Z"],
  [press("!", "Digit1", { shiftKey: true }), "Shift+1"],
  [press(" ", "Space"), "Space"],
  [press("ü", "BracketLeft"), "Physical+["],
  [press("Ä", "Quote", { ctrlKey: true, shiftKey: true }), "Physical+Cmd+Shift+'"],
  [press("-", "Slash"), "-"],
  [press(";", "Comma", { shiftKey: true }), "Physical+Shift+,"],
  [press("'", "Backslash", { shiftKey: true }), "Physical+Shift+\\"],
  [press("+", "BracketRight", { ctrlKey: true }), "Physical+Cmd+]"],
  [press("P", "KeyP", { altKey: true, shiftKey: true }), "Alt+Shift+P"],
  [press("4", "Numpad4"), "Num4"],
  [press("*", "NumpadMultiply"), "Num*"],
  [press("Delete", "Delete"), "Delete"],
  [press("F9", "F9", { shiftKey: true }), "Shift+F9"],
])("records %o", (event, keys) => {
  expect(recordedShortcut(event, false)).toEqual({ keys });
});

it("waits while only modifiers are held", () => {
  expect(recordedShortcut(press("Control", "ControlLeft", { ctrlKey: true }), false)).toBeNull();
  expect(recordedShortcut(press("AltGraph", "AltRight", { ctrlKey: true, altKey: true }), false)).toBeNull();
});

it.each([
  [press("q", "KeyQ", { ctrlKey: true }), /beendet/],
  [press("P", "KeyP", { ctrlKey: true, shiftKey: true }), /Befehlszentrale/],
  [press("F4", "F4", { altKey: true }), /schließt/],
  [press("F1", "F1"), /Begriffserklärungen/],
  [press("F6", "F6"), /Anleitung/],
  [press("@", "KeyQ", { ctrlKey: true, altKey: true }, true), /AltGr/],
  [press("Tab", "Tab", { ctrlKey: true }), /Tab/],
  [press("AudioVolumeUp", "AudioVolumeUp"), /nicht belegen/],
])("explains why %o is not possible", (event, problem) => {
  expect(recordedShortcut(event, false)).toEqual({ problem: expect.stringMatching(problem) });
});
