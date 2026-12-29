import { expect, it } from "vitest";
import { printedShortcut, reachableShortcut, shortcutPosition } from "./keyboard-layout";

const GERMAN = new Map([["BracketLeft", "ü"], ["BracketRight", "+"], ["Quote", "ä"], ["Minus", "ß"], ["Slash", "-"], ["Comma", ","], ["KeyZ", "y"], ["KeyY", "z"]]);

it("reaches US punctuation by position when the keyboard has no such key", () => {
  expect(reachableShortcut("Alt+[", GERMAN)).toBe("Physical+Alt+[");
  expect(reachableShortcut("Cmd+Shift+/", GERMAN)).toBe("Physical+Cmd+Shift+/");
  expect(reachableShortcut("Cmd+,", GERMAN)).toBe("Cmd+,");
  expect(reachableShortcut("Cmd+-", GERMAN)).toBe("Cmd+-");
  expect(reachableShortcut("Cmd+Z", GERMAN)).toBe("Cmd+Z");
  expect(reachableShortcut("Alt+[", null)).toBe("Alt+[");
});

it("prints the key as it is labelled on the keyboard", () => {
  expect(printedShortcut("Alt+[", GERMAN)).toBe("Alt+Ü");
  expect(printedShortcut("Cmd+'", GERMAN)).toBe("Cmd+Ä");
  expect(printedShortcut("Physical+-", GERMAN)).toBe("ß");
  expect(printedShortcut("Physical+Cmd+P", GERMAN)).toBe("Cmd+P");
  expect(printedShortcut("Num+", GERMAN)).toBe("Num+");
});

it("recognises one key whether it is stored by label or by position", () => {
  const position = (shortcut: string) => shortcutPosition(shortcut, false, GERMAN);
  expect(position("Physical+Cmd+]")).toBe(position("Cmd++"));
  expect(position("Physical+Shift+,")).toBe(position("Shift+,"));
  expect(position("Physical+Cmd+Y")).toBe(position("Cmd+Z"));
  expect(position("Ctrl+K")).toBe(position("Cmd+K"));
  expect(shortcutPosition("Ctrl+K", true, GERMAN)).not.toBe(shortcutPosition("Cmd+K", true, GERMAN));
  expect(position("Shift+;")).not.toBe(position("Shift+,"));
});
