import { expect, it } from "vitest";
import { PREVIEW_MEMORY_BYTES, previewFrameAt, previewFrames, previewSettingsSchema, previewSize } from "./preview-plan";
import { PREVIEW_MAX_PIXELS } from "./preview-limits";

const settings = previewSettingsSchema.parse({ loop: true, plan: { start: 3, end: 14, first: 8, step: 3, fps: 30 } });

it("plays from the current frame and loops the complete range without drifting off the skip grid", () => {
  expect([0, 100, 200, 300, 400, 500, 600, 700, 800].map((time) => previewFrameAt(settings, time)))
    .toEqual([8, 11, 14, 3, 6, 9, 12, 3, 6]);
  expect(previewFrames(settings)).toEqual([3, 6, 8, 9, 11, 12, 14]);
});

it("stops after holding the last frame for its full interval", () => {
  const once = { ...settings, loop: false };
  expect(previewFrameAt(once, 299)).toBe(14);
  expect(previewFrameAt(once, 300)).toBeNull();
  expect(previewFrames(once)).toEqual([8, 11, 14]);
});

it("uses elapsed time at fractional frame rates instead of accumulating timer drift", () => {
  const fractional = previewSettingsSchema.parse({ loop: true, plan: { start: 0, first: 0, end: 299, step: 1, fps: 29.97 } });
  expect(previewFrameAt(fractional, 1_000_000)).toBe(270);
});

it("preserves Full HD and honors explicit resolution choices without shrinking longer ranges", () => {
  expect(previewSize(1920, 1080, settings)).toEqual({ width: 1920, height: 1080 });
  expect(previewSize(3840, 2160, settings)).toEqual({ width: 1920, height: 1080 });
  expect(1920 * 1080 * 4 * 300).toBeGreaterThan(PREVIEW_MEMORY_BYTES);
  expect(previewSize(1920, 1080, { ...settings, resolution: "quarter" })).toEqual({ width: 480, height: 270 });
});

it("rejects invalid ranges and bounds the amount of preparation work", () => {
  for (const plan of [{ ...settings.plan, step: 0 }, { ...settings.plan, first: 100 }, { ...settings.plan, fps: Infinity }]) {
    expect(previewSettingsSchema.safeParse({ ...settings, plan }).success).toBe(false);
  }
  expect(() => previewFrames({ ...settings, plan: { start: 0, first: 0, end: 100_000, step: 1, fps: 30 } })).toThrow("Arbeitsbereich");
});

it("matches native rounding and bounds individual frames including square and narrow comps", () => {
  for (const [width, height] of [[1920, 1080], [1, 30_000], [4096, 2160], [333, 191], [4096, 4096]]) {
    const size = previewSize(width, height, settings);
    const scale = Math.min(1, Math.max(size.width, size.height) / Math.max(width, height));
    expect(size).toEqual({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) });
    expect(size.width * size.height).toBeLessThanOrEqual(PREVIEW_MAX_PIXELS);
  }
});

it("prepares exactly the unique frames visited before a loop repeats on every small skip grid", () => {
  for (const loop of [false, true]) {
    for (let step = 1; step <= 6; step++) {
      for (let first = 4; first <= 19; first++) {
        const plan = { start: 4, end: 19, first, step, fps: 25 };
        const preview = { ...settings, loop, plan };
        const visited = new Set<number>();
        for (let tick = 0; tick < 32; tick++) {
          const frame = previewFrameAt(preview, tick * step * 40);
          if (frame === null) break;
          visited.add(frame);
        }
        expect(previewFrames(preview)).toEqual([...visited].sort((a, b) => a - b));
      }
    }
  }
});

it("applies the preparation limit to unique frames across both grids", () => {
  const plan = { start: 0, end: 39_999, first: 200, step: 2, fps: 25 };
  expect(previewFrames({ ...settings, plan })).toHaveLength(20_000);
  expect(() => previewFrames({ ...settings, plan: { ...plan, first: 39_999 } })).toThrow("Arbeitsbereich");
});
