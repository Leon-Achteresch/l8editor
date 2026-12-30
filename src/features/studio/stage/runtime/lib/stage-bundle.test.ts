import { describe, expect, it } from "vitest";
import runtime from "virtual:stage-runtime";

describe("stage runtime bundle", () => {
  it("is one script without imports or network addresses of its own", () => {
    expect(runtime.length).toBeGreaterThan(500);
    expect(() => new Function(runtime)).not.toThrow();
    expect(runtime).not.toMatch(/^\s*(import|export)\s/m);
    expect(runtime).not.toContain("cdn.jsdelivr.net");
  });
});
