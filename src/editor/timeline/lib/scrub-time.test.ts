import { expect, it } from "vitest";
import { scrubTime } from "./scrub-time";
it("maps pointer coordinates to frame boundaries and clamps outside the ruler", () => {
  expect(scrubTime(350, 100, 500, 5, 30)).toBe(2.5);
  expect(scrubTime(0, 100, 500, 5, 30)).toBe(0);
  expect(scrubTime(900, 100, 500, 5, 30)).toBe(149 / 30);
  expect(scrubTime(350, 100, 0, 5, 30)).toBe(0);
  expect(scrubTime(600, 100, 500, 10, 29.97)).toBe(299 / 29.97);
});

it("aligns the penultimate frame with its ruler position in a four-frame composition", () => {
  expect(scrubTime(300, 0, 400, 4 / 25, 25)).toBe(3 / 25);
  expect(scrubTime(200, 0, 400, 4 / 25, 25)).toBe(2 / 25);
  expect(scrubTime(400, 0, 400, 4 / 25, 25)).toBe(3 / 25);
});
