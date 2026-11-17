import { beforeEach, expect, it, vi } from "vitest";
import fixture from "../test/guide-profile.json";
import { engineCall } from "../../../lib/engine";
import { guideProfileSchema, inspectGuideProfile } from "./guide-profiles";
import { GUIDE_PROFILES_KEY, readGuideProfiles, writeGuideProfiles } from "./guide-profile-storage";

vi.mock("../../../lib/engine", () => ({ engineCall: vi.fn() }));
const profile = guideProfileSchema.parse(fixture);
const target = { id: 1, name: "Portrait", width: 1080, height: 1920 };
const snapshot = { comp: 1, revision: 12, document: fixture.document };
beforeEach(() => { localStorage.clear(); vi.mocked(engineCall).mockReset().mockResolvedValue(snapshot); });

it("roundtrips named local metadata and both native guide units without project paths", () => {
  expect(readGuideProfiles()).toEqual({ profiles: [], problem: null });
  writeGuideProfiles([profile]);
  expect(readGuideProfiles()).toEqual({ profiles: [profile], problem: null });
  expect(JSON.parse(localStorage.getItem(GUIDE_PROFILES_KEY) ?? "{}")).toEqual({ version: 1, profiles: [profile] });
});
it("validates labels, real dates, format and every guide before persisting", () => {
  for (const change of [
    { version: 0 }, { name: " " }, { platform: "" }, { platform: "x\nY" }, { usage: "unknown" },
    { reviewedOn: "2026-02-29" }, { reviewedOn: "0000-01-01" }, { reviewedOn: "2026-11-31" },
    { document: { ...profile.document, width: 0 } }, { document: { ...profile.document, guides: [] } },
    { document: { ...profile.document, guides: Array(129).fill(profile.document.guides[0]) } },
    { path: "/old/project" },
  ]) expect(guideProfileSchema.safeParse({ ...profile, ...change }).success).toBe(false);
  for (const guide of [{ vertical: true, position: -1 }, { vertical: true, position: 1081 }, { vertical: false, position: 1921 },
    { vertical: false, position: 101, percent: true }, { vertical: true, position: Infinity }, { vertical: true, position: 1, old: true }]) {
    expect(guideProfileSchema.safeParse({ ...profile, document: { ...profile.document, guides: [guide] } }).success).toBe(false);
  }
  expect(guideProfileSchema.safeParse({ ...profile, reviewedOn: "2024-02-29" }).success).toBe(true);
  const boundary = { ...profile, document: { ...profile.document, guides: [{ vertical: true, position: 0 }, { vertical: false, position: 100, percent: true }] } };
  expect(guideProfileSchema.safeParse(boundary).success).toBe(true);
});
it("rejects malformed, old, duplicate and oversized stored data without overwriting it", () => {
  for (const raw of ["{bad", "null", JSON.stringify({ version: 0, profiles: [profile] }), JSON.stringify({ version: 1, profiles: [profile, { ...profile, name: profile.name.toUpperCase() }] }), " ".repeat(256_001)]) {
    localStorage.setItem(GUIDE_PROFILES_KEY, raw);
    expect(readGuideProfiles().problem).toBeTruthy();
    expect(localStorage.getItem(GUIDE_PROFILES_KEY)).toBe(raw);
  }
  expect(() => writeGuideProfiles(Array(21).fill(profile))).toThrow();
});
it("reports unavailable storage and surfaces write errors", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("unavailable"); });
  expect(readGuideProfiles().problem).toBeTruthy();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  expect(() => writeGuideProfiles([profile])).toThrow("quota");
});
it("validates actual inspection replies and preserves a legacy missing percent flag", async () => {
  const document = { ...fixture.document, guides: [{ vertical: false, position: 25 }] };
  vi.mocked(engineCall).mockResolvedValue({ ...snapshot, document });
  expect((await inspectGuideProfile(target)).document.guides).toEqual([{ vertical: false, position: 25, percent: false }]);
  expect(engineCall).toHaveBeenCalledWith("view.guideProfile", { comp: 1 });
  vi.mocked(engineCall).mockResolvedValue(snapshot);
  await inspectGuideProfile(target, profile);
  expect(engineCall).toHaveBeenLastCalledWith("view.guideProfile", { comp: 1, profile });
});
it("rejects incomplete, stale, wrong-format, altered and empty-profile replies", async () => {
  for (const raw of [null, {}, { ...snapshot, comp: 9 }, { ...snapshot, revision: -1 }, { ...snapshot, document: { ...fixture.document, width: 720 } },
    { ...snapshot, document: { ...fixture.document, guides: [] } }, { ...snapshot, document: { ...fixture.document, guides: [{ vertical: true, position: 8 }] } }]) {
    vi.mocked(engineCall).mockResolvedValue(raw);
    await expect(inspectGuideProfile(target, profile)).rejects.toThrow();
  }
  vi.mocked(engineCall).mockRejectedValue("Komposition nicht mehr aktiv.");
  await expect(inspectGuideProfile(target)).rejects.toThrow("Komposition nicht mehr aktiv.");
});
