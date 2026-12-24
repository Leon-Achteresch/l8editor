import { expect, it } from "vitest";
import { compactNumber } from "./compact-number";

it.each([["960.977", "961"], ["-71.484", "-71.5"], ["0.9766", "0.977"], ["-0.9766", "-0.98"], ["1234.567", "1235"], ["468.5", "468.5"], ["-12345", "-12345"], ["", ""], ["-", "-"]])("fits %s into a narrow field", (text, shown) => {
  expect(compactNumber(text, 5)).toBe(shown);
});
