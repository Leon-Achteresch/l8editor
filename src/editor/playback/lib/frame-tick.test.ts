import { expect, it } from "vitest";
import { dueTick } from "./frame-tick";

const PROJECT_RATES = [24_000 / 1001, 24, 25, 30_000 / 1001, 30, 50, 60_000 / 1001, 60];
const REFRESH_RATES = [54, 60, 74, 75, 120, 144];
const PHASES = [0, 0.25, 0.5, 0.82];
const JITTER_MS = 1.5;
const SECONDS = 60;
const matrix = PROJECT_RATES.flatMap((fps) => REFRESH_RATES.map((refreshHz) => [fps, refreshHz]));

function noise(seed: number) {
  let state = seed;
  return () => {
    state = state * 16_807 % 2_147_483_647;
    return (state / 2_147_483_647 * 2 - 1) * JITTER_MS;
  };
}

function play(fps: number, refreshHz: number, phase = 0, hitches: ReadonlyMap<number, number> = new Map()) {
  const period = 1000 / fps;
  const jitter = noise(1 + Math.round(phase * 100));
  const shown: number[] = [];
  const holds: number[] = [];
  const recoveries: number[] = [];
  let tick = -1;
  let early = false;
  let drift = 0;
  let skipUntil = 0;
  for (let index = 0; index < refreshHz * SECONDS; index++) {
    const hitch = hitches.get(index);
    if (hitch) skipUntil = index + hitch;
    if (index < skipUntil) continue;
    const elapsed = Math.max(0, phase * period + index * 1000 / refreshHz + jitter());
    const next = dueTick(elapsed, tick, period, early);
    if (next === tick) holds[holds.length - 1]++;
    else { shown.push(next); holds.push(1); early = next * period > elapsed; }
    if (index > 0 && index === skipUntil) recoveries.push(next - Math.floor(elapsed / period));
    tick = next;
    drift = Math.max(drift, tick * period - elapsed, elapsed - (tick + 1) * period);
  }
  const skipped = shown.reduce((sum, frame, index) => index === 0 ? sum : sum + frame - shown[index - 1] - 1, 0);
  const even = [Math.floor(refreshHz / fps + 1e-9), Math.ceil(refreshHz / fps - 1e-9)];
  const uneven = holds.slice(1, -1).filter((held) => held < even[0] || held > even[1]).length;
  return { shown, skipped, uneven, drift, recoveries };
}

it.each(matrix.filter(([fps, refreshHz]) => refreshHz > fps))("shows every frame of a %d fps project once and in order at %d Hz", (fps, refreshHz) => {
  for (const phase of PHASES) {
    const { shown, uneven, drift } = play(fps, refreshHz, phase);
    expect(shown).toEqual(shown.map((_, index) => index));
    expect(Math.abs(shown.length - fps * SECONDS)).toBeLessThanOrEqual(2);
    expect(drift).toBeLessThan(1000 / refreshHz);
    expect(uneven).toBeLessThan(shown.length * 0.02);
  }
});

it.each(matrix.filter(([fps, refreshHz]) => refreshHz <= fps))("skips only what a slower or equal display cannot show (%d fps at %d Hz)", (fps, refreshHz) => {
  for (const phase of PHASES) {
    const { shown, skipped, drift } = play(fps, refreshHz, phase);
    expect(shown).toEqual([...new Set(shown)].sort((left, right) => left - right));
    expect(skipped).toBeLessThanOrEqual(Math.ceil((fps - refreshHz) * SECONDS) + 1);
    expect(drift).toBeLessThan(1000 / refreshHz);
  }
});

it("corrects a display running 300 ppm beside the project rate only as often as needed", () => {
  const slower = play(60, 60 * (1 - 3e-4));
  expect(slower.skipped).toBeLessThanOrEqual(2);
  const faster = play(60, 60 * (1 + 3e-4));
  expect(faster.skipped).toBe(0);
  expect(faster.uneven).toBeLessThanOrEqual(2);
});

it.each(matrix)("is on time again right after a hitch (%d fps at %d Hz)", (fps, refreshHz) => {
  const hitches = new Map([[100, 3], [700, 12], [1_500, 40], [2_400, 1]]);
  for (const phase of PHASES) {
    const { recoveries, drift } = play(fps, refreshHz, phase, hitches);
    expect(recoveries).toHaveLength(4);
    for (const offset of recoveries) expect(Math.abs(offset)).toBeLessThanOrEqual(1);
    expect(drift).toBeLessThan(1000 / refreshHz);
  }
});

it("never goes back when a refresh follows right after an early frame", () => {
  expect(dueTick(28, 0, 1000 / 30, true)).toBe(0);
  expect(dueTick(30, 0, 1000 / 30, true)).toBe(1);
  expect(dueTick(32, 1, 1000 / 30, true)).toBe(1);
});

it("jumps to the due frame after a long hitch instead of playing in slow motion", () => {
  expect(dueTick(500, 3, 1000 / 30)).toBe(15);
});
