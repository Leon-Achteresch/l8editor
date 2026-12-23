import { expect, it } from "vitest";
import { HIGHLIGHT, POLL } from "../test/addons";
import { searchAddons } from "./addon-search";
import { clampNumber, formatNumber, isFieldShown, missingFields, nextRow } from "./addon-fields";
import { readPoint } from "./point";

const field = (id: string) => {
  const found = [...HIGHLIGHT.fields, ...POLL.fields].find((entry) => entry.id === id);
  if (!found) throw new Error(id);
  return found;
};

it("finds add-ons by name, keyword and category in any spelling", () => {
  expect(searchAddons([HIGHLIGHT, POLL], "MARKER", "")).toEqual([HIGHLIGHT]);
  expect(searchAddons([HIGHLIGHT, POLL], "umfrage", "")).toEqual([POLL]);
  expect(searchAddons([HIGHLIGHT, POLL], "marker", "Mitmachen")).toEqual([]);
  expect(searchAddons([HIGHLIGHT, POLL], "  ", "")).toHaveLength(2);
});

it("names required fields that are still empty and ignores blank rows", () => {
  expect(missingFields(HIGHLIGHT.fields, { text: " \n" })).toEqual(["Text"]);
  expect(missingFields(HIGHLIGHT.fields, { text: "Hi" })).toEqual([]);
  expect(missingFields(POLL.fields, { options: [{ text: "Ja" }, { text: " " }] })).toEqual(["Antworten"]);
  expect(missingFields(POLL.fields, { options: [{ text: "Ja" }, { text: "Nein" }] })).toEqual([]);
});

it("hides the background while the add-on lies over a video", () => {
  expect(isFieldShown(field("background"), { format: "fit" })).toBe(false);
  expect(isFieldShown(field("background"), { format: "9:16" })).toBe(true);
});

it("keeps numbers in range and formats them in German", () => {
  expect(clampNumber(field("startSpeed"), 99)).toBe(12);
  expect(clampNumber(field("startSpeed"), -1)).toBe(0.5);
  expect(formatNumber(2.5, "s")).toBe("2,5 s");
});

it("continues captions after the last one", () => {
  const cues = { ...field("options"), source: "subtitles", columns: [] };
  expect(nextRow(cues, [{ start: 0, end: 1.8 }])).toEqual({ start: 1.8, end: 3.8 });
  expect(nextRow(field("options"), [])).toEqual({ text: "", share: 0 });
});

it("reads a point safely", () => {
  expect(readPoint([2, -1])).toEqual([1, 0]);
  expect(readPoint("kaputt")).toEqual([0.5, 0.5]);
  expect(readPoint([Number.NaN, 0.25])).toEqual([0.5, 0.25]);
});
