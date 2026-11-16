import { expect, it } from "vitest";
import { engineCall, parseParams, snapshotSchema } from "./engine";
it("requires the native engine instead of pretending to render in the browser", async () => {
  await expect(engineCall("comp.new")).rejects.toThrow("Desktop-App");
});
it("rejects invalid command parameters and malformed native snapshots", () => {
  for (const text of ["null", "[]", "42", "broken"]) expect(() => parseParams(text)).toThrow();
  expect(parseParams('{"time":1}')).toEqual({ time: 1 });
  expect(() => snapshotSchema.parse({ project: {}, comp: null })).toThrow();
});

it("validates direct usage counts without treating missing counts as zero", () => {
  const snapshot = { project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [
    { id: 1, name: "Logo.png", type: "Footage", usageCount: 3 },
    { id: 2, name: "Unused", type: "Composition", usageCount: 0 },
    { id: 3, name: "Unknown", type: "Footage" },
  ] }, comp: null, layer: null };
  expect(snapshotSchema.parse(snapshot).project.items.map((item) => item.usageCount)).toEqual([3, 0, undefined]);
  for (const usageCount of [-1, 1.5, "3", null, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(snapshotSchema.safeParse({ ...snapshot, project: { ...snapshot.project, items: [
      { ...snapshot.project.items[0], usageCount },
    ] } }).success).toBe(false);
  }
});
