import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPreviewClock } from "./preview-clock";
import { previewSettingsSchema } from "./preview-plan";
import { playPreview } from "./preview-player";

let now = 0;
let id = 0;
const callbacks = new Map<number, FrameRequestCallback>();
const putImageData = vi.fn();

beforeEach(() => {
  now = 0;
  callbacks.clear();
  vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => { callbacks.delete(key); });
});
afterEach(() => vi.unstubAllGlobals());

function tick(time: number) {
  now = time;
  const pending = [...callbacks.values()];
  callbacks.clear();
  for (const callback of pending) callback(time);
}

function player(fps = 30, loop = true) {
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "getContext", { value: () => ({ putImageData }) });
  const frames = new Map<number, ImageData>(Array.from({ length: 150 }, (_, index) => [index, new ImageData(new Uint8ClampedArray(4), 1, 1)]));
  const clock = createPreviewClock();
  const onEnd = vi.fn();
  const onError = vi.fn();
  const settings = previewSettingsSchema.parse({ loop, plan: { start: 0, first: 0, end: 149, step: 1, fps } });
  const stop = playPreview({ canvas, settings, buffer: { frames, width: 1, height: 1, dispose: vi.fn() }, frameRate: fps, clock, onEnd, onError });
  return { frames, stop, clock, onEnd, onError };
}

it("presents every frame of a five-second preview at 30 fps on a 60 Hz display", () => {
  const { frames, stop, onError } = player();
  for (let sample = 1; sample < 300; sample++) tick(sample * 1000 / 60 + 0.001);
  expect(putImageData.mock.calls.map(([image]) => image)).toEqual([...frames.values()]);
  expect(stop()).toBe(149);
  expect(callbacks.size).toBe(0);
  expect(onError).not.toHaveBeenCalled();
});

it("does not slow the media clock when a display callback is delayed", () => {
  const { frames, clock, stop } = player();
  tick(1000);
  expect(putImageData).toHaveBeenLastCalledWith(frames.get(30), 0, 0);
  expect(clock.getTime()).toBe(1);
  tick(5100);
  expect(putImageData).toHaveBeenLastCalledWith(frames.get(3), 0, 0);
  stop();
});

it("finishes a non-looping preview on the last visible frame and cancels further drawing", () => {
  const { stop, onEnd } = player(30, false);
  tick(4999);
  tick(5000);
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(149);
  const draws = putImageData.mock.calls.length;
  tick(6000);
  expect(putImageData).toHaveBeenCalledTimes(draws);
  stop();
});

it("presents the final frame when backgrounding delayed every display callback until after the end", () => {
  const { frames, stop, clock, onEnd } = player(30, false);
  tick(10_000);
  expect(putImageData).toHaveBeenLastCalledWith(frames.get(149), 0, 0);
  expect(clock.getTime()).toBe(149 / 30);
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(149);
  expect(stop()).toBe(149);
});

it("limits UI clock notifications while presenting video frames independently", () => {
  const { clock, stop } = player(60);
  const listener = vi.fn();
  clock.subscribe(listener);
  for (let sample = 1; sample <= 60; sample++) tick(sample * 1000 / 60 + 0.001);
  expect(putImageData.mock.calls.length).toBeGreaterThan(55);
  expect(listener.mock.calls.length).toBeLessThanOrEqual(10);
  stop();
});
