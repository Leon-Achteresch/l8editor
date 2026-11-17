import { beforeEach, expect, it, vi } from "vitest";
import { engineCall } from "../../../../lib/engine";
import { readFontBatchPlan, fontBatchPlanSchema } from "./font-batch";
import fixture from "../test/font-batch-plan.json";

vi.mock("../../../../lib/engine", () => ({ engineCall: vi.fn() }));
const targets = fixture.targets.map(({ comp, layer, prop }) => ({ comp, layer, prop }));
beforeEach(() => { vi.mocked(engineCall).mockReset().mockResolvedValue(fixture); });
it("validates a complete native union and binds every ordered target", async () => {
  expect(await readFontBatchPlan(targets)).toEqual(fixture);
  expect(engineCall).toHaveBeenCalledExactlyOnceWith("text.fontFamilyPlan", { targets });
  await expect(readFontBatchPlan([...targets].reverse())).rejects.toThrow("anderen Auswahl");
  await expect(readFontBatchPlan([])).rejects.toThrow();
});
it.each([
  { ...fixture, targets: [fixture.targets[0], fixture.targets[0]] },
  { ...fixture, targets: [{ ...fixture.targets[0], documents: 100 }] },
  { ...fixture, sources: fixture.sources.map(s => ({ ...s, records: 999 })) },
  { ...fixture, sources: [...fixture.sources].reverse() },
  { ...fixture, sources: fixture.sources.map(s => ({ ...s, available: "yes" })) },
  { ...fixture, changedDocuments: 4 },
  { ...fixture, unexpected: 1 },
])("rejects malformed target/source/inventory relationships %j", value => expect(fontBatchPlanSchema.safeParse(value).success).toBe(false));
it("binds the requested family and exact mapping to the prepared plan including real face identities", async () => {
  const mapping = fixture.sources.map(s => ({ source: s.id, style: s.style === "Italic" ? null : "Regular" }));
  const plan = { ...fixture, targets: fixture.targets.map(t => ({ ...t, changedDocuments: 3 })), changedDocuments: 6,
    mapping: { targetFamily: "JetBrains Mono", fontFamilyMap: mapping, faces: mapping.filter(c => c.style !== null).map(c => ({ source: c.source, face: 5, instance: null })) } };
  vi.mocked(engineCall).mockResolvedValue(plan);
  expect(await readFontBatchPlan(targets, "JetBrains Mono", mapping, fixture)).toEqual(plan);
  await expect(readFontBatchPlan(targets, "Inter", mapping, fixture)).rejects.toThrow();
  expect(fontBatchPlanSchema.safeParse({ ...plan, mapping: { ...plan.mapping, faces: [] } }).success).toBe(false);
  expect(fontBatchPlanSchema.safeParse({ ...plan, changedDocuments: 1 }).success).toBe(false);
});

it("reports native string failures as actionable query errors", async () => {
  vi.mocked(engineCall).mockRejectedValueOnce("Second / Title: Textebene existiert nicht mehr.");
  await expect(readFontBatchPlan(targets)).rejects.toThrow("Second / Title");
});
