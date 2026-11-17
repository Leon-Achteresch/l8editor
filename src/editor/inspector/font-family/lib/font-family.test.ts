import { beforeEach, expect, it, vi } from "vitest";
import fixture from "../test/font-family-plan.json";
import { engineCall } from "../../../lib/engine";
import { fontFamilyPlanSchema, readFontFamilyPlan } from "./font-family";

vi.mock("../../../lib/engine", () => ({ engineCall: vi.fn() }));
const target = { comp: 1, layer: 2, prop: 12 };
beforeEach(() => { vi.mocked(engineCall).mockReset().mockResolvedValue(fixture); });
it("validates the actual bounded font plan and real inventory fields without inventing styles", async () => {
  const result = await readFontFamilyPlan(target);
  expect(result.sources).toEqual(fixture.sources);
  expect(result.families.find(family => family.family === "JetBrains Mono")?.styles).toEqual(["Regular"]);
  expect(engineCall).toHaveBeenCalledExactlyOnceWith("text.fontFamilyPlan", target);
});
it("rejects partial, malformed, wrongly scoped and inconsistent plans", async () => {
  for (const raw of [null, {}, { ...fixture, comp: 2 }, { ...fixture, layer: 3 }, { ...fixture, prop: 99 }, { ...fixture, revision: -1 },
    { ...fixture, revision: Number.MAX_SAFE_INTEGER + 1 }, { ...fixture, documents: 2 }, { ...fixture, keys: 201 },
    { ...fixture, sources: [] }, { ...fixture, sources: [fixture.sources[1]] }, { ...fixture, sources: Array(33).fill(fixture.sources[0]) },
    { ...fixture, families: [] }, { ...fixture, families: [{ family: "Missing", styles: [] }] },
    { ...fixture, families: [fixture.families[0], fixture.families[0]] }, { ...fixture, sources: [{ ...fixture.sources[0], records: 0 }] },
    { ...fixture, families: [{ family: "Inter", styles: ["Regular", "Regular"] }] }, { ...fixture, sources: fixture.sources.map(source => ({ ...source, records: 4096 })) }]) {
    vi.mocked(engineCall).mockResolvedValue(raw);
    await expect(readFontFamilyPlan(target)).rejects.toThrow();
  }
});
it("rejects duplicate style sources and preserves useful native errors", async () => {
  expect(fontFamilyPlanSchema.safeParse({ ...fixture, sources: [fixture.sources[0], { ...fixture.sources[0], id: 1 }] }).success).toBe(false);
  vi.mocked(engineCall).mockRejectedValue("Aktive Textbearbeitung zuerst beenden.");
  await expect(readFontFamilyPlan(target)).rejects.toThrow("Aktive Textbearbeitung zuerst beenden.");
});
