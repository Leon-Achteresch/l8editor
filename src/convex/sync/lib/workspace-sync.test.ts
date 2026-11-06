import { afterEach, expect, it, vi } from "vitest";
import { startWorkspaceSync, saveWorkspaceDocument, readWorkspaceDocument, prepareWorkspaceRestore, workspaceSession } from "./workspace-sync";
import type { LocalDocument } from "../types/document";

const state = vi.hoisted(() => ({ documents: [] as LocalDocument[], remote: [] as { key: string; content: string; revision: number; operation: string }[] }));
const upload = vi.hoisted(() => vi.fn(async () => ({ revision: 1 })));
vi.mock("./upload-document", () => ({ uploadDocument: upload }));
vi.mock("./browser-settings", () => ({ saveBrowserSettings: vi.fn(async () => {}) }));
vi.mock("@/convex/lib/client", () => ({ convexClient: { query: async () => state.remote } }));
vi.mock("./document-store", () => ({ documentStore: {
  list: async (owner: string) => state.documents.filter(document => document.owner === owner),
  put: async (document: LocalDocument) => {
    state.documents = [...state.documents.filter(item => item.owner !== document.owner || item.key !== document.key), document];
  },
} }));
let stop: (() => void) | undefined;
afterEach(() => { stop?.(); stop = undefined; state.documents = []; state.remote = []; upload.mockClear(); });
it("hydrates once before restoration and persists edits locally without waiting for upload", async () => {
  state.remote = [{ key: "workspace:active", content: "remote", revision: 4, operation: "cloud" }];
  stop = startWorkspaceSync("alice");
  await prepareWorkspaceRestore();
  expect(await readWorkspaceDocument("workspace:active")).toBe("remote");
  await saveWorkspaceDocument("workspace:active", "offline edit");
  expect(state.documents).toMatchObject([{ owner: "alice", content: "offline edit", pending: true, revision: 4 }]);
  expect(upload).not.toHaveBeenCalled();
});
it("rejects late local writes from a previous account session", async () => {
  stop = startWorkspaceSync("alice");
  await prepareWorkspaceRestore();
  const previous = workspaceSession();
  stop();
  stop = startWorkspaceSync("bob");
  await prepareWorkspaceRestore();
  await saveWorkspaceDocument("project", "Alice's project", previous);
  expect(state.documents).toEqual([]);
});
