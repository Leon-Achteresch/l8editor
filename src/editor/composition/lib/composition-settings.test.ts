import { expect, it } from "vitest";
import { parseCompositionSettings, compositionSettingsChanges, compositionSettingsDraft, invalidCompositionFields } from "./composition-settings";

const comp = { id: 1, name: "One frame", width: 640, height: 360, frameRate: 30000 / 1001, duration: 1001 / 30000, layers: [] };

it("retains exact native fractional frame rates and durations when editing another field", () => {
  const draft = { ...compositionSettingsDraft(comp), name: "Renamed" };
  expect(compositionSettingsChanges(draft, comp)).toEqual({ name: "Renamed" });
});

it.each([{ width: "3" }, { height: "30001" }, { width: "3.5" }, { frameRate: "0" }, { frameRate: "Infinity" }, { name: " " }, { duration: "0" }])("rejects invalid native settings: %j", (invalid) => {
  expect(() => compositionSettingsChanges({ ...compositionSettingsDraft(comp), ...invalid }, comp)).toThrow();
});

it("validates new composition timing and rejects blank dimensions", () => {
  const draft = { name: "  Launch  ", width: "1920", height: "1080", frameRate: "30", duration: "5" };
  expect(parseCompositionSettings(draft).name).toBe("Launch");
  expect(() => parseCompositionSettings({ ...draft, width: "" })).toThrow();
  expect(() => parseCompositionSettings({ ...draft, duration: "0.001" })).toThrow();
  expect(() => parseCompositionSettings({ ...draft, name: " " })).toThrow();
});

it("reports every invalid field, including too short durations next to other errors", () => {
  const draft = { name: " ", width: "2", height: "1080", frameRate: "30", duration: "0.01" };
  expect(invalidCompositionFields(draft)).toEqual(["name", "width", "duration"]);
  expect(invalidCompositionFields({ ...draft, name: "Intro", width: "1920", duration: "5" })).toEqual([]);
});
