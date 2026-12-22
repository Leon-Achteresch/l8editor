import { expect, it } from "vitest";
import { msUntilPlaythrough } from "./playthrough";
import { createRenderRate } from "./render-rate";

const order = Array.from({ length: 300 }, (_, index) => index);

it("starts at once when every frame is cached, even without a known render rate", () => {
  expect(msUntilPlaythrough({ order, ready: new Set(order), framesPerSecond: 0, playedPerSecond: 60 })).toBe(0);
});

it("never starts on a guess while the render rate is unknown", () => {
  expect(msUntilPlaythrough({ order, ready: new Set([0, 1, 2]), framesPerSecond: 0, playedPerSecond: 60 })).toBe(Infinity);
});

it("waits so long that the slow renderer still finishes every frame before it is due", () => {
  const framesPerSecond = 20;
  const wait = msUntilPlaythrough({ order, ready: new Set(), framesPerSecond, playedPerSecond: 60 });
  for (const position of order) expect((position + 1) * 1000 / framesPerSecond).toBeLessThanOrEqual(wait + position * 1000 / 60);
  expect(wait).toBeGreaterThan(9_000);
});

it("starts almost immediately when rendering outruns playback", () => {
  expect(msUntilPlaythrough({ order, ready: new Set([0]), framesPerSecond: 200, playedPerSecond: 30 })).toBeLessThan(260);
});

it("accounts for a late gap after a long cached stretch", () => {
  const ready = new Set(order.slice(0, 290));
  expect(msUntilPlaythrough({ order, ready, framesPerSecond: 5, playedPerSecond: 60 })).toBe(0);
  expect(msUntilPlaythrough({ order, ready, framesPerSecond: 1, playedPerSecond: 60 })).toBeGreaterThan(6_000);
});

it("trusts the slower of the overall and the recent render rate", () => {
  const rate = createRenderRate(0);
  expect(rate.perSecond(100)).toBe(0);
  for (let time = 100; time <= 2000; time += 100) rate.add(10, time);
  expect(rate.perSecond(2000)).toBeCloseTo(100, 0);
  expect(rate.perSecond(3000)).toBeLessThan(50);
});

const STEP_MS = 50;

function rebuffers(count: number, playedPerSecond: number, renderedPerSecond: (time: number, frame: number) => number) {
  const ready = new Set<number>();
  const rate = createRenderRate(0);
  let rendered = 0;
  let playing = false;
  let position = 0;
  let starts = 0;
  for (let time = 0; time < 600_000 && position < count; time += STEP_MS) {
    const before = ready.size;
    rendered = Math.min(count, rendered + renderedPerSecond(time, ready.size) * STEP_MS / 1000);
    for (let frame = before; frame < Math.floor(rendered); frame++) ready.add(frame);
    if (ready.size > before) rate.add(ready.size - before, time);
    if (playing) {
      position += playedPerSecond * STEP_MS / 1000;
      if (Math.floor(position) < count && !ready.has(Math.floor(position))) { playing = false; position = Math.floor(position); }
    } else {
      const remaining = Array.from({ length: count - position }, (_, index) => position + index);
      playing = msUntilPlaythrough({ order: remaining, ready, framesPerSecond: rate.perSecond(time), playedPerSecond }) <= 0;
      if (playing) starts++;
    }
  }
  expect(position).toBeGreaterThanOrEqual(count);
  return starts - 1;
}

const RANGES = [[900, 30], [1_800, 60]];

it.each(RANGES)("never buffers again when rendering is steady, speeds up or pauses regularly (%d frames at %d fps)", (count, fps) => {
  for (const rendering of [() => 20, () => 45, (time: number) => time < 10_000 ? 10 : 100, (time: number) => time < 10_000 ? 15 : 40,
    (time: number) => time % 6_000 < 3_000 ? 10 : 80, (time: number) => time % 8_000 < 2_000 ? 0 : 50]) {
    expect(rebuffers(count, fps, rendering)).toBe(0);
  }
});

it.each(RANGES)("buffers again at most once when rendering suddenly slows down (%d frames at %d fps)", (count, fps) => {
  for (const rendering of [(time: number) => time < 10_000 ? 100 : 10, (time: number) => time < 10_000 ? 70 : 20, (time: number) => time < 5_000 ? 100 : 25,
    (time: number) => time < 10_000 ? 40 : 15, (_time: number, frame: number) => frame > 450 && frame < 750 ? 12 : 60]) {
    expect(rebuffers(count, fps, rendering)).toBeLessThanOrEqual(1);
  }
});

it.each(RANGES)("buffers again at most twice when rendering changes between fast and slow every ten seconds (%d frames at %d fps)", (count, fps) => {
  expect(rebuffers(count, fps, (time) => time % 20_000 < 10_000 ? 80 : 10)).toBeLessThanOrEqual(2);
  expect(rebuffers(count, fps, (time) => time % 20_000 < 10_000 ? 10 : 80)).toBeLessThanOrEqual(2);
});
