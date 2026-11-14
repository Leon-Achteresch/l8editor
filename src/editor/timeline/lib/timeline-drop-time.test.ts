import { expect, it } from "vitest";
import { timelineDropTime } from "./timeline-drop-time";

it("preserves the pointer offset and clips negative drop times", () => {
  expect(timelineDropTime(250, 50, 500, 10, 1)).toBe(3);
  expect(timelineDropTime(0, 50, 500, 10, 1)).toBe(0);
});

it("rejects hidden targets and nonfinite geometry", () => {
  expect(timelineDropTime(100, 0, 0, 5, 0)).toBeNull();
  expect(timelineDropTime(NaN, 0, 500, 5, 0)).toBeNull();
  expect(timelineDropTime(100, 0, Infinity, 5, 0)).toBeNull();
  expect(timelineDropTime(100, 0, 500, 0, 0)).toBeNull();
});
