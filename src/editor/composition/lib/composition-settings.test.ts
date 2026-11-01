import { expect, it } from "vitest";
import { compositionSettingsChanges, compositionSettingsDraft } from "./composition-settings";

const comp = { id: 1, name: "One frame", width: 640, height: 360, frameRate: 30000 / 1001, duration: 1001 / 30000, layers: [] };

it("retains exact native fractional frame rates and durations when editing another field", () => {
  const draft = { ...compositionSettingsDraft(comp), name: "Renamed" };
  expect(compositionSettingsChanges(draft, comp)).toEqual({ name: "Renamed" });
});

it.each([{ width: "3" }, { height: "30001" }, { width: "3.5" }, { frameRate: "0" }, { frameRate: "Infinity" }, { name: " " }, { duration: "0" }])("rejects invalid native settings: %j", (invalid) => {
  expect(() => compositionSettingsChanges({ ...compositionSettingsDraft(comp), ...invalid }, comp)).toThrow();
});
