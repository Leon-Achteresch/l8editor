import type { FixedClock } from "../types/fixed-clock";

const FIXED_NOW = Date.UTC(2026, 0, 1, 12);
const SETUP_SEED = 0x2f6e2b1;
const UPDATE_SEED = 0x51c3a97;

export function fixClock(scope: typeof globalThis): FixedClock {
  let state = SETUP_SEED;
  const RealDate = scope.Date;
  class FixedDate extends RealDate {
    constructor(...parts: unknown[]) {
      if (parts.length === 0) super(FIXED_NOW);
      else super(...(parts as [number]));
    }

    static now() { return FIXED_NOW; }
  }
  scope.Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  scope.Date = FixedDate as DateConstructor;
  Object.defineProperty(scope.performance, "now", { value: () => 0, configurable: true });
  return { reseed: () => { state = UPDATE_SEED; } };
}
