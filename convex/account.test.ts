/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");

describe("current account", () => {
  it("rejects anonymous callers", async () => {
    const backend = convexTest(schema, modules);
    await expect(backend.query(api.account.current, {})).rejects.toThrow("Sign in required");
  });
  it("returns only the authenticated caller's identity", async () => {
    const backend = convexTest(schema, modules);
    const alice = backend.withIdentity({ subject: "alice", name: "Alice" });
    const bob = backend.withIdentity({ subject: "bob" });
    await expect(alice.query(api.account.current, {})).resolves.toEqual({ subject: "alice", name: "Alice" });
    await expect(bob.query(api.account.current, {})).resolves.toEqual({ subject: "bob", name: null });
  });
});
