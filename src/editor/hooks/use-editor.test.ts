import { createElement } from "react";
import { EditorVisibilityContext } from "../lib/editor-visibility-context";
import { dispatchDesktopCommand } from "@/features/desktop/lib/editor-commands";
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useEditor } from "./use-editor";
import type { Snapshot } from "../types/editor";
import { editorPixelsPacket } from "../test/editor-pixels";

const { invoke, deliver, engineChanged } = vi.hoisted(() => ({ invoke: vi.fn(), deliver: { current: (_packet: unknown) => {} },
  engineChanged: { current: () => {} } }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (event: string, handler: () => void) => { if (event === "engine:changed") engineChanged.current = handler; return () => {}; },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true,
  Channel: class { constructor(callback: (packet: unknown) => void) { deliver.current = callback; } },
}));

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
    ...(bindings ? { bindings: { preset: "Default", commands: [{ key: "layer.rename", command: "layer.rename", label: "Rename", scope: "Application", keys: ["Enter"] }] } } : {}) });
  invoke.mockImplementation(async (_method: string, { command, params }: { command: string; params: Record<string, unknown> }) => {
    if (_method === "l8engine_editor_update") command = "l8.editorUpdate";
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
  expect(bindings[0]?.label).toBe("Umbenennen …");
  invoke.mockClear();
  for (const command of ["layer.select", "keys.select", "project.summary"]) {
    await act(async () => { expect(await result.current.execute(command)).toBe(true); });
  }
  expect(result.current.snapshot?.project.selectedLayers).toEqual([2]);
  expect(result.current.frame).toBe("data:image/png;base64,frame0");
  expect(result.current.bindings).toBe(bindings);
  expect(invoke).toHaveBeenCalledTimes(3);
  for (const [, { command, params }] of invoke.mock.calls) {
    expect(command).toBeUndefined();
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
    expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_editor_update", { onFrame: expect.anything(),
      params: expect.objectContaining({ command, render: true }) });
  }
  expect(result.current.frame).toBe("data:image/png;base64,frame1");
});

it("reloads state and pixels when an agent tool changed the engine", async () => {
  const { snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).toBe("data:image/png;base64,frame0"));
  const revision = result.current.previewRevision;
  snapshot.project.selectedLayers = [7];
  invoke.mockClear();
  await act(async () => { engineChanged.current(); });
  await waitFor(() => expect(result.current.snapshot?.project.selectedLayers).toEqual([7]));
  expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_editor_update", { onFrame: expect.anything(),
    params: expect.objectContaining({ command: "project.summary", render: true, frameRevision: null }) });
  expect(result.current.previewRevision).toBeGreaterThan(revision);
});

it("refreshes shortcut bindings on startup, after direct changes, and after arbitrary batches", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  expect(invoke).toHaveBeenCalledWith("l8engine_editor_update", { onFrame: expect.anything(),
    params: expect.objectContaining({ command: "project.summary", bindings: true }) });
  for (const command of ["shortcuts.set", "shortcuts.reset", "shortcuts.preset", "engine.batch"]) {
    invoke.mockClear();
    await act(async () => { await result.current.execute(command); });
    expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_editor_update", { onFrame: expect.anything(),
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
  expect(invoke.mock.calls.map(([method, args]) => method === "l8engine_editor_update" ? "l8.editorUpdate" : args.command)).toEqual(["l8.editorUpdate", "l8.editorState", "l8.frame"]);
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
  expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_editor_update", { onFrame: expect.anything(),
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

it("serializes concurrent commands instead of losing the later edit", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  invoke.mockClear();
  await act(async () => {
    const first = result.current.execute("time.set");
    expect(await result.current.execute("prop.set")).toBe(true);
    expect(await first).toBe(true);
  });
  expect(invoke).toHaveBeenCalledTimes(2);
});

it("dispatches an ordinary edit immediately instead of waiting for a file-dialog microtask", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  invoke.mockClear();
  await act(async () => {
    const pending = result.current.execute("time.set");
    expect(invoke).toHaveBeenCalledWith("l8engine_editor_update", expect.objectContaining({ params: expect.objectContaining({ command: "time.set" }) }));
    expect(await pending).toBe(true);
  });
});

