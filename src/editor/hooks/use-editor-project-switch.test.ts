import { act, renderHook, waitFor } from "@testing-library/react";
import { message, save } from "@tauri-apps/plugin-dialog";
import { beforeEach, expect, it, vi } from "vitest";
import { useEditor } from "./use-editor";
import { engineCall } from "../lib/engine";
import { updateEditor } from "../lib/editor-update";
import type { Snapshot } from "../types/editor";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn(), save: vi.fn(), open: vi.fn() }));
vi.mock("../lib/engine", async (importOriginal) => ({ ...await importOriginal<typeof import("../lib/engine")>(), engineCall: vi.fn() }));
vi.mock("../lib/editor-update", () => ({ updateEditor: vi.fn() }));

const snapshot: Snapshot = {
  project: { path: null, dirty: true, time: 0, selectedLayers: [], items: [] },
  comp: null, layer: null, viewer: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(updateEditor).mockResolvedValue({ state: { snapshot, commands: [] } });
  vi.mocked(engineCall).mockResolvedValue(snapshot.project);
});

async function setup() {
  const hook = renderHook(useEditor);
  await waitFor(() => expect(hook.result.current.snapshot).not.toBeNull());
  vi.mocked(updateEditor).mockClear();
  return hook;
}

it("keeps the current project when a recent-project switch is cancelled", async () => {
  const { result } = await setup();
  vi.mocked(message).mockResolvedValue("Abbrechen");
  await act(async () => { expect(await result.current.execute("file.open", { path: "/other.ecproj" })).toBe(false); });
  expect(updateEditor).not.toHaveBeenCalled();
  expect(result.current.snapshot).toEqual(snapshot);
  expect(result.current.busy).toBe(false);
});

it("saves an untitled project before opening a recent project", async () => {
  const { result } = await setup();
  vi.mocked(message).mockResolvedValue("Speichern");
  vi.mocked(save).mockResolvedValue("/saved.ecproj");
  vi.mocked(engineCall).mockResolvedValueOnce(snapshot.project).mockResolvedValueOnce({}).mockResolvedValueOnce({ dirty: false, path: "/saved.ecproj" });
  await act(async () => { expect(await result.current.execute("file.open", { path: "/other.ecproj" })).toBe(true); });
  expect(engineCall).toHaveBeenCalledWith("file.save", { path: "/saved.ecproj" });
  expect(updateEditor).toHaveBeenCalledWith(expect.objectContaining({ command: "file.open", params: { path: "/other.ecproj" } }));
  expect(vi.mocked(engineCall).mock.invocationCallOrder.at(-1)).toBeLessThan(vi.mocked(updateEditor).mock.invocationCallOrder[0]);
});

it("does not replace the project after a save failure", async () => {
  const { result } = await setup();
  vi.mocked(message).mockResolvedValue("Speichern");
  vi.mocked(save).mockResolvedValue("/saved.ecproj");
  vi.mocked(engineCall).mockResolvedValueOnce(snapshot.project).mockRejectedValue(new Error("Datenträger voll"));
  await act(async () => { expect(await result.current.execute("file.newProject")).toBe(false); });
  expect(updateEditor).not.toHaveBeenCalled();
  expect(result.current.error).toBe("Datenträger voll");
});

it("replaces a dirty project only after explicit discard", async () => {
  const { result } = await setup();
  vi.mocked(message).mockResolvedValue("Verwerfen");
  await act(async () => { expect(await result.current.execute("file.newProject")).toBe(true); });
  expect(updateEditor).toHaveBeenCalledWith(expect.objectContaining({ command: "file.newProject" }));
  expect(engineCall).not.toHaveBeenCalledWith("file.save", expect.anything());
});

it.each(["file.open", "file.newProject", "file.openDemoProject", "file.revert"])("creates a fresh UI context after %s even when IDs and paths are unchanged", async (command) => {
  const { result } = await setup();
  expect(result.current).toMatchObject({ projectGeneration: 0 });
  vi.mocked(message).mockResolvedValue("Verwerfen");
  await act(async () => { expect(await result.current.execute(command, { path: "/other.ecproj" })).toBe(true); });
  expect(result.current).toMatchObject({ projectGeneration: 1 });
});

it("retains the UI context after failed or cancelled project replacement", async () => {
  const { result } = await setup();
  vi.mocked(message).mockResolvedValue("Abbrechen");
  await act(async () => { expect(await result.current.execute("file.open", { path: "/missing.ecproj" })).toBe(false); });
  expect(result.current).toMatchObject({ projectGeneration: 0 });
  vi.mocked(message).mockResolvedValue("Verwerfen");
  vi.mocked(updateEditor).mockResolvedValue({ state: { snapshot, commands: [], error: "cannot read missing.ecproj" } });
  await act(async () => { expect(await result.current.execute("file.open", { path: "/missing.ecproj" })).toBe(false); });
  expect(result.current).toMatchObject({ projectGeneration: 0 });
});

it("keeps the UI context for edits, saves and save-as", async () => {
  const { result } = await setup();
  for (const command of ["file.save", "file.saveAs", "comp.new", "edit.undo"]) {
    await act(async () => { expect(await result.current.execute(command, { path: "/saved.ecproj" })).toBe(true); });
    expect(result.current).toMatchObject({ projectGeneration: 0 });
  }
});

it("refreshes the project context and clears stale pixels when opening succeeded but preview rendering failed", async () => {
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { snapshot, commands: [], frame: { src: "data:image/png;base64,b2xk", time: 0 } } });
  const { result } = await setup();
  expect(result.current.frame).toBe("data:image/png;base64,b2xk");
  vi.mocked(message).mockResolvedValue("Verwerfen");
  vi.mocked(updateEditor).mockResolvedValue({ state: { snapshot, commands: [], commandSucceeded: true, error: "Preview failed" } });
  await act(async () => { expect(await result.current.execute("file.open", { path: "/other.ecproj" })).toBe(false); });
  expect(result.current).toMatchObject({ projectGeneration: 1, frame: null, error: "Preview failed" });
});
