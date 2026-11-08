// @vitest-environment node
import { expect, it } from "vitest";
import { parseConvexCommandOutput } from "./convex-command-output.mjs";
it("accepts void mutation output and parses query results", () => {
  expect(parseConvexCommandOutput("\n")).toBeNull();
  expect(parseConvexCommandOutput('"upload-url"\n')).toBe("upload-url");
  expect(parseConvexCommandOutput('{"version":"0.1.0"}')).toEqual({ version: "0.1.0" });
  expect(() => parseConvexCommandOutput("broken output")).toThrow();
});
