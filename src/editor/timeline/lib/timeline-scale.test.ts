import { expect, it } from "vitest";
import { snapTimelineTime, timelineFrameTickSpacing, timelinePercent, timelineTicks } from "./timeline-scale";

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

const FRAME_RATES = [10, 23.976, 24, 24000 / 1001, 25, 29.97, 30000 / 1001, 30, 50, 60000 / 1001, 60, 120];
const DURATIONS = [.05, .5, 5, 5.01, 61, 600, 3700];
const TIMELINE_WIDTHS = [320, 860, 1900].flatMap((width) => [1, 2, 3, 5, 8].map((zoom) => width * zoom));

it("places a keyframe on the ruler tick of its frame at every zoom and frame rate", () => {
  for (const frameRate of FRAME_RATES) for (const duration of DURATIONS) for (const width of TIMELINE_WIDTHS) {
    for (const tick of timelineTicks(duration, frameRate, width)) {
      const keyframe = timelinePercent(tick.frame / frameRate, duration);
      expect(Math.abs(keyframe - tick.position) / 100 * width).toBeLessThan(.01);
    }
  }
});

it("draws frame ticks only on whole frames and through every label", () => {
  for (const frameRate of FRAME_RATES) for (const duration of DURATIONS) for (const width of TIMELINE_WIDTHS) {
    const spacing = timelineFrameTickSpacing(duration, frameRate, width);
    expect(spacing).toBeGreaterThan(0);
    if (spacing >= 100) continue;
    const frames = spacing / 100 * duration * frameRate;
    expect(Math.abs(frames - Math.round(frames))).toBeLessThan(1e-6);
    for (const tick of timelineTicks(duration, frameRate, width)) {
      expect(Math.abs(tick.frame / Math.round(frames) - Math.round(tick.frame / Math.round(frames)))).toBeLessThan(1e-9);
    }
  }
});

it("keeps frame ticks readable and positions finite for unusable dimensions", () => {
  expect(timelineFrameTickSpacing(5, 30, 900) / 100 * 900).toBeGreaterThanOrEqual(5);
  expect(timelineFrameTickSpacing(0, 30, 900)).toBe(100);
  expect(timelineFrameTickSpacing(5, NaN, 900)).toBe(100);
  expect(timelinePercent(1, 0)).toBe(0);
  expect(timelinePercent(NaN, 5)).toBe(0);
});
