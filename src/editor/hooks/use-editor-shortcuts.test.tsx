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

it("keeps select menus and focused timeline sliders isolated from editor shortcuts", () => {
  const props = options();
  renderHook(() => useEditorShortcuts(props));
  const listbox = document.createElement("div");
  listbox.setAttribute("role", "listbox");
  document.body.append(listbox);
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  fireEvent.keyUp(document, { key: "d", ctrlKey: true });
  listbox.remove();
  const slider = document.createElement("div");
  slider.setAttribute("role", "slider");
  slider.tabIndex = 0;
  document.body.append(slider);
  slider.focus();
  fireEvent.keyDown(slider, { key: " ", code: "Space" });
  fireEvent.keyUp(slider, { key: " ", code: "Space" });
  slider.remove();
  expect(props.execute).not.toHaveBeenCalled();
  expect(props.onPlayback).not.toHaveBeenCalled();
});

it("opens composition setup from the engine shortcut without creating it immediately", () => {
  const props = options();
  props.commands.push({ id: "comp.new", label: "New composition", enabled: true, params: "{name,width,height}", why: null });
  props.bindings = [{ key: "new", command: "comp.new", label: "Neue Komposition", scope: "Composition", keys: ["Cmd+N"] }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "n", ctrlKey: true });
  fireEvent.keyUp(document, { key: "n", ctrlKey: true });
  expect(props.onRequest).toHaveBeenCalledWith(props.bindings[0]);
  expect(props.execute).not.toHaveBeenCalled();
});

it("accepts the Mac backspace key for deletion without deleting layers while typing", () => {
  const props = options();
  props.commands.push({ id: "edit.clear", label: "Clear", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "clear", command: "edit.clear", label: "Löschen", scope: "Edit", keys: ["Delete"] }];
  renderHook(() => useEditorShortcuts(props));
  const input = document.createElement("input");
  document.body.append(input);
  input.focus();
  fireEvent.keyDown(input, { key: "Backspace" });
  fireEvent.keyUp(input, { key: "Backspace" });
  expect(props.execute).not.toHaveBeenCalled();
  input.remove();
  fireEvent.keyDown(document, { key: "Backspace" });
  fireEvent.keyUp(document, { key: "Backspace" });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.clear", {});
});

it("respects an explicit backspace binding instead of aliasing it to deletion", () => {
  const props = options();
  props.commands.push({ id: "edit.clear", label: "Clear", enabled: true, params: "{}", why: null });
  props.bindings = [
    { key: "clear", command: "edit.clear", label: "Löschen", scope: "Edit", keys: ["Delete"] },
    { ...props.bindings[1], keys: ["Backspace"] },
  ];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "Backspace" });
  fireEvent.keyUp(document, { key: "Backspace" });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
});


function cutOptions(): EditorShortcutsOptions {
  const props = options();
  props.commands.push({ id: "edit.splitLayer", label: "Split Layer", enabled: true, params: "{layers?}", why: null });
  props.bindings.push({ key: "split", command: "edit.splitLayer", label: "Ebene teilen", scope: "Edit", keys: ["Cmd+Shift+D"] });
  return props;
}

it("cuts selected layers at the playhead with C and keeps the original shortcut", () => {
  const props = cutOptions();
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "c" });
  fireEvent.keyUp(document, { key: "c" });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.splitLayer", {});
  fireEvent.keyDown(document, { key: "D", ctrlKey: true, shiftKey: true });
  fireEvent.keyUp(document, { key: "D", ctrlKey: true, shiftKey: true });
  expect(props.execute).toHaveBeenCalledTimes(2);
});

it("does not cut while typing, in a dialog, while busy or when splitting is disabled", () => {
  const props = cutOptions();
  const { rerender } = renderHook((p) => useEditorShortcuts(p), { initialProps: props });
  const pressCut = (target: Document | HTMLElement) => {
    fireEvent.keyDown(target, { key: "c" });
    fireEvent.keyUp(target, { key: "c" });
  };
  const input = document.createElement("input");
  document.body.append(input);
  input.focus();
  pressCut(input);
  input.remove();
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  document.body.append(dialog);
  pressCut(document);
  dialog.remove();
  rerender({ ...props, busy: true });
  pressCut(document);
  rerender({ ...props, commands: props.commands.map((command) => ({ ...command, enabled: false })) });
  pressCut(document);
  expect(props.execute).not.toHaveBeenCalled();
});

it("respects an explicit C assignment instead of also cutting", () => {
  const props = cutOptions();
  props.bindings.unshift({ ...props.bindings[1], keys: ["C"] });
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "c" });
  fireEvent.keyUp(document, { key: "c" });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
});
