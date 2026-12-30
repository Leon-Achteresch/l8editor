import { expect, it } from "vitest";
import { isSilent } from "./is-silent";

const RATE = 16_000;
const amplitude = (db: number) => 10 ** (db / 20) * Math.SQRT2;
const tone = (seconds: number, level: (second: number) => number) =>
  Float32Array.from({ length: seconds * RATE }, (_, at) => amplitude(level(at / RATE)) * Math.sin(at * 0.17));

it("finds nothing in silence, soft noise, steady noise and a single click", () => {
  expect(isSilent(new Float32Array(RATE), RATE)).toBe(true);
  expect(isSilent(new Float32Array(), RATE)).toBe(true);
  expect(isSilent(tone(4, () => -62), RATE)).toBe(true);
  expect(isSilent(tone(4, () => -42), RATE)).toBe(true);
  expect(isSilent(tone(4, (second) => second > 2 && second < 2.06 ? -12 : -65), RATE)).toBe(true);
});

it("hears quiet speech, one word in a long pause and speech without a pause", () => {
  expect(isSilent(tone(4, (second) => second % 0.5 < 0.3 ? -46 : -64), RATE)).toBe(false);
  expect(isSilent(tone(20, (second) => second > 9 && second < 9.4 ? -28 : -60), RATE)).toBe(false);
  expect(isSilent(tone(1, () => -24), RATE)).toBe(false);
});
