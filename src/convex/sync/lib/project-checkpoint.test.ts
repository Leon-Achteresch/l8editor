import { beforeEach, expect, it, vi } from "vitest";
import { openProjectCheckpoint, restoreProjectCheckpoint, saveProjectCheckpoint, listProjectCheckpoints } from "./project-checkpoint";

const state = vi.hoisted(() => ({ documents: new Map<string, string>(), capture: { project: '{"items":{}}', path: null as string | null } }));
const call = vi.hoisted(() => vi.fn());
vi.mock("@/editor/lib/engine", () => ({ engineCall: call }));
vi.mock("./browser-settings", () => ({ restoreBrowserSettings: vi.fn(), saveBrowserSettings: vi.fn() }));
vi.mock("./workspace-sync", () => ({
  workspaceSyncActive: () => true,
  workspaceSession: () => "session",
  prepareWorkspaceRestore: vi.fn(),
  readWorkspaceDocument: async (key: string) => state.documents.get(key) ?? null,
  saveWorkspaceDocument: async (key: string, content: string) => { state.documents.set(key, content); },
  listWorkspaceDocuments: async () => [...state.documents].map(([key, content]) => ({ key, content, updatedAt: 123 })),
}));
beforeEach(() => { state.documents.clear(); state.capture.path = null; call.mockReset().mockImplementation(async (command: string) => command === "l8.workspaceCapture" ? state.capture : null); });
it("retains separate unnamed projects and restores them through the existing project list", async () => {
  await saveProjectCheckpoint(true);
  await saveProjectCheckpoint(true);
  const projects = await listProjectCheckpoints();
  expect(projects).toHaveLength(2);
  expect(projects[0]?.path).not.toBe(projects[1]?.path);
  expect(await openProjectCheckpoint(projects[0]?.path ?? "missing")).toBe(true);
  expect(call).toHaveBeenCalledWith("l8.workspaceRestore", expect.objectContaining({ project: state.capture.project }));
  expect(await openProjectCheckpoint("/unknown.ecproj")).toBe(false);
});
it("restores the active local checkpoint before accepting further edits", async () => {
  await saveProjectCheckpoint(true);
  await restoreProjectCheckpoint();
  expect(call).toHaveBeenCalledWith("l8.workspaceRestore", expect.objectContaining({ project: state.capture.project }));
  await saveProjectCheckpoint();
  expect(await listProjectCheckpoints()).toHaveLength(1);
});
