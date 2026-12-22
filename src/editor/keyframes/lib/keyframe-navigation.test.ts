import { expect, it } from "vitest";
import { keyframeDensityPath, nearestKeyframe, orderedKeyframes } from "./keyframe-navigation";
import type { PropertyKey } from "../../inspector/types/properties";

const key = (time: number): PropertyKey => ({ time, value: 0, in: "linear", out: "linear" });
const entries = (times: number[]) => orderedKeyframes(times.map(key), { start: 0, stretch: 100 });

it("draws one valid stroke per occupied overview position", () => {
  expect(keyframeDensityPath(entries([0, 2.5, 5]), 5)).toBe("M0 4V16 M500 4V16 M1000 4V16");
  expect(keyframeDensityPath(entries([1, 1.0001]), 5)).toBe("M200 4V16");
  expect(keyframeDensityPath(entries([-1, 9]), 5)).toBe("M0 4V16 M1000 4V16");
  expect(keyframeDensityPath(entries([1]), 0)).toBe("");
});

it("orders keyframes in composition time and finds the nearest one", () => {
  const ordered = orderedKeyframes([key(3), key(1)], { start: 2, stretch: 50 });
  expect(ordered.map(({ time }) => time)).toEqual([2.5, 3.5]);
  expect(nearestKeyframe(ordered, 2.9)).toBe(0);
  expect(nearestKeyframe(ordered, 3.1)).toBe(1);
  expect(nearestKeyframe([], 1)).toBe(-1);
});
