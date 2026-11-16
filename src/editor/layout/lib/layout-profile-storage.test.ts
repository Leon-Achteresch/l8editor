import { afterEach, expect, it, vi } from "vitest";
import { LAYOUT_PROFILES_KEY, readLayoutProfiles, writeLayoutProfiles } from "./layout-profile-storage";
import { layoutProfileSizesSchema, layoutProfilesSchema } from "./layout-profiles";

const sizes = {
  columns: { "editor-layout-main": 70, "editor-layout-inspector": 30 },
  rows: { "editor-layout-stage": 60, "editor-layout-timeline": 40 },
  stage: { "editor-layout-project": 35, "editor-layout-viewer": 65 },
};
afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

it("starts empty without migrating or altering existing current layouts", () => {
  localStorage.setItem("react-resizable-panels:l8-editor-layout-columns", JSON.stringify(sizes.columns));
  expect(readLayoutProfiles()).toEqual({ profiles: [], problem: null });
  expect(localStorage.getItem(LAYOUT_PROFILES_KEY)).toBeNull();
  expect(JSON.parse(localStorage.getItem("react-resizable-panels:l8-editor-layout-columns") ?? "")).toEqual(sizes.columns);
});

it("roundtrips several named profiles independently of current sizes", () => {
  writeLayoutProfiles([{ name: "  Text  ", sizes }, { name: "Animation", sizes: { ...sizes, rows: { "editor-layout-stage": 40, "editor-layout-timeline": 60 } } }]);
  const result = readLayoutProfiles();
  expect(result.problem).toBeNull();
  expect(result.profiles.map((profile) => profile.name)).toEqual(["Text", "Animation"]);
  expect(result.profiles[1].sizes.rows["editor-layout-timeline"]).toBe(60);
  expect(localStorage.getItem("react-resizable-panels:l8-editor-layout-columns")).toBeNull();
});

it.each(["{", "[]", '{"version":0,"profiles":[]}', '{"version":2,"profiles":[]}', '{"version":1,"profiles":[{"name":"Old","sizes":{}}]}'])("preserves incompatible local data for explicit recovery: %s", (raw) => {
  localStorage.setItem(LAYOUT_PROFILES_KEY, raw);
  expect(readLayoutProfiles().problem).not.toBeNull();
  expect(readLayoutProfiles().profiles).toEqual([]);
  expect(localStorage.getItem(LAYOUT_PROFILES_KEY)).toBe(raw);
});

it.each([-1, 101, Number.POSITIVE_INFINITY, Number.NaN, "30"])("rejects invalid percentage %s", (value) => {
  expect(layoutProfileSizesSchema.safeParse({ ...sizes, columns: { ...sizes.columns, "editor-layout-main": value } }).success).toBe(false);
});

it("rejects missing/unknown panels, invalid totals, duplicate or oversized names and oversized collections", () => {
  for (const invalid of [
    { ...sizes, stage: { "editor-layout-project": 30 } },
    { ...sizes, stage: { ...sizes.stage, oldPanel: 0 } },
    { ...sizes, columns: { "editor-layout-main": 70, "editor-layout-inspector": 40 } },
  ]) expect(layoutProfileSizesSchema.safeParse(invalid).success).toBe(false);
  for (const profiles of [
    [{ name: " ", sizes }], [{ name: "x".repeat(49), sizes }],
    [{ name: "Text", sizes }, { name: " text ", sizes }],
    Array.from({ length: 21 }, (_, index) => ({ name: String(index), sizes })),
  ]) expect(layoutProfilesSchema.safeParse({ version: 1, profiles }).success).toBe(false);
});

it("reports blocked reads and does not pretend quota failures were saved", () => {
  writeLayoutProfiles([{ name: "Text", sizes }]);
  const raw = localStorage.getItem(LAYOUT_PROFILES_KEY);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Quota exceeded", "QuotaExceededError"); });
  expect(() => writeLayoutProfiles([])).toThrow();
  expect(localStorage.getItem(LAYOUT_PROFILES_KEY)).toBe(raw);
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
  expect(readLayoutProfiles().problem).not.toBeNull();
});
