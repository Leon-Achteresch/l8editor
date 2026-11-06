import { expect, it, vi } from "vitest";
import { createDocumentSync } from "./document-sync";
import type { DocumentStore, LocalDocument } from "../types/document";
function memoryStore(): DocumentStore {
  const documents = new Map<string, LocalDocument>();
  return { list: async owner => [...documents.values()].filter(item => item.owner === owner), put: async document => { documents.set(`${document.owner}:${document.key}`, document); } };
}
it("persists offline writes across restarts and retries the same operation", async () => {
  const store = memoryStore();
  const upload = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ revision: 1 });
  const sync = createDocumentSync(store, "alice", upload);
  await sync.write("project", "local");
  await expect(sync.flush()).rejects.toThrow("offline");
  const restarted = createDocumentSync(store, "alice", upload);
  await restarted.flush();
  expect(upload.mock.calls[0]).toEqual(upload.mock.calls[1]);
  expect(await restarted.read()).toMatchObject([{ content: "local", revision: 1, pending: false }]);
});
it("retains edits made during an upload and uses the acknowledged revision next", async () => {
  const store = memoryStore();
  let acknowledge: ((value: { revision: number }) => void) | undefined;
  const upload = vi.fn(() => new Promise<{ revision: number }>(resolve => { acknowledge = resolve; }));
  const sync = createDocumentSync(store, "alice", upload);
  await sync.write("project", "first");
  const flushing = sync.flush();
  await vi.waitFor(() => expect(upload).toHaveBeenCalledOnce());
  await sync.write("project", "second");
  acknowledge?.({ revision: 1 });
  await flushing;
  expect(await sync.read()).toMatchObject([{ content: "second", revision: 1, pending: true }]);
});
it("never replaces pending local edits with cloud content or reads another account", async () => {
  const store = memoryStore();
  const sync = createDocumentSync(store, "alice", async () => ({ revision: 1 }));
  await sync.write("project", "offline");
  await sync.hydrate([{ key: "project", content: "remote", revision: 5, operation: "remote" }]);
  expect(await sync.read()).toMatchObject([{ content: "offline", pending: true }]);
  expect(await createDocumentSync(store, "bob", async () => ({ revision: 1 })).read()).toEqual([]);
});

it("does not upload anything when local persistence fails", async () => {
  const upload = vi.fn(async () => ({ revision: 1 }));
  const store: DocumentStore = { list: async () => [], put: async () => { throw new Error("disk full"); } };
  const sync = createDocumentSync(store, "alice", upload);
  await expect(sync.write("project", "edit")).rejects.toThrow("disk full");
  await sync.flush();
  expect(upload).not.toHaveBeenCalled();
});

it("does not advance a revision already opened locally when a slow cloud read arrives", async () => {
  const store = memoryStore();
  await store.put({ owner: "alice", key: "project", content: "opened", revision: 1, operation: "old", pending: false });
  const sync = createDocumentSync(store, "alice", async () => ({ revision: 3 }));
  await sync.hydrate([{ key: "project", content: "newer", revision: 2, operation: "cloud" }, { key: "another", content: "downloaded", revision: 1, operation: "other" }], false);
  expect(await sync.read()).toMatchObject([{ key: "project", content: "opened", revision: 1 }, { key: "another", content: "downloaded" }]);
});

it("replays the durable upload after a lost acknowledgement even when a newer edit exists", async () => {
  const store = memoryStore();
  const upload = vi.fn().mockRejectedValueOnce(new Error("lost acknowledgement")).mockResolvedValue({ revision: 1 });
  const sync = createDocumentSync(store, "alice", upload);
  await sync.write("project", "sent");
  await expect(sync.flush()).rejects.toThrow("lost acknowledgement");
  await sync.write("project", "newer local edit");
  const restarted = createDocumentSync(store, "alice", upload);
  await restarted.flush();
  expect(upload.mock.calls[1]?.[0]).toMatchObject({ content: "sent", operation: upload.mock.calls[0]?.[0].operation, revision: 0 });
  expect(await restarted.read()).toMatchObject([{ content: "newer local edit", pending: true, revision: 1 }]);
});
