import { expect, it } from "vitest";
import { cutTime } from "./cut-time";

it("maps click positions to frames using the full timeline cell including zoom and scroll", () => {
  expect(cutTime(370, -30, 1000, 10, 30)).toBe(4);
  expect(cutTime(152, 100, 500, 5, 30)).toBe(16 / 30);
  expect(cutTime(100, 0, 0, 5, 30)).toBeNull();
});
