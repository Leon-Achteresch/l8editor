import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPreviewClock } from "./preview-clock";
import { startPreview } from "./preview-run";
import { createRenderRate } from "./render-rate";
import { createSilentClock } from "./silent-clock";
import type { PreviewRunOptions } from "../types/preview";
import type { PreviewSessionOptions } from "../types/preview-session";

const { openPreviewSession, openSharedFrames, setPlaybackPriority, createAudioClock } = vi.hoisted(() => ({ openPreviewSession: vi.fn(), openSharedFrames: vi.fn(), setPlaybackPriority: vi.fn(), createAudioClock: vi.fn() }));
vi.mock("./preview-session", () => ({ openPreviewSession }));
vi.mock("./shared-frames", () => ({ openSharedFrames }));
vi.mock("./playback-priority", () => ({ setPlaybackPriority }));
vi.mock("./audio-clock", () => ({ createAudioClock }));
vi.mock("./preview-audio-context", () => ({ previewAudioContext: () => ({}), audioRouted: async () => {} }));

const callbacks = new Map<number, FrameRequestCallback>();
let id = 0;
let now = 0;

beforeEach(() => {
  now = 0;
  setPlaybackPriority.mockClear();
  callbacks.clear();
  openSharedFrames.mockResolvedValue(null);
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => { callbacks.delete(key); });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const settle = async () => { for (let turn = 0; turn < 20; turn++) await Promise.resolve(); };
const tick = async (time: number) => {
  now = time;
  const pending = [...callbacks.values()];
  callbacks.clear();
  for (const callback of pending) callback(time);
  await settle();
};

async function setup({ end = 9, loop = false, cached = [] as number[], includeAudio = false } = {}) {
  const ready = new Set(cached);
  const rate = createRenderRate();
  rate.begin(1, 0);
  const state = { finished: false, truncated: false };
  let session!: PreviewSessionOptions;
  openPreviewSession.mockImplementation(async (options: PreviewSessionOptions) => {
    session = options;
    return { width: 2, height: 2, workers: 1, ready, rate, get finished() { return state.finished; }, get truncated() { return state.truncated; },
      readFrame: async (frame: number) => new Uint8Array(16).fill(frame).buffer, readAudio: async () => new ArrayBuffer(0) };
  });
  const putImageData = vi.fn();
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "getContext", { value: (type: string) => type === "2d" ? { putImageData } : null });
  const events = { onPhase: vi.fn(), onProgress: vi.fn(), onCached: vi.fn(), onTruncated: vi.fn(), onEnd: vi.fn(), onError: vi.fn() };
  const options: PreviewRunOptions = { target: { comp: 1, frameRate: 50, width: 2, height: 2 }, canvas, clock: createPreviewClock(), signal: new AbortController().signal,
    settings: { loop, includeAudio, moveTimeToPreviewTime: true, resolution: "full", customResolution: 2, plan: { start: 0, first: 0, end, step: 1, fps: 50 } }, ...events };
  const run = await startPreview(options);
  await settle();
  const render = async (frames: number[], at: number) => {
    now = at;
    for (const frame of frames) ready.add(frame);
    rate.add(frames.length, at);
    session.onProgress();
    await settle();
  };
  const finish = async (truncated = false) => { state.finished = true; state.truncated = truncated; session.onProgress(); await settle(); };
  const shown = () => putImageData.mock.calls.map(([image]) => image.data[0]);
  return { run, render, finish, shown, ...events };
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

it("plays a fully cached range at once", async () => {
  const { shown, onPhase, onEnd } = await setup({ cached: range(0, 9) });
  expect(onPhase).toHaveBeenLastCalledWith("playing");
  for (let time = 0; time <= 200; time += 20) await tick(time);
  expect(shown()).toEqual(range(0, 9));
  expect(onEnd).toHaveBeenCalledOnce();
});

it("holds playback until a slow renderer can keep up, then never stalls", async () => {
  const { render, finish, shown, onPhase, onProgress } = await setup({ end: 199 });
  let started: number | null = null;
  for (let done = 0; done < 200; done += 5) {
    const time = 1000 + done * 40;
    await render(range(done, done + 4), time);
    if (started === null && onPhase.mock.lastCall?.[0] === "playing") started = time;
    await tick(time + 1);
  }
  expect(onProgress.mock.calls.some(([progress]) => progress.waitMs > 1000)).toBe(true);
  expect(started).toBeGreaterThan(4_000);
  await finish();
  expect(onPhase.mock.calls.map(([phase]) => phase)).toEqual(["playing"]);
  expect(shown().length).toBeGreaterThan(0);
});

it("buffers again when frames run out and resumes on its own", async () => {
  const { render, finish, onPhase, shown } = await setup({ end: 39 });
  await render(range(0, 19), 100);
  expect(onPhase).toHaveBeenLastCalledWith("playing");
  for (let time = 100; time <= 500; time += 20) await tick(time);
  expect(onPhase).toHaveBeenLastCalledWith("buffering");
  await render(range(20, 39), 5_000);
  await finish();
  expect(onPhase).toHaveBeenLastCalledWith("playing");
  for (let time = 5_020; time <= 5_500; time += 20) await tick(time);
  expect(shown()).toEqual(range(0, 39));
});

it("plays the cached part when the cache is full", async () => {
  const { render, finish, onTruncated, onEnd, onError, shown } = await setup({ end: 499 });
  await render(range(0, 4), 100);
  await finish(true);
  expect(onTruncated).toHaveBeenCalledExactlyOnceWith(0.1);
  for (let time = 200; time <= 320; time += 20) await tick(time);
  expect(shown()).toEqual(range(0, 4));
  expect(onEnd).toHaveBeenCalledOnce();
  expect(onError).not.toHaveBeenCalled();
});

it("plays on to the end of the cached part when the cache fills up during playback", async () => {
  const { render, finish, onTruncated, onEnd, shown } = await setup({ end: 39 });
  await render(range(0, 19), 100);
  await tick(100);
  await finish(true);
  expect(onTruncated).toHaveBeenCalledExactlyOnceWith(0.4);
  expect(onEnd).not.toHaveBeenCalled();
  for (let time = 120; time <= 600; time += 20) await tick(time);
  expect(shown()).toEqual(range(0, 19));
  expect(onEnd).toHaveBeenCalledOnce();
});

it("loops the cached part when the cache fills up during playback", async () => {
  const { render, finish, onEnd, onError, onPhase, shown } = await setup({ end: 39, loop: true });
  await render(range(0, 19), 100);
  await tick(100);
  await finish(true);
  for (let time = 120; time <= 1_400; time += 20) await tick(time);
  expect(shown().slice(0, 45)).toEqual([...range(0, 19), ...range(0, 19), ...range(0, 4)]);
  expect(onPhase).toHaveBeenLastCalledWith("playing");
  expect(onEnd).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
});

it("shows frames that were finished while it was buffering before the cache filled up", async () => {
  const { render, finish, onEnd, onPhase, shown } = await setup({ end: 99 });
  await render(range(0, 49), 100);
  for (let time = 100; time <= 1_140; time += 20) await tick(time);
  expect(onPhase).toHaveBeenLastCalledWith("buffering");
  await render(range(50, 51), 1_200);
  await finish(true);
  expect(onEnd).not.toHaveBeenCalled();
  for (let time = 1_220; time <= 1_400; time += 20) await tick(time);
  expect(shown()).toEqual(range(0, 51));
  expect(onEnd).toHaveBeenCalledOnce();
});

it("resets the priority when it is stopped while the shortened loop loads its sound", async () => {
  let ready = (_value: boolean) => {};
  createAudioClock.mockImplementationOnce(() => ({ ...createSilentClock(), preload: async () => true, stop: vi.fn() }))
    .mockImplementation(() => ({ ...createSilentClock(), preload: () => new Promise<boolean>((resolve) => { ready = resolve; }), stop: vi.fn() }));
  const { run, render, finish } = await setup({ end: 39, loop: true, includeAudio: true });
  await render(range(0, 19), 100);
  await tick(100);
  await finish(true);
  for (let time = 120; time <= 520; time += 20) await tick(time);
  expect(run.started()).toBe(true);
  run.stop();
  expect(setPlaybackPriority).toHaveBeenLastCalledWith(false);
  ready(true);
});

it("explains a cache that cannot even hold the first frame", async () => {
  const { finish, onError } = await setup();
  await finish(true);
  expect(onError.mock.lastCall?.[0].message).toContain("kleinere Auflösung");
});

it("reports cached ranges and stays silent after stopping", async () => {
  const { run, render, onCached, onPhase } = await setup({ end: 499 });
  await render(range(0, 2), 100);
  run.stop();
  expect(onCached).toHaveBeenLastCalledWith([[0, 2]]);
  onPhase.mockClear();
  await render(range(3, 499), 200);
  expect(onPhase).not.toHaveBeenCalled();
});

it("raises the priority only while something is playing", async () => {
  const idle = await setup({ end: 499 });
  idle.run.stop();
  expect(setPlaybackPriority).not.toHaveBeenCalled();
  const { run } = await setup({ cached: range(0, 9) });
  expect(setPlaybackPriority.mock.calls).toEqual([[true]]);
  run.stop();
  expect(setPlaybackPriority.mock.calls).toEqual([[true], [false]]);
});

it("prepares the sound early and again with the shortened range when the cache is full", async () => {
  const stop = vi.fn();
  createAudioClock.mockImplementation(() => ({ ...createSilentClock(), preload: async () => true, stop }));
  const { render, finish, onPhase } = await setup({ end: 499, loop: true, includeAudio: true });
  await render(range(0, 4), 100);
  expect(createAudioClock).toHaveBeenCalledOnce();
  expect(stop).not.toHaveBeenCalled();
  await finish(true);
  expect(stop).toHaveBeenCalledOnce();
  expect(createAudioClock.mock.lastCall?.[0].settings.plan).toMatchObject({ start: 0, first: 0, end: 4 });
  expect(onPhase).toHaveBeenLastCalledWith("playing");
});

it("does not start playing when it was stopped while the sound was loading", async () => {
  let ready = (_value: boolean) => {};
  createAudioClock.mockImplementation(() => ({ ...createSilentClock(), preload: () => new Promise<boolean>((resolve) => { ready = resolve; }) }));
  const { run, onPhase } = await setup({ cached: range(0, 9), includeAudio: true });
  run.stop();
  ready(true);
  await settle();
  expect(onPhase).not.toHaveBeenCalled();
  expect(run.started()).toBe(false);
});

it("reports the finished cache once instead of on every loaded frame", async () => {
  const { render, finish, onCached } = await setup({ end: 99, loop: true });
  await render(range(0, 99), 100);
  await finish();
  onCached.mockClear();
  for (let time = 200; time < 1_200; time += 20) await tick(time);
  expect(onCached).not.toHaveBeenCalled();
});
