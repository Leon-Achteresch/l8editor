import { expect, it } from "vitest";
import { isWarpStabilizer, warpPercent, withoutWarpInternals } from "./warp-analysis";

const leaf = (path: string) => ({ path, uid: path.length, name: path, type: "number", value: 0, keys: [] });

it("recognizes the Warp Stabilizer by its parameters", () => {
  const warp = { path: "effects/#1", uid: 1, name: "Stabilisierung", children: [
    { path: "effects/#1/stabilization", uid: 2, name: "Stabilization", children: [leaf("effects/#1/stabilization/smoothness")] },
    { path: "effects/#1/advanced", uid: 3, name: "Advanced", children: [leaf("effects/#1/advanced/detailedAnalysis")] },
  ] };
  expect(isWarpStabilizer(warp)).toBe(true);
  expect(isWarpStabilizer({ path: "effects/#2", uid: 4, name: "Blur", children: [leaf("effects/#2/blurriness")] })).toBe(false);
});

it("turns progress into a bounded percentage", () => {
  expect(warpPercent(null)).toBe(0);
  expect(warpPercent({ step: 1, done: 5, total: 0, cancelled: false })).toBe(0);
  expect(warpPercent({ step: 1, done: 3, total: 12, cancelled: false })).toBe(25);
  expect(warpPercent({ step: 1, done: 20, total: 12, cancelled: false })).toBe(100);
});

it("hides the stored analysis from the property list", () => {
  const group = { path: "effects/#1", uid: 1, name: "Warp", children: [leaf("effects/#1/analysis"), leaf("effects/#1/analysisKey"), leaf("effects/#1/stabilization/smoothness")] };
  expect(withoutWarpInternals(group).children.map((node) => node.path)).toEqual(["effects/#1/stabilization/smoothness"]);
});
