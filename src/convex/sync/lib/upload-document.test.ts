import { afterEach, expect, it, vi } from "vitest";
import { uploadDocument } from "./upload-document";
import type { LocalDocument } from "../types/document";
const mutation = vi.hoisted(() => vi.fn());
vi.mock("@/convex/lib/client", () => ({ convexClient: { mutation } }));
const document: LocalDocument = { owner: "alice", key: "project:one", content: "{}", revision: 3, operation: "operation", pending: true };
afterEach(() => { mutation.mockReset(); vi.unstubAllGlobals(); });
it("uploads project files through storage and finalizes the expected revision and account", async () => {
  mutation.mockResolvedValueOnce("https://upload.example").mockResolvedValueOnce(null).mockResolvedValueOnce({ revision: 4 }).mockResolvedValueOnce(null);
  const fetcher = vi.fn(async () => new Response(JSON.stringify({ storageId: "storage-id" }), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await uploadDocument("alice", document)).toEqual({ revision: 4 });
  expect(fetcher).toHaveBeenCalledWith("https://upload.example", expect.objectContaining({ method: "POST", body: expect.any(Blob) }));
  expect(mutation.mock.calls[2]?.[1]).toMatchObject({ expectedSubject: "alice", storageId: "storage-id", content: "", baseRevision: 3, operation: "operation" });
  expect(mutation.mock.calls[3]?.[1]).toEqual({ expectedSubject: "alice", storageId: "storage-id" });
});
it("stores small preferences inline", async () => {
  mutation.mockResolvedValue({ revision: 4 });
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await uploadDocument("alice", { ...document, key: "settings:browser" });
  expect(mutation).toHaveBeenCalledOnce();
  expect(fetcher).not.toHaveBeenCalled();
});
it("rejects a failed upload without acknowledging the local document", async () => {
  mutation.mockResolvedValueOnce("https://upload.example");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
  await expect(uploadDocument("alice", document)).rejects.toThrow("Lokale Änderungen bleiben erhalten");
  expect(mutation).toHaveBeenCalledOnce();
});
