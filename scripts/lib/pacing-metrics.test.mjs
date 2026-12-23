import { expect, it } from "vitest";
import { compareWithEarlier, exitCode, judgeDrag, judgePacing, PACING_COMPARISON, quadDistance, summarizeDrag, summarizeGaps, summarizePacing } from "./pacing-metrics.mjs";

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

it("notices playback that freezes until the end of the measurement", () => {
  const result = summarizePacing({ draws: play(50, 25), ticks, until: 1960 + 2000 }, 25);
  expect(result).toMatchObject({ hangs: 1, gapMax: 2000, shown: 50 });
  expect(result.onTime).toBeLessThan(55);
  expect(summarizePacing({ draws: play(50, 25), ticks, until: 1960 + 40 }, 25)).toMatchObject({ hangs: 0, onTime: 100, skipped: 0 });
});

it("counts a frame that is skipped at the loop seam", () => {
  const draws = play(100, 25, ([time, frame]) => frame % 10 === 9 ? null : [time, frame % 10]);
  expect(summarizePacing({ draws, ticks, frames: 10 }, 25)).toMatchObject({ expected: 99, shown: 90, skipped: 9 });
});

it("reports the weakest full second", () => {
  const draws = play(100, 25, (draw, frame) => frame >= 30 && frame < 40 ? null : draw);
  expect(summarizePacing({ draws, ticks }, 25).slowestSecond).toBe(15);
  expect(summarizePacing({ draws: play(10, 25), ticks }, 25).slowestSecond).toBeNull();
});

it("measures the display before playback so that a blocked window cannot excuse late frames", () => {
  const slowTicks = [...Array.from({ length: 50 }, (_, index) => index * 10 - 1000), ...Array.from({ length: 40 }, (_, index) => index * 100)];
  const result = summarizePacing({ draws: play(100, 25, ([time, frame]) => [frame % 2 ? time + 50 : time, frame]), ticks: slowTicks, pressed: -505 }, 25);
  expect(result).toMatchObject({ refreshMs: 10, playingRefreshMs: 100, onTime: 50 });
});

const budget = { onTime: 99, hangs: 0, restartMs: 500, pixels: 0 };
const good = { project: "demo", fps: 30, phase: "cached", canvas: [1920, 1080], refreshMs: 16.67, onTime: 99.4, hangs: 0, startupMs: 120, gapP95: 34, pixels: { difference: 0 } };

it("passes playback within the budget and names every violation", () => {
  expect(judgePacing(good, budget)).toEqual({ status: "passed", reasons: [] });
  const violations = { onTime: 98.9, hangs: 1, startupMs: 900, hidden: true, pixels: { difference: 12 } };
  expect(judgePacing({ ...good, ...violations }, budget)).toMatchObject({ status: "failed", reasons: { length: 5 } });
  expect(judgePacing({ ...good, phase: "fresh", startupMs: 9_000 }, budget).status).toBe("passed");
  expect(judgePacing({ ...good, onTime: null }, budget).status).toBe("failed");
  expect(judgePacing({ ...good, refreshMs: 0 }, budget).status).toBe("failed");
  expect(judgePacing({ project: "demo", fps: 30, error: "Timed out" }, budget)).toEqual({ status: "failed", reasons: ["Timed out"] });
});

it("reports a display below the project rate as a limit, never as passed", () => {
  const slowDisplay = { ...good, fps: 60, refreshMs: 20, onTime: 60 };
  expect(judgePacing(slowDisplay, budget)).toEqual({ status: "limited", reasons: ["Bildschirm schafft nur 50 Hz, das Projekt braucht 60 FPS"] });
  expect(judgePacing({ ...slowDisplay, hangs: 2 }, budget).status).toBe("failed");
  expect(judgePacing({ ...good, fps: 60, refreshMs: 1000 / 59.94 }, budget).status).toBe("passed");
});

it("allows a drag one display period plus the timer resolution", () => {
  const drag = { fps: 30, refreshMs: 13.5, idleP95Ms: 14, timerMs: 0.1, images: { count: 300, p95: 17.1 }, changed: true, endDistance: 0, oneUndoStep: true };
  expect(judgeDrag(drag, { p95: 17 })).toEqual({ status: "passed", reasons: [] });
  expect(judgeDrag({ ...drag, images: { count: 300, p95: 17.2 } }, { p95: 17 }).status).toBe("failed");
  expect(judgeDrag({ ...drag, refreshMs: 18.4, idleP95Ms: 19, images: { count: 270, p95: 19.5 } }, { p95: 17 }).status).toBe("limited");
  expect(judgeDrag({ ...drag, refreshMs: 18.4, idleP95Ms: 19, images: { count: 270, p95: 20.2 } }, { p95: 17 }).status).toBe("failed");
  expect(judgeDrag({ ...drag, refreshMs: 40, idleP95Ms: 40, images: { count: 120, p95: 40 } }, { p95: 17 }).status).toBe("limited");
  for (const broken of [{ changed: false }, { endDistance: 0.5 }, { endDistance: null }, { oneUndoStep: false }, { images: { count: 0, p95: 0 } }]) {
    expect(judgeDrag({ ...drag, ...broken }, { p95: 17 }).status).toBe("failed");
  }
});

it("summarizes a drag from the press and sees a freeze at its end", () => {
  const draws = [[-20, -1], [50, -1], [60, -1], [70, -1]];
  expect(summarizeDrag({ draws, ticks: ticks.map((time) => time - 1000), pressed: 0, until: 400 })).toMatchObject({ firstImageMs: 50, refreshMs: 10, images: { count: 3, max: 330 } });
  expect(summarizeDrag({ draws: [], ticks, pressed: 0, until: 400 })).toMatchObject({ firstImageMs: null, images: { count: 0 } });
});

it("measures the largest corner offset between two outlines", () => {
  const quad = [[0, 0], [10, 0], [10, 10], [0, 10]];
  expect(quadDistance(quad, quad)).toBe(0);
  expect(quadDistance(quad, quad.with(2, [13, 14]))).toBe(5);
  expect(quadDistance([[NaN]], quad)).toBeNull();
});

it("compares only the same case and flags clear slowdowns", () => {
  const { phase: _phase, ...withoutPhase } = { ...good, startupMs: 100 };
  const compare = (now, before) => compareWithEarlier(now, before, PACING_COMPARISON).filter(({ worse }) => worse).map(({ label }) => label);
  expect(compare(good, [good])).toEqual([]);
  expect(compare({ ...good, startupMs: 900, onTime: 97 }, [good])).toEqual(["pünktlich", "Start"]);
  expect(compareWithEarlier(good, [{ ...good, fps: 60 }, { ...good, canvas: [960, 540] }], PACING_COMPARISON)).toEqual([]);
  expect(compareWithEarlier({ ...good, phase: "fresh" }, [withoutPhase], PACING_COMPARISON)).not.toEqual([]);
  const changes = compareWithEarlier({ ...good, startupMs: 900 }, [good], PACING_COMPARISON);
  expect(judgePacing(good, budget, changes)).toEqual({ status: "failed", reasons: ["Start schlechter als vorher: 120 → 900 ms"] });
});

it("turns verdicts into exit codes", () => {
  expect(exitCode([{ status: "passed" }])).toBe(0);
  expect(exitCode([{ status: "passed" }, { status: "limited" }])).toBe(2);
  expect(exitCode([{ status: "limited" }, { status: "failed" }])).toBe(1);
  expect(exitCode([])).toBe(1);
});