it("preserves unchanged composition data while publishing the new selection and playhead", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  const before = result.current.snapshot;
  await act(async () => { await result.current.execute("layer.select"); });
  expect(result.current.snapshot?.comp).toBe(before?.comp);
  expect(result.current.snapshot?.project.selectedLayers).toEqual([2]);
  expect(before?.project.selectedLayers).toEqual([]);
  await act(async () => { await result.current.execute("time.set"); });
  expect(result.current.snapshot?.comp).toBe(before?.comp);
  expect(result.current.snapshot?.project.time).toBe(1);
  expect(before?.project.time).toBe(0);
});

it("keeps the confirmed command list when a compact update omits unchanged commands", async () => {
  const { snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  const commands = [{ id: "edit.undo", label: "Undo", params: "{}", enabled: true, why: null }];
  invoke.mockResolvedValueOnce({ snapshot, commands, commandsRevision: 7 });
  await act(async () => { expect(await result.current.execute("layer.select")).toBe(true); });
  const confirmed = result.current.commands;
  invoke.mockClear();
  invoke.mockResolvedValueOnce({ snapshot, commandsRevision: 7 });
  await act(async () => { expect(await result.current.execute("layer.select")).toBe(true); });
  expect(result.current.commands).toBe(confirmed);
  expect(result.current.commands[0].enabled).toBe(true);
  expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_editor_update", { onFrame: expect.anything(),
    params: expect.objectContaining({ commandsRevision: 7 }) });
});

it("resynchronizes instead of accepting a command revision whose data was never received", async () => {
  const { snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  invoke.mockClear();
  invoke.mockResolvedValueOnce({ snapshot, commandsRevision: 99 });
  await act(async () => { expect(await result.current.execute("layer.select")).toBe(false); });
  expect(result.current.error).toContain("Befehlsliste ist nicht synchron");
  expect(invoke.mock.calls.map(([method, args]) => method === "l8engine_editor_update" ? "l8.editorUpdate" : args.command)).toEqual(["l8.editorUpdate", "l8.editorState", "l8.frame"]);
});

it("ignores raw pixels delivered after the editor has unmounted", async () => {
  const { snapshot } = mockEditor();
  const { result, unmount } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  let finish: (value: unknown) => void = () => {};
  invoke.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  let pending: Promise<boolean> = Promise.resolve(true);
  await act(async () => { pending = result.current.execute("time.set"); });
  unmount();
  deliver.current(editorPixelsPacket());
  await act(async () => {
    finish({ snapshot, commands: [], raster: { format: "rgba", width: 2, height: 1, time: 0 } });
    expect(await pending).toBe(false);
  });
});

it("reuses confirmed pixels without replacing the frame object", async () => {
  const { snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  const raster = { format: "rgba", width: 2, height: 1, time: 0, revision: 4 };
  invoke.mockImplementationOnce(async () => { deliver.current(editorPixelsPacket()); return { snapshot, commands: [], raster }; });
  await act(async () => { await result.current.execute("time.set"); });
  const pixels = result.current.frame;
  expect(pixels).toMatchObject({ width: 2, height: 1 });
  invoke.mockClear();
  invoke.mockResolvedValueOnce({ snapshot, commands: [], raster: { ...raster, reused: true } });
  await act(async () => { expect(await result.current.execute("prop.set")).toBe(true); });
  expect(result.current.frame).toBe(pixels);
  expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_editor_update", { onFrame: expect.anything(),
    params: expect.objectContaining({ frameRevision: 4 }) });
});

