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
