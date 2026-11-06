import { message, save } from "@tauri-apps/plugin-dialog";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { engineCall } from "@/editor/lib/engine";
import { protectUnsavedProject } from "./project-safety";

vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn(), save: vi.fn(), open: vi.fn() }));
vi.mock("@/editor/lib/engine", () => ({ engineCall: vi.fn() }));

const cloud = vi.hoisted(() => ({ active: false, save: vi.fn() }));
vi.mock("@/convex/sync/lib/workspace-sync", () => ({ workspaceSyncActive: () => cloud.active }));
vi.mock("@/convex/sync/lib/project-checkpoint", () => ({ saveProjectCheckpoint: cloud.save }));
beforeEach(() => { vi.mocked(engineCall).mockReset(); cloud.active = false; cloud.save.mockReset(); });

describe("protecting unsaved projects", () => {
  it("rejects instead of waiting forever when the engine does not answer in time", async () => {
    vi.mocked(engineCall).mockReturnValue(new Promise(() => {}));
    await expect(protectUnsavedProject("Beenden", true, { draftsPrepared: true, readyTimeoutMs: 10 })).rejects.toThrow("beschäftigt");
  });
  it("does not prompt when the current engine project is clean", async () => {
    vi.mocked(engineCall).mockResolvedValue({ dirty: false, path: null });
    expect(await protectUnsavedProject("Neustart")).toBe(true);
    expect(message).not.toHaveBeenCalled();
  });
  it("does not continue when the user cancels the prompt or save dialog", async () => {
    vi.mocked(engineCall).mockResolvedValue({ dirty: true, path: null });
    vi.mocked(message).mockResolvedValueOnce("Abbrechen");
    expect(await protectUnsavedProject("Neustart")).toBe(false);
    expect(save).not.toHaveBeenCalled();
    vi.mocked(message).mockResolvedValueOnce("Speichern");
    vi.mocked(save).mockResolvedValueOnce(null);
    expect(await protectUnsavedProject("Neustart")).toBe(false);
    expect(engineCall).not.toHaveBeenCalledWith("file.save", expect.anything());
  });
  it("saves untitled projects at the selected location and verifies the result", async () => {
    vi.mocked(engineCall).mockResolvedValueOnce({ dirty: true, path: null }).mockResolvedValueOnce({}).mockResolvedValueOnce({ dirty: false, path: "/studio/project.ecproj" });
    vi.mocked(message).mockResolvedValue("Speichern");
    vi.mocked(save).mockResolvedValue("/studio/project.ecproj");
    expect(await protectUnsavedProject("Update installieren")).toBe(true);
    expect(engineCall).toHaveBeenCalledWith("file.save", { path: "/studio/project.ecproj" });
    expect(engineCall).toHaveBeenLastCalledWith("project.summary");
  });
  it("does not proceed after a failed save", async () => {
    vi.mocked(engineCall).mockResolvedValueOnce({ dirty: true, path: "/studio/project.ecproj" }).mockRejectedValueOnce(new Error("Disk full"));
    vi.mocked(message).mockResolvedValue("Speichern");
    await expect(protectUnsavedProject("Update installieren")).rejects.toThrow("Disk full");
    expect(save).not.toHaveBeenCalled();
  });
  it("offers discard only for explicit project replacement or quit", async () => {
    vi.mocked(engineCall).mockResolvedValue({ dirty: true, path: null });
    vi.mocked(message).mockResolvedValue("Verwerfen");
    expect(await protectUnsavedProject("Beenden", true)).toBe(true);
    expect(message).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ buttons: { yes: "Speichern", no: "Verwerfen", cancel: "Abbrechen" } }));
    expect(engineCall).not.toHaveBeenCalledWith("file.save", expect.anything());
  });
});

it("waits for durable local persistence before leaving a Convex project", async () => {
  cloud.active = true;
  vi.mocked(engineCall).mockResolvedValue({ dirty: true, path: null });
  cloud.save.mockResolvedValue(undefined);
  expect(await protectUnsavedProject("Beenden")).toBe(true);
  expect(cloud.save).toHaveBeenCalledOnce();
  expect(message).not.toHaveBeenCalled();
  cloud.save.mockRejectedValue(new Error("local disk full"));
  await expect(protectUnsavedProject("Beenden")).rejects.toThrow("local disk full");
});
