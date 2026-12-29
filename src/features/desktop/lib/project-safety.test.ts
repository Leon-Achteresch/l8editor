import { message, save } from "@tauri-apps/plugin-dialog";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { engineCall } from "@/editor/lib/engine";
import { protectUnsavedProject } from "./project-safety";

vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn(), save: vi.fn(), open: vi.fn() }));
vi.mock("@/editor/lib/engine", () => ({ engineCall: vi.fn() }));

beforeEach(() => { vi.mocked(engineCall).mockReset(); });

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
  it("lets go of a new project nobody worked on, but asks as soon as something was done", async () => {
    const fresh = { dirty: true, path: null, undo: ["New Composition"], items: [{ type: "Composition", name: "Hauptkomposition", layers: 0 }] };
    vi.mocked(engineCall).mockResolvedValueOnce(fresh);
    expect(await protectUnsavedProject("Beenden", true)).toBe(true);
    expect(message).not.toHaveBeenCalled();
    vi.mocked(message).mockResolvedValue("Abbrechen");
    const touched = [
      { ...fresh, undo: ["New Composition", "Composition Settings"] },
      { ...fresh, items: [{ ...fresh.items[0], layers: 1 }] },
      { ...fresh, items: [{ ...fresh.items[0], name: "Eigene" }] },
      { ...fresh, items: [...fresh.items, { type: "Video", name: "a.mp4" }] },
      { ...fresh, undo: [] },
      { ...fresh, path: "D:\\Film.ecproj" },
    ];
    for (const project of touched) {
      vi.mocked(engineCall).mockResolvedValueOnce(project);
      expect(await protectUnsavedProject("Beenden", true)).toBe(false);
    }
    expect(message).toHaveBeenCalledTimes(touched.length);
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
  it("says why the project could not be saved", async () => {
    vi.mocked(engineCall).mockResolvedValueOnce({ dirty: true, path: "D:\\Film.ecproj" }).mockRejectedValueOnce("cannot write D:\\Film.ecproj: Zugriff verweigert (os error 5)");
    vi.mocked(message).mockResolvedValueOnce("Speichern");
    await expect(protectUnsavedProject("Beenden", true)).rejects.toMatchObject({ message: expect.stringContaining("os error 5"), summary: expect.stringContaining("Sie ist schreibgeschützt.") });
  });
  it("offers discard only for explicit project replacement or quit", async () => {
    vi.mocked(engineCall).mockResolvedValue({ dirty: true, path: null });
    vi.mocked(message).mockResolvedValue("Verwerfen");
    expect(await protectUnsavedProject("Beenden", true)).toBe(true);
    expect(message).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ buttons: { yes: "Speichern", no: "Verwerfen", cancel: "Abbrechen" } }));
    expect(engineCall).not.toHaveBeenCalledWith("file.save", expect.anything());
  });
});
