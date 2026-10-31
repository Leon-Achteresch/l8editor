import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../../../convex/schema";
import { api } from "../../../convex/_generated/api";

const modules = import.meta.glob("../../../convex/**/*.ts");

describe("backend health", () => {
  it("serves a validated health response without authentication or database writes", async () => {
    const backend = convexTest(schema, modules);
    await expect(backend.query(api.health.check, {})).resolves.toEqual({ status: "ok" });
  });

  it("rejects unexpected arguments at the backend boundary", async () => {
    const backend = convexTest(schema, modules);
    // Deliberately bypass TypeScript to exercise Convex runtime validation.
    // @ts-expect-error The public API must reject undeclared arguments.
    await expect(backend.query(api.health.check, { secret: "unexpected" })).rejects.toThrow();
  });
});
