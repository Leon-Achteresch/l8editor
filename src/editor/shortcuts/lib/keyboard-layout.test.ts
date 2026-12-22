import { expect, it } from "vitest";
import { printedShortcut, reachableShortcut } from "./keyboard-layout";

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
