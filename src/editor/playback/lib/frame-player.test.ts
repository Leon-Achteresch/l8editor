import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { playFrames } from "./frame-player";
import { createPreviewClock } from "./preview-clock";
import { createSilentClock } from "./silent-clock";
import type { PreviewSettings } from "../types/preview";

const callbacks = new Map<number, FrameRequestCallback>();
let id = 0;

beforeEach(() => {
  callbacks.clear();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => { callbacks.delete(key); });
});
afterEach(() => vi.unstubAllGlobals());

function setup(plan: Partial<PreviewSettings["plan"]> = {}, loop = false) {
  const settings: PreviewSettings = { loop, includeAudio: false, moveTimeToPreviewTime: true, resolution: "full", customResolution: 2,
    plan: { start: 0, first: 0, end: 9, step: 1, fps: 50, ...plan } };
  const ready = new Set(Array.from({ length: settings.plan.end + 1 }, (_, frame) => frame));
  const loaded = new Set(ready);
  const shown: number[] = [];
  const events = { onStall: vi.fn(), onEnd: vi.fn(), onError: vi.fn() };
  const want = vi.fn();
  const player = playFrames({ settings, frameRate: settings.plan.fps, canvas: document.createElement("canvas"), ready, clock: createPreviewClock(), media: createSilentClock(),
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
