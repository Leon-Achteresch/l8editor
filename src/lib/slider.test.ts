import { expect, it } from "vitest";
import { snapSliderValue } from "./slider";

it.each([
  [5.6, 0, 10, 2, 6],
  [9.8, 0, 10, 3, 10],
  [-2, 0, 10, 1, 0],
  [12, 0, 10, 1, 10],
  [0.26, 0, 1, 0.1, 0.3],
  [5, 10, 0, 1, 10],
  [5, 0, 10, 0, 5],
])("snaps %s within [%s, %s] at step %s to %s", (value, min, max, step, expected) => {
  expect(snapSliderValue(value, min, max, step)).toBe(expected);
});
