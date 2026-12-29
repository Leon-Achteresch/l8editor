import { expect, it } from "vitest";
import { slideRange } from "./reference-range";

const FIRST_MINUTE = { start: 0, end: 60 };

it("takes any part of up to a minute", () => {
  expect(slideRange(FIRST_MINUTE, [10, 60])).toEqual({ start: 10, end: 60 });
  expect(slideRange({ start: 10, end: 20 }, [10, 70])).toEqual({ start: 10, end: 70 });
});

it("moves the whole window when a handle pulls it further apart", () => {
  expect(slideRange(FIRST_MINUTE, [0, 180])).toEqual({ start: 120, end: 180 });
  expect(slideRange({ start: 120, end: 180 }, [30, 180])).toEqual({ start: 30, end: 90 });
});
