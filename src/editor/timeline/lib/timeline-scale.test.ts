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

it("keeps minute and hour ruler positions distinguishable in long compositions", () => {
  const minutes = timelineTicks(300, 30, 600);
  expect(minutes[0]?.label).toBe("00:00:00f");
  expect(minutes.some(tick => tick.label === "01:00:00f")).toBe(true);
  expect(new Set(minutes.map(tick => tick.label)).size).toBe(minutes.length);
  expect(timelineTicks(7200, 30, 600)[0]?.label).toBe("00:00:00:00f");
});

it("snaps a fractional final duration to a real frame before the exclusive end", () => {
  for (const [duration, rate] of [[5.01, 30], [.05, 30], [1.01, 24000 / 1001]]) {
    const time = snapTimelineTime(100, duration, rate);
    expect(time).toBeLessThan(duration);
    expect(Math.abs(time * rate - Math.round(time * rate))).toBeLessThan(1e-8);
  }
});

it("never returns invalid ruler positions for subframe or malformed dimensions", () => {
  expect(timelineTicks(.001, 30, 600).every(tick => Number.isFinite(tick.position) && tick.position >= 0 && tick.position <= 100)).toBe(true);
  for (const [duration, rate, width] of [[0, 30, 600], [-1, 30, 600], [NaN, 30, 600], [5, 0, 600], [5, Infinity, 600], [5, 30, Infinity]]) {
    expect(timelineTicks(duration, rate, width)).toEqual([]);
  }
  expect(snapTimelineTime(1, 0, 30)).toBe(0);
  expect(snapTimelineTime(1, 5, 0)).toBe(0);
});
