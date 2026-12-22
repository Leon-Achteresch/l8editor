import { expect, it } from "vitest";
import { fontLabel, formatBytes, formatCount, handedOverBy, handoverFileName, stepPercent } from "./handover-format";

it.each([[0, "0 B"], [999, "999 B"], [2048, "2 KB"], [5_000_000, "4,8 MB"], [200 * 1024 ** 2, "200 MB"], [4.5 * 1024 ** 3, "4,5 GB"], [3 * 1024 ** 5, "3.072 TB"]])("shows %d bytes as %s", (bytes, text) => {
  expect(formatBytes(bytes)).toBe(text);
});

it("names one and many files", () => {
  expect(formatCount(1, "Datei", "Dateien")).toBe("1 Datei");
  expect(formatCount(1200, "Datei", "Dateien")).toBe("1.200 Dateien");
});

it("mentions sender and time only when they are known", () => {
  expect(handedOverBy("", 0)).toBe("");
  expect(handedOverBy("Anna", 0)).toBe("von Anna");
  expect(handedOverBy("Anna", 1_766_430_000)).toMatch(/^von Anna am 22\.12\.2025, /);
});

it("explains why a font is not included", () => {
  expect(fontLabel({ family: "Haus", reason: "license" })).toContain("Lizenz");
  expect(fontLabel({ family: "Haus", reason: "missing" })).toContain("nicht installiert");
});

it("keeps progress between 0 and 100 percent", () => {
  expect([null, { done: 0, total: 0 }, { done: 1, total: 3 }, { done: 5, total: 3 }].map(stepPercent)).toEqual([0, 100, 33, 100]);
});

it("dates the suggested file name", () => {
  expect(handoverFileName("Mein Film", "l8pack", new Date(2026, 0, 5))).toBe("Mein Film 2026-01-05.l8pack");
});
