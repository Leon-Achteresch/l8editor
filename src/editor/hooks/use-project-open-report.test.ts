import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { protectUnsavedProject } from "@/features/desktop/lib/project-safety";
import { useEditor } from "./use-editor";
import { engineCall } from "../lib/engine";
import { updateEditor } from "../lib/editor-update";
import type { Snapshot } from "../types/editor";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("../lib/engine", async (importOriginal) => ({ ...await importOriginal<typeof import("../lib/engine")>(), engineCall: vi.fn() }));
vi.mock("../lib/editor-update", () => ({ updateEditor: vi.fn() }));
vi.mock("@/features/desktop/lib/project-safety", () => ({ protectUnsavedProject: vi.fn().mockResolvedValue(true) }));

const snapshot: Snapshot = { project: { path: "/first.ecproj", dirty: false, time: 0, selectedLayers: [], items: [] }, comp: null, layer: null, viewer: [] };
const report = { path: "/first.ecproj", savedBy: "0.19.0", repaired: ["Intro: size 0 × 36 px → 1 × 36 px"], newerVersion: false };

beforeEach(() => {
  vi.mocked(updateEditor).mockResolvedValue({ state: { snapshot, commands: [] } });
  vi.mocked(protectUnsavedProject).mockResolvedValue(true);
});

async function setup() {
  const hook = renderHook(useEditor);
  await waitFor(() => expect(hook.result.current.snapshot).not.toBeNull());
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { snapshot, commands: [], commandSucceeded: true, projectOpenReport: report } });
  await act(async () => { expect(await hook.result.current.execute("file.open", { path: report.path })).toBe(true); });
  expect(hook.result.current.projectOpenReport).toEqual(report);
  return hook;
}

it("keeps the current report through edits and refreshes but replaces it when reopening the same path", async () => {
  const { result } = await setup();
  for (const command of ["project.summary", "edit.undo", "file.save"]) {
    await act(async () => { await result.current.execute(command); });
    expect(result.current.projectOpenReport).toEqual(report);
  }
  const clean = { ...report, savedBy: null, repaired: [] };
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { snapshot, commands: [], commandSucceeded: true, projectOpenReport: clean } });
  await act(async () => { await result.current.execute("file.open", { path: report.path }); });
  expect(result.current.projectOpenReport).toEqual(clean);
  expect(result.current.projectGeneration).toBe(2);
});

it.each(["file.newProject", "file.openDemoProject", "file.revert"])("clears the prior report when %s returns no opening metadata", async (command) => {
  const { result } = await setup();
  await act(async () => { await result.current.execute(command); });
  expect(result.current.projectOpenReport).toBeNull();
});

it("clears stale metadata after a failed or undelivered open instead of assigning it to an uncertain document", async () => {
  const { result } = await setup();
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { snapshot, commands: [], commandSucceeded: false, error: "Open failed" } });
  await act(async () => { expect(await result.current.execute("file.open", { path: "/missing.ecproj" })).toBe(false); });
  expect(result.current.projectOpenReport).toBeNull();
  expect(result.current.projectGeneration).toBe(1);
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { snapshot, commands: [], projectOpenReport: report } });
  await act(async () => { await result.current.execute("file.open", { path: report.path }); });
  vi.mocked(updateEditor).mockRejectedValueOnce(new Error("Transport failed"));
  vi.mocked(engineCall).mockResolvedValueOnce({ snapshot, commands: [] });
  await act(async () => { expect(await result.current.execute("file.open", { path: report.path })).toBe(false); });
  expect(result.current.projectOpenReport).toBeNull();
});

it("keeps a successful open report even if preview rendering fails", async () => {
  const { result } = await setup();
  const next = { ...report, savedBy: "999.0.0", newerVersion: true };
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { snapshot, commands: [], commandSucceeded: true, error: "Preview failed", projectOpenReport: next } });
  await act(async () => { expect(await result.current.execute("file.open", { path: report.path })).toBe(false); });
  expect(result.current.projectOpenReport).toEqual(next);
  expect(result.current.projectGeneration).toBe(2);
});

it("drops provenance on a path-changing refresh without reusing an old report", async () => {
  const { result } = await setup();
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { snapshot: { ...snapshot, project: { ...snapshot.project, path: "/other.ecproj" } }, commands: [] } });
  await act(async () => { await result.current.execute("project.summary"); });
  expect(result.current.projectOpenReport).toBeNull();
});

it("retains the current report when unsaved-project protection cancels opening before dispatch", async () => {
  const { result } = await setup();
  vi.mocked(protectUnsavedProject).mockResolvedValueOnce(false);
  vi.mocked(updateEditor).mockClear();
  await act(async () => { expect(await result.current.execute("file.open", { path: "/other.ecproj" })).toBe(false); });
  expect(updateEditor).not.toHaveBeenCalled();
  expect(result.current.projectOpenReport).toEqual(report);
});

it("hands a dropped package to the accept dialog instead of the engine", async () => {
  const { result } = await setup();
  vi.mocked(updateEditor).mockClear();
  await act(async () => { expect(await result.current.execute("file.open", { path: "/Post/Film.l8pack" })).toBe(true); });
  expect(result.current.incomingHandover).toBe("/Post/Film.l8pack");
  expect(result.current.projectOpenReport).toEqual(report);
  expect(updateEditor).not.toHaveBeenCalled();
  await act(async () => {
    await result.current.execute("file.open", { path: "/Post/Film.l8pack" });
    await result.current.execute("file.open", { path: "/Post/Trailer.l8pack" });
  });
  expect(result.current.incomingHandover).toBe("/Post/Film.l8pack");
  act(() => result.current.closeIncomingHandover());
  expect(result.current.incomingHandover).toBe("/Post/Trailer.l8pack");
  act(() => result.current.closeIncomingHandover());
  expect(result.current.incomingHandover).toBeNull();
});
