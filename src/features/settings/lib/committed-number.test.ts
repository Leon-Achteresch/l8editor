import { expect, it } from "vitest";
import { committedNumber } from "./committed-number";

const WHOLE = { min: 1, max: 99, step: 1 };

it("accepts German decimals, keeps values inside the limits and ignores text", () => {
  expect(committedNumber("23,976", { min: 1, max: 240, step: 0.001 })).toBe(23.976);
  expect(committedNumber(" 29.97 ", { min: 1, max: 240, step: 0.001 })).toBe(29.97);
  expect(committedNumber("5000", WHOLE)).toBe(99);
  expect(committedNumber("-3", WHOLE)).toBe(1);
  expect(committedNumber("4.6", WHOLE)).toBe(5);
  for (const text of ["", "  ", "viele", "1e999"]) expect(committedNumber(text, WHOLE)).toBeNull();
});
