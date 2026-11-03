import { expect, it } from "vitest";
import { cutTime } from "./cut-time";

it("maps click positions to frames using the full timeline cell including zoom and scroll", () => {
  expect(cutTime(370, -30, 1000, 10, 30)).toBe(4);
  expect(cutTime(152, 100, 500, 5, 30)).toBe(16 / 30);
  expect(cutTime(100, 0, 0, 5, 30)).toBeNull();
});

it.each([
  [NaN, 0, 500, 5, 30], [100, Infinity, 500, 5, 30], [100, 0, Infinity, 5, 30],
  [100, 0, 500, NaN, 30], [100, 0, 500, 0, 30], [100, 0, 500, 5, 0], [100, 0, 500, 5, Infinity],
])("rejects invalid cut geometry and timing: %j", (x, left, width, duration, rate) => {
  expect(cutTime(x, left, width, duration, rate)).toBeNull();
});
