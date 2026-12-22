import { expect, it } from "vitest";
import { summarizeGaps, summarizePacing } from "./pacing-metrics.mjs";

const ticks = Array.from({ length: 600 }, (_, index) => index * 10);
const STARTUP = [-500, 0];
const play = (count, fps, change = (draw) => draw) => [STARTUP, ...Array.from({ length: count }, (_, frame) => change([Math.ceil(frame * 1000 / fps / 10) * 10, frame], frame)).filter(Boolean)];

it("accepts playback that shows every frame at the first refresh after it is due", () => {
  expect(summarizePacing({ draws: play(120, 24), ticks }, 24)).toMatchObject({ onTime: 100, expected: 120, shown: 120 });
});

it("counts skipped and late frames against the result", () => {
  expect(summarizePacing({ draws: play(100, 25, (draw, frame) => frame === 50 ? null : draw), ticks }, 25).onTime).toBe(99);
  expect(summarizePacing({ draws: play(100, 25, ([time, frame]) => [frame === 50 ? time + 30 : time, frame]), ticks }, 25).onTime).toBe(99);
});

it("follows loops without inventing missing frames", () => {
  const draws = play(100, 25, ([time, frame]) => [time, frame % 10]);
  expect(summarizePacing({ draws, ticks }, 25)).toMatchObject({ onTime: 100, expected: 100 });
});

it("does not hide a hang behind a good average", () => {
  const result = summarizePacing({ draws: play(100, 25, ([time, frame]) => [frame >= 50 ? time + 700 : time, frame]), ticks }, 25);
  expect(result.onTime).toBe(50);
  expect(result.gapMax).toBe(740);
});

it("reports the first held frame separately instead of blaming every later one", () => {
  const draws = play(100, 25).map(([time, frame], index) => index === 0 ? [time, frame] : [time + 140, frame]);
  expect(summarizePacing({ draws, ticks }, 25)).toMatchObject({ onTime: 100, startupGapMax: 640 });
});

it("reports no ratio without frame numbers and tolerates empty runs", () => {
  expect(summarizePacing({ draws: [[-600, -1], [0, -1], [40, -1]], ticks }, 25).onTime).toBeNull();
  expect(summarizePacing({ draws: [], ticks }, 25).onTime).toBeNull();
  expect(summarizeGaps([0, 10, 20, 100])).toMatchObject({ count: 4, p50: 10, max: 80 });
});
