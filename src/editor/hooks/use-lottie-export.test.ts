import { act, renderHook, waitFor } from "@testing-library/react";
import { save } from "@tauri-apps/plugin-dialog";
import { beforeEach, expect, it, vi } from "vitest";
import { openProjectCheckpoint } from "@/convex/sync/lib/project-checkpoint";
import { useEditor } from "./use-editor";
import { engineCall } from "../lib/engine";
import { updateEditor } from "../lib/editor-update";
import type { Snapshot, EditorState } from "../types/editor";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn(), open: vi.fn() }));
vi.mock("../lib/engine", async (importOriginal) => ({ ...await importOriginal<typeof import("../lib/engine")>(), engineCall: vi.fn() }));
vi.mock("../lib/editor-update", () => ({ updateEditor: vi.fn() }));
vi.mock("@/features/desktop/lib/project-safety", () => ({ protectUnsavedProject: vi.fn().mockResolvedValue(true) }));
vi.mock("@/convex/sync/lib/project-checkpoint", () => ({ restoreProjectCheckpoint: vi.fn().mockResolvedValue(undefined), saveProjectCheckpoint: vi.fn().mockResolvedValue(undefined), openProjectCheckpoint: vi.fn() }));

const snapshot: Snapshot = { project: { path: "/first.ecproj", dirty: false, time: 0, selectedLayers: [], items: [] }, comp: null, layer: null, viewer: [] };
const output = { path: "/exports/intro.json", bytes: 123, warnings: ["Titel: Brand: base font used"] };
const state = { snapshot, commands: [], commandSucceeded: true };

beforeEach(() => {
  vi.mocked(updateEditor).mockReset().mockResolvedValue({ state });
  vi.mocked(openProjectCheckpoint).mockResolvedValue(false);
});

async function setup() {
  const hook = renderHook(useEditor);
  await waitFor(() => expect(hook.result.current.snapshot).not.toBeNull());
  vi.mocked(updateEditor).mockClear();
  return hook;
}

async function exported() {
  const hook = await setup();
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { ...state, lottieExportResult: output } });
  await act(async () => { expect(await hook.result.current.execute("file.exportLottie", { path: output.path })).toBe(true); });
  expect(hook.result.current.lottieExportReport?.result).toEqual(output);
  return hook;
}

it("preserves validated native output through the existing export action and native picker", async () => {
  const { result } = await setup();
  vi.mocked(save).mockResolvedValueOnce(output.path);
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { ...state, lottieExportResult: output } });
  await act(async () => { expect(await result.current.execute("file.exportLottie", { includeExpressions: true })).toBe(true); });
  expect(updateEditor).toHaveBeenCalledWith(expect.objectContaining({ command: "file.exportLottie", params: { path: output.path, includeExpressions: true } }));
  expect(result.current.lottieExportReport?.result).toEqual(output);
  await act(async () => { await result.current.execute("layer.select"); });
  expect(result.current.lottieExportReport?.result).toEqual(output);
});

it("replaces warnings with an empty list on the next successful export", async () => {
  const { result } = await exported();
  const clean = { ...output, warnings: [] };
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { ...state, lottieExportResult: clean } });
  await act(async () => { await result.current.execute("file.exportLottie", { path: output.path }); });
  expect(result.current.lottieExportReport?.result).toEqual(clean);
});

it.each([
  { commandSucceeded: false, error: "Write failed" },
  { commandSucceeded: false, cancelled: true },
])("never retains prior warnings after a failed/cancelled export: %j", async (failure) => {
  const { result } = await exported();
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { ...state, ...failure } });
  await act(async () => { expect(await result.current.execute("file.exportLottie", { path: output.path })).toBe(false); });
  expect(result.current.lottieExportReport).toBeNull();
});

it("clears the previous report if the destination dialog is cancelled", async () => {
  const { result } = await exported();
  vi.mocked(save).mockResolvedValueOnce(null);
  vi.mocked(updateEditor).mockClear();
  await act(async () => { expect(await result.current.execute("file.exportLottie")).toBe(false); });
  expect(updateEditor).not.toHaveBeenCalled();
  expect(result.current.lottieExportReport).toBeNull();
});

it.each(["file.open", "file.newProject", "file.openDemoProject", "file.revert"])("clears output provenance when %s replaces the project, even with the same path", async (command) => {
  const { result } = await exported();
  await act(async () => { await result.current.execute(command, command === "file.open" ? { path: snapshot.project.path } : {}); });
  expect(result.current.lottieExportReport).toBeNull();
  expect(result.current.projectGeneration).toBe(1);
});

it("also clears output metadata when opening a checkpoint or refreshing a different path", async () => {
  const { result } = await exported();
  vi.mocked(openProjectCheckpoint).mockResolvedValueOnce(true);
  await act(async () => { await result.current.execute("file.open", { path: snapshot.project.path }); });
  expect(result.current.lottieExportReport).toBeNull();
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { ...state, lottieExportResult: output } });
  await act(async () => { await result.current.execute("file.exportLottie", { path: output.path }); });
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { ...state, snapshot: { ...snapshot, project: { ...snapshot.project, path: "/second.ecproj" } } } });
  await act(async () => { await result.current.execute("project.summary"); });
  expect(result.current.lottieExportReport).toBeNull();
});

it("retains a successful export result when only preview rendering failed", async () => {
  const { result } = await setup();
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { ...state, error: "Preview failed", lottieExportResult: output } });
  await act(async () => { expect(await result.current.execute("file.exportLottie", { path: output.path })).toBe(false); });
  expect(result.current.lottieExportReport?.result).toEqual(output);
});

it("rejects output from a different destination instead of presenting it as this export", async () => {
  const { result } = await exported();
  vi.mocked(updateEditor).mockResolvedValueOnce({ state: { ...state, lottieExportResult: { ...output, path: "/other.json" } } });
  vi.mocked(engineCall).mockResolvedValueOnce(state);
  await act(async () => { expect(await result.current.execute("file.exportLottie", { path: output.path })).toBe(false); });
  expect(result.current.lottieExportReport).toBeNull();
  expect(result.current.error).toContain("anderen Exportziel");
});

it("discards a late first report once a newer export has been requested", async () => {
  const { result } = await setup();
  let finishFirst: (value: { state: EditorState }) => void = () => {};
  let finishSecond: (value: { state: EditorState }) => void = () => {};
  vi.mocked(updateEditor).mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
    .mockImplementationOnce(() => new Promise((resolve) => { finishSecond = resolve; }));
  let first = Promise.resolve(false);
  let second = Promise.resolve(false);
  act(() => { first = result.current.execute("file.exportLottie", { path: output.path }); });
  await waitFor(() => expect(updateEditor).toHaveBeenCalledTimes(1));
  act(() => { second = result.current.execute("file.exportLottie", { path: "/exports/latest.lottie" }); });
  await act(async () => { finishFirst({ state: { ...state, lottieExportResult: output } }); expect(await first).toBe(true); });
  await waitFor(() => expect(updateEditor).toHaveBeenCalledTimes(2));
  expect(result.current.lottieExportReport).toBeNull();
  const latest = { ...output, path: "/exports/latest.lottie", warnings: ["Latest layer: omitted effect"] };
  await act(async () => { finishSecond({ state: { ...state, lottieExportResult: latest } }); expect(await second).toBe(true); });
  expect(result.current.lottieExportReport?.result).toEqual(latest);
});
