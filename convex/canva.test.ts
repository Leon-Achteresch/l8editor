/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
const modules = import.meta.glob("./**/*.ts");
afterEach(() => vi.unstubAllGlobals());
describe("Canva access", () => {
  it("requires authentication for authorization and API calls", async () => {
    const t = convexTest(schema, modules);
    await expect(t.action(api.canva.begin, {})).rejects.toThrow("Sign in required");
    await expect(t.action(api.canva.request, { operation: "designs" })).rejects.toThrow("Sign in required");
  });
  it("isolates connections and disconnects only the caller", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ subject: "alice" });
    const bob = t.withIdentity({ subject: "bob" });
    await alice.run(async ctx => {
      const identity = await ctx.auth.getUserIdentity();
      if (!identity) throw new Error("Missing identity");
      await ctx.db.insert("canvaConnections", { owner: identity.tokenIdentifier, accessToken: "secret", refreshToken: "refresh", expiresAt: Date.now() + 3600_000 });
    });
    expect((await alice.query(api.canva.status, {})).connected).toBe(true);
    expect((await bob.query(api.canva.status, {})).connected).toBe(false);
    await expect(bob.action(api.canva.request, { operation: "designs" })).rejects.toThrow("Bitte Canva verbinden");
    await bob.mutation(api.canva.disconnect, {});
    expect((await alice.query(api.canva.status, {})).connected).toBe(true);
    await alice.mutation(api.canva.disconnect, {});
    expect((await alice.query(api.canva.status, {})).connected).toBe(false);
  });
  it("rejects expired and replayed OAuth states", async () => {
    const t = convexTest(schema, modules);
    await t.run(ctx => ctx.db.insert("canvaAuth", { owner: "alice", state: "expired", verifier: "private", expiresAt: 0 }));
    await expect(t.mutation(internal.canva.consumeAuth, { state: "expired" })).rejects.toThrow("abgelaufen");
    await t.mutation(internal.canva.saveAuth, { owner: "alice", state: "once", verifier: "private" });
    await t.mutation(internal.canva.consumeAuth, { state: "once" });
    await expect(t.mutation(internal.canva.consumeAuth, { state: "once" })).rejects.toThrow("Ungültige");
  });
  it("validates Canva responses and keeps token details out of errors", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ subject: "alice" });
    await alice.run(async ctx => {
      const identity = await ctx.auth.getUserIdentity();
      if (!identity) throw new Error("Missing identity");
      await ctx.db.insert("canvaConnections", { owner: identity.tokenIdentifier, accessToken: "private", refreshToken: "private", expiresAt: Date.now() + 3600_000 });
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private", { status: 401 })));
    await expect(alice.action(api.canva.request, { operation: "designs" })).rejects.toThrow("neu verbinden");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ items: [{ id: "design", title: "Title" }], continuation: "next" })));
    await expect(alice.action(api.canva.request, { operation: "designs" })).resolves.toEqual({ items: [{ id: "design", title: "Title" }], continuation: "next" });
    const exportRequest = vi.fn().mockResolvedValue(Response.json({ job: { id: "job", status: "in_progress" } }));
    vi.stubGlobal("fetch", exportRequest);
    await alice.action(api.canva.request, { operation: "export", id: "design", format: "mp4" });
    expect(JSON.parse(exportRequest.mock.calls[0][1].body)).toEqual({ design_id: "design", format: { type: "mp4", quality: "horizontal_1080p" } });
  });
});

it("isolates local Canva capabilities without an Appwrite identity", async () => {
  const t = convexTest(schema, modules);
  const localKey = "a".repeat(64);
  const otherKey = "b".repeat(64);
  const status = await t.query(api.canva.status, { localKey });
  expect(status.owner).not.toContain(localKey);
  await t.mutation(internal.canva.saveConnection, { owner: status.owner, accessToken: "private", refreshToken: "private", expiresAt: Date.now() + 3600000, create: true });
  expect((await t.query(api.canva.status, { localKey })).connected).toBe(true);
  expect((await t.query(api.canva.status, { localKey: otherKey })).connected).toBe(false);
  await t.mutation(api.canva.disconnect, { localKey: otherKey });
  expect((await t.query(api.canva.status, { localKey })).connected).toBe(true);
  await t.mutation(api.canva.disconnect, { localKey });
  expect((await t.query(api.canva.status, { localKey })).connected).toBe(false);
  await expect(t.query(api.canva.status, { localKey: "guess" })).rejects.toThrow("Ungültige");
});
