/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");
const profile = { name: "Alice", email: "alice@example.com", imageUrl: "https://img.clerk.com/alice.png" };

describe("user profiles", () => {
  it("rejects anonymous profile reads and writes", async () => {
    const backend = convexTest(schema, modules);
    await expect(backend.mutation(api.users.sync, profile)).rejects.toThrow("Sign in required");
    await expect(backend.query(api.users.current, {})).rejects.toThrow("Sign in required");
  });
  it("creates one profile per identity and updates the avatar without duplicates", async () => {
    const backend = convexTest(schema, modules);
    const alice = backend.withIdentity({ subject: "alice", issuer: "https://clerk.example" });
    const id = await alice.mutation(api.users.sync, profile);
    expect(await alice.mutation(api.users.sync, profile)).toBe(id);
    await alice.mutation(api.users.sync, { ...profile, imageUrl: "https://img.clerk.com/new.png" });
    expect(await alice.query(api.users.current, {})).toMatchObject({ _id: id, clerkId: "alice", imageUrl: "https://img.clerk.com/new.png" });
    expect(await backend.run((ctx) => ctx.db.query("users").collect())).toHaveLength(1);
  });
  it("isolates profiles by verified identity, including different issuers", async () => {
    const backend = convexTest(schema, modules);
    const alice = backend.withIdentity({ subject: "same", issuer: "https://one.example" });
    const bob = backend.withIdentity({ subject: "same", issuer: "https://two.example" });
    await alice.mutation(api.users.sync, profile);
    expect(await bob.query(api.users.current, {})).toBeNull();
    await bob.mutation(api.users.sync, { name: "Bob", email: null, imageUrl: null });
    expect(await alice.query(api.users.current, {})).toMatchObject(profile);
    expect(await bob.query(api.users.current, {})).toMatchObject({ name: "Bob", imageUrl: null });
  });
  it("rejects invalid email addresses, oversized names and unsafe image URLs", async () => {
    const user = convexTest(schema, modules).withIdentity({ subject: "alice" });
    for (const invalid of [{ ...profile, email: "invalid" }, { ...profile, name: "a".repeat(201) }, { ...profile, imageUrl: "javascript:alert(1)" }]) {
      await expect(user.mutation(api.users.sync, invalid)).rejects.toThrow("Invalid profile details");
    }
  });
});
