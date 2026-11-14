import { expect, it } from "vitest";
import { z } from "zod";
import { errorMessage, INVALID_RESPONSE_MESSAGE } from "./error-message";

it("turns validation errors into a readable summary with field details", () => {
  const result = z.object({ width: z.number() }).safeParse({ width: "wide" });
  const message = errorMessage(result.error, "Fallback");
  const [summary, ...details] = message.split("\n");
  expect(summary).toBe(INVALID_RESPONSE_MESSAGE);
  expect(details.join("\n")).toContain("width");
});

it.each([
  [new Error("Engine stopped"), "Engine stopped"],
  ["disk full", "disk full"],
  [new Error(""), "Fallback"],
  [{ code: 3 }, "Fallback"],
])("keeps plain messages and falls back otherwise: %s", (cause, expected) => {
  expect(errorMessage(cause, "Fallback")).toBe(expected);
});
