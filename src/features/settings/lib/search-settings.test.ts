import { expect, it } from "vitest";
import { SETTING_ENTRIES, searchSettings } from "./search-settings";
import { SETTINGS_SECTIONS } from "./sections";

it("finds settings by everyday words, without accents and in any order", () => {
  expect(searchSettings("ram budget").map((setting) => setting.id)).toContain("memory.layerCacheMb");
  expect(searchSettings("grosse oberflache").map((setting) => setting.id)).toEqual(["appearance.scale"]);
  expect(searchSettings("Autosave")[0]?.section).toBe("backup");
  expect(searchSettings("premiere").map((setting) => setting.id)).toEqual(["shortcuts.preset"]);
});

it("puts title matches first and returns nothing for blank or unknown text", () => {
  expect(searchSettings("cache")[0]?.title).toMatch(/cache/i);
  expect(searchSettings("   ")).toEqual([]);
  expect(searchSettings("xyzzy")).toEqual([]);
});

it("offers at least one setting in every section", () => {
  for (const section of SETTINGS_SECTIONS) expect(SETTING_ENTRIES.some(([, setting]) => setting.section === section.id), section.id).toBe(true);
});