it("accepts confirmed pixels and renders again when someone else changes the project during a command", async () => {
  const { snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  const raster = { format: "rgba", width: 2, height: 1, time: 0, revision: 4 };
  invoke.mockImplementationOnce(async () => { deliver.current(editorPixelsPacket()); return { snapshot, commands: [], raster }; });
  await act(async () => { await result.current.execute("time.set"); });
  let finish: (value: unknown) => void = () => {};
  invoke.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  invoke.mockClear();
  let pending: Promise<boolean> = Promise.resolve(true);
  await act(async () => { pending = result.current.execute("time.set"); });
  await act(async () => { engineChanged.current(); finish({ snapshot, commands: [], raster: { ...raster, reused: true } }); expect(await pending).toBe(true); });
  expect(result.current.error).toBeNull();
  await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
  expect(invoke).toHaveBeenLastCalledWith("l8engine_editor_update", { onFrame: expect.anything(),
    params: expect.objectContaining({ command: "project.summary", render: true }) });
});

it("invalidates the raw-pixel revision after resynchronizing through the PNG fallback", async () => {
  const { snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  invoke.mockImplementationOnce(async () => {
    deliver.current(editorPixelsPacket());
    return { snapshot, commands: [], raster: { format: "rgba", width: 2, height: 1, time: 0, revision: 4 } };
  });
  await act(async () => { await result.current.execute("time.set"); });
  invoke.mockRejectedValueOnce(new Error("Connection lost"));
  await act(async () => { expect(await result.current.execute("prop.set")).toBe(false); });
  expect(result.current.frame).toMatch(/^data:image\/png/);
  invoke.mockClear();
  await act(async () => { await result.current.execute("layer.select"); });
  expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_editor_update", { onFrame: expect.anything(),
    params: expect.objectContaining({ frameRevision: null }) });
});


it("preserves preview buffers when saving the project", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  const revision = result.current.previewRevision;
  await act(async () => { await result.current.execute("file.save"); });
  expect(result.current.previewRevision).toBe(revision);
});


it("defers native commands while hidden and consumes them when the editor becomes visible", async () => {
  mockEditor();
  let visible = true;
  const before = window.location.hash;
  const { result, rerender } = renderHook(useEditor, { wrapper: ({ children }) => createElement(EditorVisibilityContext, { value: visible }, children) });
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  try {
    visible = false;
    rerender();
    invoke.mockClear();
    act(() => { expect(dispatchDesktopCommand("edit.undo")).toBe(true); });
    expect(invoke).not.toHaveBeenCalled();
    expect(window.location.hash).toBe("#/");
    visible = true;
    rerender();
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("l8engine_editor_update", expect.objectContaining({ params: expect.objectContaining({ command: "edit.undo" }) })));
  } finally { window.location.hash = before; }
});

it("keeps the native command receiver registered while another edit is pending", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  const respond = invoke.getMockImplementation();
  if (!respond) throw new Error("Missing engine responder");
  let release: () => void = () => {};
  invoke.mockClear();
  invoke.mockImplementationOnce((...args) => new Promise((resolve) => { release = () => { resolve(respond(...args)); }; }));
  let first: Promise<boolean> = Promise.resolve(false);
  act(() => { first = result.current.execute("prop.set", { value: 10 }); });
  expect(result.current.running.get()).toBe(true);
  await waitFor(() => expect(result.current.busy).toBe(true));
  act(() => { dispatchDesktopCommand("edit.undo"); });
  expect(invoke).toHaveBeenCalledTimes(1);
  await act(async () => { release(); expect(await first).toBe(true); });
  await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
  expect(invoke.mock.calls.map(([, payload]) => payload.params.command)).toEqual(["prop.set", "edit.undo"]);
});

it("settles a cancelled native batch without an error or a successful result",async()=>{
  mockEditor();const {result}=renderHook(useEditor);await waitFor(()=>expect(result.current.frame).not.toBeNull());
  const snapshot=result.current.snapshot;
  invoke.mockResolvedValueOnce({snapshot,commands:[],commandSucceeded:false,cancelled:true});
  await act(async()=>{expect(await result.current.execute("engine.batch",{steps:[]})).toBe(false);});
  expect(result.current.error).toBeNull();expect(result.current.busy).toBe(false);expect(result.current.snapshot).toEqual(snapshot);
});

it("keeps a successful command and reloads the frame when its pixels arrive too late", async () => {
  const { snapshot } = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  snapshot.project.time = 4;
  invoke.mockClear();
  invoke.mockImplementationOnce(async () => ({ snapshot, commands: [], raster: { format: "rgba", width: 64, height: 36, time: 4, revision: 7 } }));
  vi.useFakeTimers();
  let succeeded: boolean | undefined;
  await act(async () => {
    const pending = result.current.execute("prop.set").then((value) => { succeeded = value; });
    await vi.advanceTimersByTimeAsync(5_000);
    await pending;
  });
  vi.useRealTimers();
  expect(succeeded).toBe(true);
  expect(result.current.error).toBeNull();
  expect(result.current.frame).toBe("data:image/png;base64,frame4");
  expect(invoke.mock.calls.map(([method, args]) => method === "l8engine_editor_update" ? "l8.editorUpdate" : args.command)).toEqual(["l8.editorUpdate", "l8.editorState", "l8.frame"]);
});

