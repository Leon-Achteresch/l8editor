import { expect, it } from "vitest";
import { snapOffset, snapTolerance } from "./snap-edges";

it("moves the nearest edge onto the nearest target inside the tolerance", () => {
  expect(snapOffset([1.95, 3.95], [0, 2, 5], 0.1)).toBeCloseTo(0.05);
  expect(snapOffset([1.95, 4.98], [2, 5], 0.1)).toBeCloseTo(0.02);
  expect(snapOffset([1.8], [2], 0.1)).toBeNull();
  expect(snapOffset([], [2], 0.1)).toBeNull();
  expect(snapOffset([1], [], 0.1)).toBeNull();
});

it("keeps the tolerance at a fixed distance on screen", () => {
  expect(snapTolerance(800, 10)).toBeCloseTo(0.1);
  expect(snapTolerance(1600, 10)).toBeCloseTo(0.05);
  expect(snapTolerance(0, 10)).toBe(0);
  expect(snapTolerance(800, 0)).toBe(0);
});
