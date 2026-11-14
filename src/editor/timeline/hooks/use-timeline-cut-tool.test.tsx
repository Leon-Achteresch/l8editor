import { fireEvent, renderHook, act } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useEditorShortcuts } from "../../shortcuts/hooks/use-editor-shortcuts";
import { snapshotSchema } from "../../lib/engine";
import { activateTimelineTool } from "../lib/timeline-tool-event";
import { useTimelineCutTool } from "./use-timeline-cut-tool";
import type { TimelineWorkspaceProps } from "../types/workspace";

function options(): Omit<TimelineWorkspaceProps, "cutTool"> {
  return {
    comp: { id: 1, name: "Main", width: 640, height: 360, duration: 5, frameRate: 30, layers: [
      { id: 7, name: "Clip", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
      { id: 8, name: "Locked", type: "Text", in: 0, out: 5, start: 0, stretch: 100, switches: { locked: true } },
    ] }, time: 1, busy: false, selectedLayers: [], execute: vi.fn().mockResolvedValue(true), view: "layers", onViewChange: vi.fn(),
  };
}
function useTool(props: Omit<TimelineWorkspaceProps, "cutTool">) {
  const snapshot = snapshotSchema.parse({ project: { path: null, dirty: false, time: props.time, selectedLayers: props.selectedLayers, items: [] }, layer: null, viewer: [], comp: props.comp });
  useEditorShortcuts({ snapshot, commands: [], bindings: [], busy: props.busy, execute: props.execute, onPlayback: vi.fn(), onReveal: vi.fn(), onRequest: (binding) => { activateTimelineTool(binding.command); } });
  return useTimelineCutTool(props);
}
function press(key: string) {
  fireEvent.keyDown(document, { key });
  fireEvent.keyUp(document, { key });
}
it("enters a persistent cut mode without splitting, cuts repeatedly, and exits with V or Escape", async () => {
  const props = options();
  const { result } = renderHook(() => useTool(props));
  press("c");
  expect(result.current.cutMode).toBe(true);
  expect(props.execute).not.toHaveBeenCalled();
  await act(async () => result.current.onCut(7, 2));
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("engine.batch", { label: "Clip schneiden", atomic: true, steps: [
    { command: "time.set", params: { comp: 1, time: 2 } },
    { command: "edit.splitLayer", params: { comp: 1, layers: [7] } },
    { command: "time.set", params: { comp: 1, time: 1 } },
    { command: "comp.setTimelineTracks", params: { comp: 1, tracks: [
      { id: "layer-7", name: "Clip", kind: "video", layers: [7, "$2.0"] },
      { id: "layer-8", name: "Locked", kind: "video", layers: [8] },
    ] } },
  ] });
  await act(async () => result.current.onCut(7, 3));
  expect(props.execute).toHaveBeenCalledTimes(2);
  expect(result.current.cutMode).toBe(true);
  press("v");
  expect(result.current.cutMode).toBe(false);
  press("c");
  press("Escape");
  expect(result.current.cutMode).toBe(false);
});
it("ignores locked clips, boundaries, invalid positions and concurrent cuts", async () => {
  const props = options();
  const { result } = renderHook(() => useTool(props));
  press("c");
  await act(async () => {
    result.current.onCut(8, 2);
    result.current.onCut(7, 0);
    result.current.onCut(7, 5);
    result.current.onCut(7, NaN);
    result.current.onCut(999, 2);
  });
  expect(props.execute).not.toHaveBeenCalled();
  await act(async () => {
    result.current.onCut(7, 2);
    result.current.onCut(7, 3);
  });
  expect(props.execute).toHaveBeenCalledTimes(1);
});
it("keeps typing and dialogs isolated and switches tools immediately even while busy", () => {
  const props = options();
  const { result, rerender } = renderHook((p) => useTool(p), { initialProps: props });
  const input = document.createElement("input");
  document.body.append(input);
  input.focus();
  fireEvent.keyDown(input, { key: "c" });
  fireEvent.keyUp(input, { key: "c" });
  expect(result.current.cutMode).toBe(false);
  input.remove();
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  document.body.append(dialog);
  fireEvent.keyDown(document, { key: "c" });
  fireEvent.keyUp(document, { key: "c" });
  expect(result.current.cutMode).toBe(false);
  dialog.remove();
  rerender({ ...props, busy: true });
  press("c");
  expect(result.current.cutMode).toBe(true);
  result.current.onCut(7, 2);
  expect(props.execute).not.toHaveBeenCalled();
  press("v");
  expect(result.current.cutMode).toBe(false);
  rerender({ ...props, view: "render" });
  press("c");
  expect(result.current.cutMode).toBe(false);
});

it("gives immediate feedback before the engine finishes and clears it on failure without leaving cut mode", async () => {
  const props = options();
  let finish: (success: boolean) => void = () => {};
  props.execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { result } = renderHook(() => useTool(props));
  press("c");
  act(() => result.current.onCut(7, 2));
  expect(result.current.pendingCut).toEqual({ layer: 7, time: 2 });
  expect(result.current.cutMode).toBe(true);
  await act(async () => { finish(false); });
  expect(result.current.pendingCut).toBeNull();
  expect(result.current.error).toContain("Schnitt fehlgeschlagen");
  expect(result.current.cutMode).toBe(true);
  press("Escape");
  expect(result.current.error).toBeNull();
});

it("does not show a delayed cut failure in another composition", async () => {
  const props = options();
  let finish: (success: boolean) => void = () => {};
  props.execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { result, rerender } = renderHook((p) => useTool(p), { initialProps: props });
  press("c");
  act(() => result.current.onCut(7, 2));
  rerender({ ...props, comp: props.comp ? { ...props.comp, id: 2 } : null });
  press("c");
  expect(result.current.pendingCut).toBeNull();
  rerender(props);
  press("c");
  await act(async () => { finish(false); });
  expect(result.current.error).toBeNull();
  expect(result.current.pendingCut).toBeNull();
});

it("leaves cut mode when another canvas tool is chosen by shortcut", () => {
  const { result } = renderHook(() => useTimelineCutTool(options()));
  act(() => { activateTimelineTool("editor.cutTool"); });
  expect(result.current.cutMode).toBe(true);
  act(() => { expect(activateTimelineTool("editor.handTool")).toBe(false); });
  expect(result.current.cutMode).toBe(false);
});
