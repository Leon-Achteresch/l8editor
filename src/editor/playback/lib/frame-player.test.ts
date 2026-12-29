import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAudioClock } from "./audio-clock";
import { createFakeAudio, readNumberedSamples } from "./fake-audio-context";
import { playFrames } from "./frame-player";
import { createPreviewClock } from "./preview-clock";
import { createSilentClock } from "./silent-clock";
import type { MediaClock } from "../types/media-clock";
import type { PreviewSettings } from "../types/preview";

const callbacks = new Map<number, FrameRequestCallback>();
let id = 0;

beforeEach(() => {
  callbacks.clear();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => { callbacks.delete(key); });
});
afterEach(() => vi.unstubAllGlobals());

function setup(plan: Partial<PreviewSettings["plan"]> = {}, loop = false, { frameRate, media = createSilentClock() }: { frameRate?: number; media?: MediaClock } = {}) {
  const settings: PreviewSettings = { loop, includeAudio: false, moveTimeToPreviewTime: true, resolution: "full", customResolution: 2,
    plan: { start: 0, first: 0, end: 9, step: 1, fps: 50, ...plan } };
  const ready = new Set(Array.from({ length: settings.plan.end + 1 }, (_, frame) => frame));
  const loaded = new Set(ready);
  const shown: number[] = [];
  const events = { onStall: vi.fn(), onEnd: vi.fn(), onError: vi.fn() };
  const want = vi.fn();
  const player = playFrames({ settings, frameRate: frameRate ?? settings.plan.fps, canvas: document.createElement("canvas"), ready, clock: createPreviewClock(), media,
    loader: { want, get: (frame) => loaded.has(frame) ? new Uint8Array(4) : undefined, dispose: vi.fn() },
    presenter: { prepare: vi.fn(), show: (frame) => { shown.push(frame); }, reset: vi.fn(), dispose: vi.fn() }, ...events });
  const at = (time: number) => {
    const pending = [...callbacks.values()];
    callbacks.clear();
    for (const callback of pending) callback(time);
  };
  return { player, ready, loaded, shown, want, at, ...events };
}

it("shows every frame once at the project rate and ends after the last one had its full duration", () => {
  const { at, shown, onEnd } = setup();
  for (let time = 1000; time <= 1190; time += 10) at(time);
  expect(shown).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(onEnd).not.toHaveBeenCalled();
  at(1200);
  expect(onEnd).toHaveBeenCalledOnce();
  expect(callbacks.size).toBe(0);
});

it("starts inside the range and loops back to its start without a pause", () => {
  const { at, shown } = setup({ first: 7 }, true);
  for (let time = 0; time < 120; time += 20) at(time);
  expect(shown).toEqual([7, 8, 9, 0, 1, 2]);
});

it("plays a loop of a single frame without ending", () => {
  const { at, onEnd, player } = setup({ end: 0 }, true);
  for (let time = 0; time < 500; time += 20) at(time);
  expect(onEnd).not.toHaveBeenCalled();
  expect(player.frame).toBe(0);
});

it("pauses media time at an unrendered frame and continues there", () => {
  const { at, shown, ready, loaded, onStall, player } = setup();
  ready.delete(2);
  loaded.delete(2);
  for (const time of [0, 20, 40]) at(time);
  expect(onStall).toHaveBeenCalledOnce();
  expect(callbacks.size).toBe(0);
  ready.add(2);
  loaded.add(2);
  player.resume();
  at(900);
  at(920);
  expect(shown).toEqual([0, 1, 2, 3]);
  expect(player.dropped).toBe(0);
});

it("skips a frame that loads too late instead of slowing down", () => {
  const { at, shown, loaded, player, onStall } = setup();
  loaded.delete(2);
  for (const time of [0, 20, 40, 60, 80]) at(time);
  expect(shown).toEqual([0, 1, 3, 4]);
  expect(player.dropped).toBe(1);
  expect(onStall).not.toHaveBeenCalled();
});

it("catches up after the window was in the background", () => {
  const { at, shown } = setup({ end: 499 });
  at(0);
  at(5000);
  expect(shown).toEqual([0, 250]);
});

it("ends on the last frame of the range even when a hitch swallows it", () => {
  const { at, shown, onEnd, player } = setup({ first: 3, end: 5, fps: 10 });
  at(0);
  at(400);
  expect(shown).toEqual([3]);
  expect(onEnd).toHaveBeenCalledOnce();
  expect(player.frame).toBe(5);
});

it("requests only rendered frames in play order", () => {
  const { at, want, ready } = setup({ end: 4 }, true);
  ready.delete(3);
  at(0);
  expect(want.mock.lastCall?.[0].slice(0, 5)).toEqual([0, 1, 2, 4, 0]);
});

it("recovers from a hitch that is longer than the loaded window", () => {
  const { at, shown, loaded, want, player, onStall } = setup({ end: 499 });
  const onlyWanted = () => { loaded.clear(); for (const frame of want.mock.lastCall?.[0].slice(0, 8) ?? []) loaded.add(frame); };
  at(0);
  onlyWanted();
  at(20);
  onlyWanted();
  at(1000);
  expect(shown).toEqual([0, 1]);
  expect(want.mock.lastCall?.[0][0]).toBe(50);
  onlyWanted();
  at(1020);
  onlyWanted();
  at(1040);
  expect(shown).toEqual([0, 1, 51, 52]);
  expect(player.upcoming(2)).toEqual([52, 53]);
  expect(onStall).not.toHaveBeenCalled();
});

