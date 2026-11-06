/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, it } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
const modules = import.meta.glob("./**/*.ts");
const change = { expectedSubject: "alice", key: "project:one", content: '{"layers":[]}', baseRevision: 0, operation: "first" };
it("requires authentication and isolates projects between identities", async () => {
  const backend = convexTest(schema, modules);
  await expect(backend.query(api.documents.list, {})).rejects.toThrow("Sign in required");
  await expect(backend.mutation(api.documents.put, change)).rejects.toThrow("Sign in required");
  const alice = backend.withIdentity({ subject: "alice" });
  await alice.mutation(api.documents.put, change);
  expect(await backend.withIdentity({ subject: "bob" }).query(api.documents.list, {})).toEqual([]);
  expect(await alice.query(api.documents.list, {})).toHaveLength(1);
});
it("retries idempotently and rejects stale writes without changing the canonical document", async () => {
  const user = convexTest(schema, modules).withIdentity({ subject: "alice" });
  expect(await user.mutation(api.documents.put, change)).toEqual({ revision: 1 });
  expect(await user.mutation(api.documents.put, change)).toEqual({ revision: 1 });
  await expect(user.mutation(api.documents.put, { ...change, operation: "stale", content: "lost" })).rejects.toThrow("Document conflict");
  expect(await user.mutation(api.documents.put, { ...change, baseRevision: 1, operation: "next" })).toEqual({ revision: 2 });
  expect(await user.query(api.documents.list, {})).toMatchObject([{ content: change.content, revision: 2 }]);
});
it("rejects invalid revisions and oversized documents", async () => {
  const user = convexTest(schema, modules).withIdentity({ subject: "alice" });
  for (const invalid of [{ baseRevision: -1 }, { baseRevision: 0.5 }, { key: "" }, { content: "a".repeat(750_001) }]) {
    await expect(user.mutation(api.documents.put, { ...change, ...invalid })).rejects.toThrow("Invalid document");
  }
});

it("rejects a queued upload after the active account changes", async () => {
  const backend = convexTest(schema, modules);
  await expect(backend.withIdentity({ subject: "bob" }).mutation(api.documents.put, change)).rejects.toThrow("Account changed");
});

it("stores large projects in Convex storage, restricts ownership and removes replaced blobs", async () => {
  const backend = convexTest(schema, modules);
  const alice = backend.withIdentity({ subject: "alice" });
  const bob = backend.withIdentity({ subject: "bob" });
  const storageId = await backend.run(ctx => ctx.storage.store(new Blob(['{"project":"large"}'], { type: "application/json" })));
  await alice.mutation(api.documents.registerUpload, { expectedSubject: "alice", storageId });
  await expect(bob.mutation(api.documents.registerUpload, { expectedSubject: "bob", storageId })).rejects.toThrow("Invalid document upload");
  await expect(bob.mutation(api.documents.put, { ...change, expectedSubject: "bob", storageId, content: "" })).rejects.toThrow("Invalid document upload");
  await alice.mutation(api.documents.put, { ...change, storageId, content: "" });
  await alice.mutation(api.documents.discardUpload, { expectedSubject: "alice", storageId });
  expect(await backend.run(ctx => ctx.db.system.get(storageId))).not.toBeNull();
  expect(await alice.query(api.documents.list, {})).toMatchObject([{ storageId, downloadUrl: expect.any(String) }]);
  await alice.mutation(api.documents.put, { ...change, baseRevision: 1, operation: "replace" });
  expect(await backend.run(ctx => ctx.db.system.get(storageId))).toBeNull();
});
