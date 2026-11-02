import { expect, it } from "vitest";
import { scrubTime } from "./scrub-time";
it("maps pointer coordinates to frame boundaries and clamps outside the ruler", () => {
  expect(scrubTime(350, 100, 500, 5, 30)).toBe(2.5);
  expect(scrubTime(0, 100, 500, 5, 30)).toBe(0);
  expect(scrubTime(900, 100, 500, 149 / 30, 30)).toBe(149 / 30);
  expect(scrubTime(350, 100, 0, 5, 30)).toBe(0);
  expect(scrubTime(600, 100, 500, 10 - 1 / 29.97, 29.97)).toBe(298 / 29.97);
});
