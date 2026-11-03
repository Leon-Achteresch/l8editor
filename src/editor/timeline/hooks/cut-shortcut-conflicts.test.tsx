import { fireEvent, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { snapshotSchema } from "../../lib/engine";
import { activateTimelineTool } from "../lib/timeline-tool-event";
import { useEditorShortcuts } from "../../hooks/use-editor-shortcuts";
import { useTimelineCutTool } from "./use-timeline-cut-tool";

it("honors a configured C command without also entering cut mode", () => {
  const snapshot = snapshotSchema.parse({ project: { path: null, dirty: false, time: 0, selectedLayers: [7], items: [] }, layer: null, viewer: [], comp: { id: 1, name: "Main", width: 64, height: 36, frameRate: 30, duration: 5, layers: [] } });
  const execute = vi.fn().mockResolvedValue(true);
  const { result } = renderHook(() => {
    useEditorShortcuts({ snapshot, commands: [{ id: "edit.duplicate", label: "Duplicate", enabled: true, params: "{}", why: null }], bindings: [{ key: "duplicate", command: "edit.duplicate", label: "Duplicate", scope: "Application", keys: ["C"] }], busy: false, execute, onPlayback: vi.fn(), onRequest: (binding) => { activateTimelineTool(binding.command); }, onReveal: vi.fn() });
    return useTimelineCutTool({ comp: snapshot.comp, time: 0, busy: false, execute, selectedLayers: [7], view: "layers", onViewChange: vi.fn() });
  });
  fireEvent.keyDown(document, { key: "c" });
  fireEvent.keyUp(document, { key: "c" });
  expect(execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
  expect(result.current.cutMode).toBe(false);
});

it("routes default tool keys once and preserves configured V while cutting", () => {
  const snapshot = snapshotSchema.parse({ project: { path: null, dirty: false, time: 0, selectedLayers: [7], items: [] }, layer: null, viewer: [], comp: { id: 1, name: "Main", width: 64, height: 36, frameRate: 30, duration: 5, layers: [] } });
  const execute = vi.fn().mockResolvedValue(true);
  const onPlayback = vi.fn();
  const { result } = renderHook(() => {
    useEditorShortcuts({ snapshot, commands: [{ id: "edit.duplicate", label: "Duplicate", enabled: true, params: "{}", why: null }], bindings: [{ key: "duplicate", command: "edit.duplicate", label: "Duplicate", scope: "Application", keys: ["V"] }], busy: false, execute, onPlayback, onRequest: (binding) => { activateTimelineTool(binding.command); }, onReveal: vi.fn() });
    return useTimelineCutTool({ comp: snapshot.comp, time: 0, busy: false, execute, selectedLayers: [7], view: "layers", onViewChange: vi.fn() });
  });
  const press = (key: string) => { fireEvent.keyDown(document, { key }); fireEvent.keyUp(document, { key }); };
  press("c");
  expect(result.current.cutMode).toBe(true);
  press("v");
  expect(execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
  expect(result.current.cutMode).toBe(true);
  press("Escape");
  expect(result.current.cutMode).toBe(false);
  expect(onPlayback).toHaveBeenCalledExactlyOnceWith("stop");
  const input = document.createElement("input");
  document.body.append(input);
  input.focus();
  fireEvent.keyDown(input, { key: "c" });
  fireEvent.keyUp(input, { key: "c" });
  expect(result.current.cutMode).toBe(false);
  input.remove();
});

it("allows default tool selection during a pending command without allowing a cut", () => {
  const snapshot = snapshotSchema.parse({ project: { path: null, dirty: false, time: 0, selectedLayers: [7], items: [] }, layer: null, viewer: [], comp: { id: 1, name: "Main", width: 64, height: 36, frameRate: 30, duration: 5, layers: [] } });
  const execute = vi.fn().mockResolvedValue(true);
  const { result } = renderHook(() => {
    useEditorShortcuts({ snapshot, commands: [], bindings: [], busy: true, execute, onPlayback: vi.fn(), onRequest: (binding) => { activateTimelineTool(binding.command); }, onReveal: vi.fn() });
    return useTimelineCutTool({ comp: snapshot.comp, time: 0, busy: true, execute, selectedLayers: [7], view: "layers", onViewChange: vi.fn() });
  });
  fireEvent.keyDown(document, { key: "c" });
  fireEvent.keyUp(document, { key: "c" });
  expect(result.current.cutMode).toBe(true);
  result.current.onCut(7, 2);
  expect(execute).not.toHaveBeenCalled();
  fireEvent.keyDown(document, { key: "v" });
  fireEvent.keyUp(document, { key: "v" });
  expect(result.current.cutMode).toBe(false);
});
