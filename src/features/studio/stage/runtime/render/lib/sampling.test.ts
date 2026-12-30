import { describe, expect, it } from "vitest";
import { sampleCount, subFrames } from "./sampling";

describe("sub frames", () => {
  it("spends more on blur, never more than allowed", () => {
    expect(sampleCount(32, 0)).toBeLessThan(32);
    expect(sampleCount(32, 100)).toBe(32);
    expect(sampleCount(4, 0)).toBe(4);
    expect(sampleCount(1, 50)).toBe(1);
  });

  it("covers shutter, lens and light evenly and always the same way", () => {
    const parts = subFrames(16);
    expect(parts).toEqual(subFrames(16));
    expect(parts.map(({ time }) => time)).toEqual([...parts.map(({ time }) => time)].sort((a, b) => a - b));
    for (const name of ["lens", "key", "sky"] as const) {
      const middle = parts.reduce((sum, part) => [sum[0] + part[name][0] / 16, sum[1] + part[name][1] / 16], [0, 0]);
      expect(Math.hypot(...middle)).toBeLessThan(0.1);
      expect(parts.every((part) => Math.hypot(...part[name]) <= 1)).toBe(true);
    }
  });
});
