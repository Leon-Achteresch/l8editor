import { expect, it } from "vitest";
import { summarizeDurations, summarizePlayback } from "./playback-metrics.mjs";

const sequence = (frames, period = 1000 / 60) => frames.map((frame, index) => ({ frame, atMs: index * period, workMs: 1 }));
const measure = (draws, extra = {}) => summarizePlayback({ fps: 60, frameCount: 120, elapsedMs: 1000,
  draws, ticks: draws.map((draw) => ({ ...draw, drew: true })), unavailable: 0, ...extra });

it("accepts a complete 60 Hz sequence without mistaking floating point noise for missed deadlines", () => {
  const result = measure(sequence(Array.from({ length: 60 }, (_, index) => index)));
  expect(result.submittedFps).toBe(60);
  expect(result.minimumOneSecondFps).toBe(60);
  expect(result.strictBudgetPassed).toBe(true);
});

it("reports a missing frame even when average throughput looks sufficient", () => {
  const draws = sequence([0, 1, 3, 4], 10);
  const result = measure(draws, { elapsedMs: 40 });
  expect(result.submittedFps).toBe(100);
  expect(result.skippedFrames).toBe(1);
  expect(result.strictBudgetPassed).toBe(false);
});

it("counts a normal loop transition without inventing skipped frames", () => {
  expect(measure(sequence([118, 119, 0, 1]), { elapsedMs: 4 * 1000 / 60 }).skippedFrames).toBe(0);
});

it("rejects late frames, buffer stalls and a frozen tail", () => {
  expect(measure(sequence([0, 1], 34)).gaps.overBudget).toBe(1);
  expect(measure(sequence([0, 1]), { unavailable: 1 }).strictBudgetPassed).toBe(false);
  expect(measure(sequence([0, 1])).strictBudgetPassed).toBe(false);
});

it("keeps a slow sample visible in the maximum and deadline count", () => {
  expect(summarizeDurations([1, 2, 3, 80], 1000 / 60)).toMatchObject({ count: 4, maxMs: 80, p99Ms: 80, overBudget: 1 });
});

it("separates rounded clock readings from unambiguous deadline violations", () => {
  expect(summarizeDurations([16, 17, 18, 33], 1000 / 60, 1)).toMatchObject({ overBudget: 3, definiteOverBudget: 2 });
});