const jitter = (index: number) => Math.sin(index * 12.9898) * 1.5;

function refresh(at: (time: number) => void, refreshHz: number, seconds: number, hitches: readonly number[] = []) {
  for (let index = 0; index < refreshHz * seconds; index++) {
    if (hitches.some((hitch) => index > hitch && index < hitch + 9)) continue;
    at(1_000 + index * 1000 / refreshHz + jitter(index));
  }
}

it.each([24_000 / 1001, 25, 30_000 / 1001, 50, 60_000 / 1001, 60].flatMap((fps) => [60.02, 75, 144].map((refreshHz) => [fps, refreshHz])))("plays a minute at %d fps on a %d Hz display without dropping a frame", (fps, refreshHz) => {
  const { at, shown, player } = setup({ fps, end: Math.ceil(fps * 61) });
  refresh(at, refreshHz, 60);
  expect(shown).toEqual(shown.map((_, index) => index));
  expect(Math.abs(shown.length - fps * 60)).toBeLessThanOrEqual(2);
  expect(player.dropped).toBe(0);
});

it("drops only the frames of the hitches themselves and is on time right after", () => {
  const { at, shown, player } = setup({ fps: 30, end: 1_900 });
  refresh(at, 60, 60, [200, 900, 2_500]);
  expect(player.dropped).toBeGreaterThan(0);
  expect(player.dropped).toBeLessThanOrEqual(3 * 5);
  expect(Math.abs((shown.at(-1) ?? 0) - 30 * 60)).toBeLessThanOrEqual(2);
});

it.each([[0, 1], [1, 1], [2, 1], [2, 2], [5, 3], [6, 4]])("loops a range ending at frame %d with step %d evenly for a minute", (end, step) => {
  const { at, shown, player, onEnd } = setup({ fps: 24_000 / 1001, end, step }, true);
  refresh(at, 60, 60);
  const pass = Array.from({ length: Math.floor(end / step) + 1 }, (_, index) => index * step);
  expect(shown).toEqual(shown.map((_, index) => pass[index % pass.length]));
  expect(Math.abs(shown.length - 60 * 24_000 / 1001 / step)).toBeLessThanOrEqual(2);
  expect(player.dropped).toBe(0);
  expect(onEnd).not.toHaveBeenCalled();
});

it.each([1, 2, 3])("gives each frame of a %d frame range its full duration before ending", (count) => {
  const { at, shown, onEnd } = setup({ fps: 25, end: count - 1 });
  for (let time = 0; time < count * 40 - 10; time += 10) at(time);
  expect(shown).toEqual(Array.from({ length: count }, (_, index) => index));
  expect(onEnd).not.toHaveBeenCalled();
  at(count * 40);
  expect(onEnd).toHaveBeenCalledOnce();
});

it("plays a rounded preview rate at the exact project rate", () => {
  const { at, shown } = setup({ fps: 23.98, end: 20_000 }, false, { frameRate: 24_000 / 1001 });
  at(0);
  at(600_000);
  expect(shown.at(-1)).toBe(Math.floor(600 * 24_000 / 1001));
});

it.each([{ fps: 30_000 / 1001, first: 10, end: 47 }, { fps: 60_000 / 1001, first: 0, end: 2 }, { fps: 25, first: 3, end: 40, step: 3 }])("shows the frame whose sound is heard while looping %o", async (plan) => {
  vi.useFakeTimers({ toFake: ["performance", "setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
  vi.advanceTimersByTime(3_000);
  const fake = createFakeAudio({ ppm: 200, jitterMs: 2, sampleRate: 44_100 });
  const whole = { start: 0, step: 1, ...plan };
  const media = createAudioClock({ context: fake.context, frameRate: plan.fps, onError: vi.fn(), read: async (start, frames, rate) => readNumberedSamples(start, frames, rate),
    settings: { loop: true, includeAudio: true, moveTimeToPreviewTime: true, resolution: "full", customResolution: 2, plan: whole } });
  const preloading = media.preload();
  await vi.advanceTimersByTimeAsync(500);
  await preloading;
  const { at, player, onStall } = setup(plan, true, { media });
  const played = (plan.end - (plan.end % whole.step) + whole.step) * 1000 / plan.fps;
  for (let index = 0; index < 75 * 40; index++) {
    await vi.advanceTimersByTimeAsync(1000 / 75);
    at(performance.now());
    const heard = fake.heardMediaMs();
    if (index < 30 || heard === null) continue;
    const shift = heard - player.frame * 1000 / plan.fps;
    const outside = [shift - played, shift, shift + played].map((time) => Math.max(0, -time, time - whole.step * 1000 / plan.fps));
    expect(Math.min(...outside)).toBeLessThan(1000 / 75);
  }
  expect(onStall).not.toHaveBeenCalled();
  vi.useRealTimers();
}, 30_000);
