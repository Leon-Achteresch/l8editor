import { expect, it } from "vitest";
import { engineCall, parseParams, snapshotSchema } from "./engine";
it("requires the native engine instead of pretending to render in the browser", async () => {
  await expect(engineCall("comp.new")).rejects.toThrow("Desktop-App");
});
it("rejects invalid command parameters and malformed native snapshots", () => {
  for (const text of ["null", "[]", "42", "broken"]) expect(() => parseParams(text)).toThrow();
  expect(parseParams('{"time":1}')).toEqual({ time: 1 });
  expect(() => snapshotSchema.parse({ project: {}, comp: null })).toThrow();
});
