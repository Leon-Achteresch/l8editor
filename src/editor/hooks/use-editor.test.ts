import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useEditor } from "./use-editor";
import type { Snapshot } from "../types/editor";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

function mockEditor() {
  const snapshot: Snapshot = {
    project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] },
    layer: null, viewer: [],
    comp: { id: 1, name: "Main", width: 64, height: 36, duration: 5, frameRate: 30, layers: [] },
  };
  let failure = "";
  let transportFailure = false;
  let renderFailure = false;
  const frame = () => ({ src: `data:image/png;base64,frame${snapshot.project.time}`, time: snapshot.project.time });
  const state = (bindings: unknown) => ({ snapshot, commands: [],
    ...(bindings ? { bindings: { preset: "Default", commands: [] } } : {}) });
  invoke.mockImplementation(async (_method: string, { command, params }: { command: string; params: Record<string, unknown> }) => {
    if (command === "l8.editorState") return state(params.bindings);
    if (command === "l8.frame") return frame();
    if (command !== "l8.editorUpdate") throw new Error(`Unexpected command: ${command}`);
    if (transportFailure) throw new Error("Connection lost");
    if (params.command === "layer.select") snapshot.project.selectedLayers = [2];
    if (params.command === "time.set") snapshot.project.time = 1;
    if (params.command === "comp.new" && snapshot.comp) snapshot.comp.id = 2;
    const changed = JSON.stringify(params.previous) !== JSON.stringify({ comp: snapshot.comp?.id ?? null, time: snapshot.project.time });
    const error = failure === params.command ? "Command failed" : renderFailure ? "Render failed" : undefined;
    return { ...state(params.bindings), ...(error ? { error } : {}),
      ...(!renderFailure && (params.render || changed || error) ? { frame: frame() } : {}) };
  });
  return { snapshot, fail: (command: string) => { failure = command; },
    disconnect: () => { transportFailure = true; }, failRender: () => { renderFailure = true; }, recoverRender: () => { renderFailure = false; } };
}

it("updates selection in one IPC call without rendering pixels or reloading unchanged bindings", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).toBe("data:image/png;base64,frame0"));
  const bindings = result.current.bindings;
  invoke.mockClear();
  for (const command of ["layer.select", "keys.select", "project.summary"]) {
    await act(async () => { expect(await result.current.execute(command)).toBe(true); });
  }
  expect(result.current.snapshot?.project.selectedLayers).toEqual([2]);
  expect(result.current.frame).toBe("data:image/png;base64,frame0");
  expect(result.current.bindings).toBe(bindings);
  expect(invoke).toHaveBeenCalledTimes(3);
  for (const [, { command, params }] of invoke.mock.calls) {
    expect(command).toBe("l8.editorUpdate");
    expect(params).toMatchObject({ render: false, bindings: false });
  }
});

it("still requests new pixels after seeking, editing, undo, or an unknown command", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  for (const command of ["time.set", "prop.set", "edit.undo", "plugin.change"]) {
    invoke.mockClear();
    await act(async () => { expect(await result.current.execute(command)).toBe(true); });
    expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_call", { command: "l8.editorUpdate",
      params: expect.objectContaining({ command, render: true }) });
  }
  expect(result.current.frame).toBe("data:image/png;base64,frame1");
});

it("refreshes shortcut bindings on startup, after direct changes, and after arbitrary batches", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  expect(invoke).toHaveBeenCalledWith("l8engine_call", { command: "l8.editorUpdate",
    params: expect.objectContaining({ command: "project.summary", bindings: true }) });
  for (const command of ["shortcuts.set", "shortcuts.reset", "shortcuts.preset", "engine.batch"]) {
    invoke.mockClear();
    await act(async () => { await result.current.execute(command); });
    expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_call", { command: "l8.editorUpdate",
      params: expect.objectContaining({ command, bindings: true }) });
  }
});

it("accepts updated pixels when a supposedly pixel-preserving operation changes the source", async () => {
  const { snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  snapshot.project.time = 2;
  await act(async () => { await result.current.execute("project.summary"); });
  expect(result.current.frame).toBe("data:image/png;base64,frame2");
});

it("applies partial changes after a failed command and keeps its error visible", async () => {
  const { fail } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  fail("layer.select");
  await act(async () => { expect(await result.current.execute("layer.select")).toBe(false); });
  expect(result.current.snapshot?.project.selectedLayers).toEqual([2]);
  expect(result.current.error).toBe("Command failed");
  expect(result.current.busy).toBe(false);
});

it("resynchronizes the editor if the combined request fails to deliver its response", async () => {
  const { disconnect, snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  snapshot.project.time = 3;
  disconnect();
  invoke.mockClear();
  await act(async () => { expect(await result.current.execute("prop.set")).toBe(false); });
  expect(result.current.frame).toBe("data:image/png;base64,frame3");
  expect(result.current.error).toBe("Connection lost");
  expect(invoke.mock.calls.map(([, args]) => args.command)).toEqual(["l8.editorUpdate", "l8.editorState", "l8.frame"]);
});

it("discards the old composition image when rendering a new composition fails", async () => {
  const { failRender } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  failRender();
  await act(async () => { expect(await result.current.execute("comp.new")).toBe(false); });
  expect(result.current.snapshot?.comp?.id).toBe(2);
  expect(result.current.frame).toBeNull();
  expect(result.current.error).toBe("Render failed");
  expect(result.current.busy).toBe(false);
});

it("retries a failed preview before reusing it for a later selection", async () => {
  const { failRender, recoverRender } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  failRender();
  await act(async () => { expect(await result.current.execute("prop.set")).toBe(false); });
  recoverRender();
  invoke.mockClear();
  await act(async () => { expect(await result.current.execute("layer.select")).toBe(true); });
  expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_call", { command: "l8.editorUpdate",
    params: expect.objectContaining({ render: true }) });
  expect(result.current.error).toBeNull();
});

it("invalidates buffered content on edits while preserving it for seeking and selection", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  expect(result.current.previewRevision).toBe(0);
  for (const command of ["time.set", "layer.select", "keys.select"]) {
    await act(async () => { await result.current.execute(command); });
    expect(result.current.previewRevision).toBe(0);
  }
  await act(async () => { await result.current.execute("prop.set"); });
  expect(result.current.previewRevision).toBe(1);
  await act(async () => { await result.current.execute("edit.undo"); });
  expect(result.current.previewRevision).toBe(2);
});

it("starts and stops exports without discarding or requesting a new preview", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  invoke.mockClear();
  for (const command of ["renderQueue.export", "renderQueue.stop", "renderQueue.render"]) {
    await act(async () => { expect(await result.current.execute(command, { wait: false })).toBe(true); });
  }
  for (const [, { params }] of invoke.mock.calls) expect(params.render).toBe(false);
  expect(result.current.frame).toBe("data:image/png;base64,frame0");
  expect(result.current.previewRevision).toBe(0);
});

it("keeps one command in flight rather than submitting overlapping mutations", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  invoke.mockClear();
  await act(async () => {
    const first = result.current.execute("time.set");
    expect(await result.current.execute("prop.set")).toBe(false);
    expect(await first).toBe(true);
  });
  expect(invoke).toHaveBeenCalledTimes(1);
});
