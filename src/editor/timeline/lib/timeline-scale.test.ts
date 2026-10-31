import { expect, it } from "vitest";
import { snapTimelineTime, timelineTicks } from "./timeline-scale";

it("keeps ruler labels on whole frames and reduces their density in narrow views", () => {
  const wide = timelineTicks(5, 30, 900);
  const narrow = timelineTicks(5, 30, 300);
  expect(narrow.length).toBeLessThan(wide.length);
  expect(wide.every((tick) => Number.isInteger(tick.frame))).toBe(true);
  expect(wide[0]).toEqual({ frame: 0, position: 0, label: "00:00f" });
  expect(narrow[1]).toEqual({ frame: 60, position: 40, label: "02:00f" });
});

it("snaps gestures to frames without leaving the composition", () => {
  expect(snapTimelineTime(1.014, 5, 30)).toBe(1);
  expect(snapTimelineTime(-10, 5, 30)).toBe(0);
  expect(snapTimelineTime(20, 5, 30)).toBe(5 - 1 / 30);
});
