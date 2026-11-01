import { expect, it } from "vitest";
import { commandMatchRanges } from "./command-match";
import { shortcutKeys } from "./shortcut-keys";

it("marks every query word once and merges overlapping matches", () => {
  expect(commandMatchRanges("Neue Textebene", "text neu")).toEqual([[0, 3], [5, 9]]);
  expect(commandMatchRanges("Speichern unter", "spei speichern")).toEqual([[0, 9]]);
  expect(commandMatchRanges("Rückgängig", "xyz")).toEqual([]);
  expect(commandMatchRanges("Rückgängig", "  ")).toEqual([]);
});

it("splits formatted and raw shortcuts into separate keys and alternatives", () => {
  expect(shortcutKeys("⌘ ⇧ S")).toEqual([["⌘", "⇧", "S"]]);
  expect(shortcutKeys("Ctrl+Z / Cmd+Z")).toEqual([["Ctrl", "Z"], ["Cmd", "Z"]]);
  expect(shortcutKeys("Ctrl++")).toEqual([["Ctrl", "+"]]);
  expect(shortcutKeys("F2")).toEqual([["F2"]]);
});
