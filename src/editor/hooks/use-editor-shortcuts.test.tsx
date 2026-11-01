import { fireEvent, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { snapshotSchema } from "../lib/engine";
import { useEditorShortcuts } from "./use-editor-shortcuts";
import type { EditorShortcutsOptions } from "../types/shortcuts";

function options(): EditorShortcutsOptions {
  return {
    snapshot: snapshotSchema.parse({ project: { path: null, dirty: false, time: 0, selectedLayers: [1], items: [] }, layer: null, viewer: [], comp: { id: 1, name: "Main", width: 64, height: 36, frameRate: 30, duration: 5, layers: [] } }),
    commands: [{ id: "playback.toggle", label: "Preview", enabled: true, params: "{}", why: null }, { id: "edit.duplicate", label: "Duplicate", enabled: true, params: "{}", why: null }],
    bindings: [{ key: "playback.toggle", command: "playback.toggle", label: "Preview", scope: "Application", keys: ["Space"] }, { key: "edit.duplicate", command: "edit.duplicate", label: "Duplicate", scope: "Application", keys: ["Cmd+D"] }],
    busy: false, execute: vi.fn().mockResolvedValue(true), onPlayback: vi.fn(), onRequest: vi.fn(), onReveal: vi.fn(),
  };
}
it("dispatches the engine keymap and all preview variants, and stops with Escape", () => {
  const props = options();
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  fireEvent.keyUp(document, { key: "d", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledWith("edit.duplicate", {});
  fireEvent.keyDown(document, { key: " ", code: "Space" });
  fireEvent.keyUp(document, { key: " ", code: "Space" });
  fireEvent.keyDown(document, { key: "0", code: "Numpad0", shiftKey: true });
  fireEvent.keyUp(document, { key: "0", code: "Numpad0", shiftKey: true });
  fireEvent.keyDown(document, { key: "Escape" });
  expect(props.onPlayback).toHaveBeenNthCalledWith(1, "spacebar");
  expect(props.onPlayback).toHaveBeenNthCalledWith(2, "shiftNumpad0");
  expect(props.onPlayback).toHaveBeenLastCalledWith("stop");
});
it("keeps typing and modal dialogs isolated from editor actions", () => {
  const props = options();
  renderHook(() => useEditorShortcuts(props));
  const input = document.createElement("input"); document.body.append(input); input.focus();
  fireEvent.keyDown(input, { key: " ", code: "Space" });
  fireEvent.keyUp(input, { key: " ", code: "Space" });
  input.remove();
  const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog"); document.body.append(dialog);
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  dialog.remove();
  expect(props.onPlayback).not.toHaveBeenCalled();
  expect(props.execute).not.toHaveBeenCalled();
});
it("reveals transform properties and updates enabled commands after selection changes", () => {
  const props = options();
  const { rerender } = renderHook((p) => useEditorShortcuts(p), { initialProps: props });
  fireEvent.keyDown(document, { key: "p" });
  fireEvent.keyUp(document, { key: "p" });
  expect(props.onReveal).toHaveBeenCalledWith("position");
  rerender({ ...props, busy: true });
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  expect(props.execute).not.toHaveBeenCalled();
  fireEvent.keyUp(document, { key: "d", ctrlKey: true });
  fireEvent.keyDown(document, { key: " ", code: "Space" });
  expect(props.onPlayback).toHaveBeenCalledWith("spacebar");
});

it("toggles transform keys and follows changed shortcut presets", () => {
  const props = options();
  const { rerender } = renderHook((p) => useEditorShortcuts(p), { initialProps: props });
  fireEvent.keyDown(document, { key: "P", altKey: true, shiftKey: true });
  fireEvent.keyUp(document, { key: "P", altKey: true, shiftKey: true });
  expect(props.execute).toHaveBeenCalledWith("keys.toggleTransform", { prop: "position" });
  rerender({ ...props, bindings: [{ ...props.bindings[1], keys: ["F6"] }] });
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  fireEvent.keyUp(document, { key: "d", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(document, { key: "F6" });
  expect(props.execute).toHaveBeenLastCalledWith("edit.duplicate", {});
});

it("reserves the command center chord instead of dispatching an engine shortcut twice", () => {
  const props = options();
  props.bindings = [{ ...props.bindings[1], keys: ["Cmd+Shift+P"] }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "P", ctrlKey: true, shiftKey: true });
  expect(props.execute).not.toHaveBeenCalled();
});