it("keeps the pinned source across edit composition changes and uses that source for recovery", async () => {
  const comp = { id: 2, name: "Untertitel", width: 32, height: 24, duration: 3, frameRate: 30, layers: [] };
  const pin = { comp: 1, name: "Master", time: 1.5 };
  let snapshot: Snapshot = {
    comp: { ...comp, id: 1, name: "Master" }, layer: null, viewer: [],
    project: { path: null, dirty: false, time: 1.5, selectedLayers: [], items: [] },
  };
  const pins: unknown[] = [];
  const envelope = () => ({ snapshot, commands: [], bindings: { preset: "Default", commands: [] } });
  invoke.mockImplementation(async (method, { command, params }) => {
    if (command === "l8.editorState") return envelope();
    if (command === "l8.frame") {
      pins.push(params);
      return { src: "data:image/png;base64,recoveredMaster", time: 1.5 };
    }
    if (method !== "l8engine_editor_update") throw new Error(`Unexpected command: ${command}`);
    switch (params.command) {
      case "view.splitLockedViewer":
        snapshot = { ...snapshot, viewerPin: pin };
        return envelope(); // Same source and time, keep pixels.
      case "layer.openSource":
        snapshot = { ...snapshot, comp, project: { ...snapshot.project, time: 0.5 } };
        return envelope();
      case "prop.set":
        expect(params.previous).toEqual({ comp: 2, time: 0.5, viewerPin: pin });
        expect(params.params).toEqual({ comp: 2, layer: 20, value: 0 });
        throw new Error("Response lost");
      case "view.closeLockedViewer":
        snapshot = { ...snapshot, viewerPin: null };
        return { ...envelope(), frame: { src: "data:image/png;base64,child", time: 0.5 } };
      default:
        return { ...envelope(), frame: { src: "data:image/png;base64,master", time: 1.5 } };
    }
  });
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).toBe("data:image/png;base64,master"));
  await act(async () => { await result.current.execute("view.splitLockedViewer", { comp: 1 }); });
  await act(async () => { await result.current.execute("layer.openSource"); });
  expect(result.current.snapshot?.comp?.id).toBe(2);
  expect(result.current.snapshot?.viewerPin).toEqual(pin);
  expect(result.current.frame).toBe("data:image/png;base64,master");
  await act(async () => { await result.current.execute("prop.set", { comp: 2, layer: 20, value: 0 }); });
  expect(pins).toEqual([{ viewerPin: 1 }]);
  expect(result.current.frame).toBe("data:image/png;base64,recoveredMaster");
  await act(async () => { await result.current.execute("view.closeLockedViewer"); });
  expect(result.current.snapshot?.viewerPin).toBeNull();
  expect(result.current.frame).toBe("data:image/png;base64,child");
});

it("keeps a command error through refreshes and drops a failed refresh once one succeeds", async () => {
  const editor = mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  editor.fail("prop.set");
  await act(async () => { await result.current.execute("prop.set"); });
  await act(async () => { await result.current.execute("project.summary"); });
  expect(result.current.error).toBe("Command failed");
  editor.failRender();
  await act(async () => { await result.current.execute("project.summary"); });
  expect(result.current.error).toBe("Render failed");
  editor.recoverRender();
  await act(async () => { await result.current.execute("project.summary"); });
  expect(result.current.error).toBeNull();
});

it("fits imported media into the open composition", async () => {
  mockEditor();
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  invoke.mockClear();
  await act(async () => { expect(await result.current.execute("file.import", { paths: ["/clip.mp4"] })).toBe(true); });
  expect(invoke.mock.calls[0]?.[1].params.params).toMatchObject({ paths: ["/clip.mp4"], addToComp: true, fitLayers: true });
});
