import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPreviewRaster } from "./preview-raster";
import type { PreviewBuffer, PreviewBufferFrame } from "../types/preview";

beforeEach(() => {
  vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
});
afterEach(() => vi.unstubAllGlobals());

it("restores exact pixels for sequential playback, skipped frames, seeks and loops", () => {
  const frames = new Map<number, PreviewBufferFrame>();
  const expected = new Map<number, Uint8ClampedArray>();
  let pixels = new Uint8ClampedArray(4 * 2 * 4);
  for (let frame = 0; frame < 10; frame++) {
    pixels = pixels.slice();
    const offset = frame % 8 * 4;
    const changed = new Uint8ClampedArray([frame, 31, 52, 255]);
    pixels.set(changed, offset);
    expected.set(frame, pixels);
    frames.set(frame, frame % 4 === 0 ? new ImageData(pixels, 4, 2) : {
      frame, sourceFrame: frame - 1, width: 4, height: 2, patches: [{ offset, rgba: changed }],
    });
  }
  const buffer: PreviewBuffer = { frames, width: 4, height: 2, pending: false, preparedFrames: frames.size, dispose: () => frames.clear() };
  const raster = createPreviewRaster(buffer);
  for (const frame of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 7, 2, 9, 1, 1]) {
    expect(raster(frame).data).toEqual(expected.get(frame));
  }
  const working = raster(1);
  expect(raster(2)).toBe(working);
  expect(raster(3)).toBe(working);
  for (const [frame, source] of frames) {
    if ("data" in source) expect(source.data).toEqual(expected.get(frame));
  }
  buffer.dispose();
  expect(() => raster(0)).toThrow("fehlt");
});

it("rejects missing and cyclic frame dependencies", () => {
  const frames = new Map<number, PreviewBufferFrame>([[1, {
    frame: 1, sourceFrame: 0, width: 1, height: 1, patches: [],
  }]]);
  const raster = createPreviewRaster({ frames, width: 1, height: 1, pending: false, preparedFrames: frames.size, dispose: vi.fn() });
  expect(() => raster(1)).toThrow("Referenzbild");
  frames.set(0, { frame: 0, sourceFrame: 1, width: 1, height: 1, patches: [] });
  expect(() => raster(1)).toThrow("Vorschauverknüpfung");
});
