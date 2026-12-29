import { expect, it } from "vitest";
import { shortAge } from "./relative-time";

const now = new Date(2026, 5, 15, 12).getTime();
const MINUTE = 60_000;

it.each([
  [-5 * MINUTE, "jetzt"], [30_000, "jetzt"], [MINUTE, "1 Min."], [59 * MINUTE, "59 Min."], [60 * MINUTE, "1 Std."], [23 * 60 * MINUTE, "23 Std."],
  [24 * 60 * MINUTE, "1 Tg."], [6 * 24 * 60 * MINUTE, "6 Tg."], [7 * 24 * 60 * MINUTE, "08.06."], [365 * 24 * 60 * MINUTE, "15.06.25"],
])("shortens an age of %d ms to %s", (age, text) => {
  expect(shortAge(now - age, now)).toBe(text);
});
