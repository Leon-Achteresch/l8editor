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
  const stop = playPreview({ canvas, settings, buffer: { frames, width: 1, height: 1, pending: false, preparedFrames: frames.size, dispose: vi.fn() }, frameRate: fps, clock, onEnd, onError });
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

it.each([false, true])("holds the media clock through rendering or disk loading and resumes (%s)", (stored) => {
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "getContext", { value: () => ({ putImageData }) });
  const image = (value: number) => new ImageData(new Uint8ClampedArray([value, value, value, 255]), 1, 1);
  const frames = new Map([[0, image(0)]]);
  let pending = !stored;
  const clock = createPreviewClock();
  const onEnd = vi.fn();
  const onError = vi.fn();
  const settings = previewSettingsSchema.parse({ loop: false, plan: { start: 0, first: 0, end: 2, step: 1, fps: 30 } });
  const stop = playPreview({ canvas, settings, buffer: { frames, width: 1, height: 1,
    get pending() { return pending; }, get preparedFrames() { return frames.size; }, preload: stored ? vi.fn() : undefined,
    dispose: vi.fn() }, frameRate: 30, clock, onEnd, onError });
  tick(34);
  tick(80);
  expect(putImageData).toHaveBeenCalledOnce();
  expect(clock.getTime()).toBe(0);
  frames.set(1, image(1));
  tick(100);
  expect(putImageData).toHaveBeenLastCalledWith(frames.get(1), 0, 0);
  frames.set(2, image(2));
  pending = false;
  tick(134);
  expect(putImageData).toHaveBeenLastCalledWith(frames.get(2), 0, 0);
  tick(168);
  expect(onEnd).toHaveBeenCalledExactlyOnceWith(2);
  expect(onError).not.toHaveBeenCalled();
  stop();
});

it.each(["loaded", "stopped", "failed"])("suspends display callbacks during a cache wait and handles %s", async outcome => {
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "getContext", { value: () => ({ putImageData }) });
  const image = new ImageData(new Uint8ClampedArray(4), 1, 1);
  const frames = new Map([[1, image]]);
  const clock = createPreviewClock();
  const onError = vi.fn();
  const settings = previewSettingsSchema.parse({ loop: true, plan: { start: 0, first: 1, end: 1, step: 1, fps: 25 } });
  let loaded = () => {};
  let failed = (_error: Error) => {};
  const waitForFrame = vi.fn((_frame: number, _signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => { loaded = resolve; failed = reject; }));
  const stop = playPreview({ canvas, settings, buffer: { frames, width: 1, height: 1, pending: false,
    preparedFrames: 2, waitForFrame, dispose: vi.fn() }, frameRate: 25, clock, onEnd: vi.fn(), onError });

  tick(40);
  expect(waitForFrame).toHaveBeenCalledExactlyOnceWith(0, expect.any(AbortSignal));
  expect(callbacks.size).toBe(0);
  tick(540);
  expect(clock.getTime()).toBe(1 / 25);
  if (outcome === "loaded") {
    frames.set(0, image);
    loaded();
    await Promise.resolve();
    tick(560);
    expect(clock.getTime()).toBe(0);
    tick(600);
    expect(stop()).toBe(1);
    expect(onError).not.toHaveBeenCalled();
  } else {
    if (outcome === "stopped") {
      stop();
      expect(waitForFrame.mock.calls[0][1].aborted).toBe(true);
    }
    const error = new Error("Disk unavailable");
    failed(error);
    await Promise.resolve();
    if (outcome === "failed") expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    else expect(onError).not.toHaveBeenCalled();
    expect(callbacks.size).toBe(0);
    stop();
  }
});
