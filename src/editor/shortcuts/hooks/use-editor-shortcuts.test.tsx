import { act, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OPEN_GLOSSARY_EVENT } from "@/components/glossary/lib/open-glossary-event";
import { maskEditingKey, useMaskEditingStore } from "@/stores/mask-editing-store";
import { snapshotSchema } from "../../lib/engine";
import { useEditorShortcuts } from "./use-editor-shortcuts";
import type { EditorShortcutsOptions } from "../types/shortcuts";
import { createLiveValue } from "../../playback/lib/live-value";
import { LONGEST_WAIT_MS } from "./use-waiting-shortcuts";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
afterEach(() => { vi.restoreAllMocks(); });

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
it("runs the first shortcut even when the app has not become idle yet", () => {
  vi.spyOn(window, "requestIdleCallback").mockReturnValue(1);
  const props = options();
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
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

it.each(["file.save", "file.saveAs"])("allows %s from focused fields while respecting dialogs", (command) => {
  const props = options();
  if (props.snapshot) props.snapshot.project.path = "/project.ecproj";
  props.commands.push({ id: command, label: "Save", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: command, command, label: "Speichern", scope: "Application", keys: ["Cmd+S"] }];
  renderHook(() => useEditorShortcuts(props));
  const field = document.createElement("input"); document.body.append(field); field.focus();
  fireEvent.keyDown(field, { key: "s", ctrlKey: true });
  fireEvent.keyUp(field, { key: "s", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith(command, {});
  const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog"); document.body.append(dialog);
  fireEvent.keyDown(field, { key: "s", ctrlKey: true });
  fireEvent.keyUp(field, { key: "s", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledTimes(1);
  dialog.remove(); field.remove();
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
  fireEvent.keyDown(document, { key: "P", code: "KeyP", altKey: true, shiftKey: true });
  fireEvent.keyUp(document, { key: "P", code: "KeyP", altKey: true, shiftKey: true });
  expect(props.execute).toHaveBeenCalledWith("keys.toggleTransform", { prop: "position" });
  rerender({ ...props, bindings: [{ ...props.bindings[1], keys: ["F6"] }] });
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  fireEvent.keyUp(document, { key: "d", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(document, { key: "F6" });
  expect(props.execute).toHaveBeenLastCalledWith("edit.duplicate", {});
});

it("opens the glossary from a rebound help shortcut and leaves F1 to the glossary itself", () => {
  const opened = vi.fn();
  window.addEventListener(OPEN_GLOSSARY_EVENT, opened);
  const props = options();
  props.commands.push({ id: "help.docs", label: "Help", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "help.docs", command: "help.docs", label: "Help", scope: "Application", keys: ["F1", "Cmd+J"] }];
  renderHook(() => useEditorShortcuts(props));
  const f1 = new KeyboardEvent("keydown", { key: "F1", bubbles: true, cancelable: true });
  fireEvent(document, f1);
  expect(f1.defaultPrevented).toBe(false);
  expect(opened).not.toHaveBeenCalled();
  fireEvent.keyDown(document, { key: "j", ctrlKey: true });
  expect(opened).toHaveBeenCalledOnce();
  expect(props.execute).not.toHaveBeenCalled();
  window.removeEventListener(OPEN_GLOSSARY_EVENT, opened);
});

it("reserves the command center chord instead of dispatching an engine shortcut twice", () => {
  const props = options();
  props.bindings = [{ ...props.bindings[1], keys: ["Cmd+Shift+P"] }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "P", ctrlKey: true, shiftKey: true });
  expect(props.execute).not.toHaveBeenCalled();
});

it("gives an active physical binding precedence over the typed character and editor fallback", () => {
  const props = options();
  props.bindings = [
    { ...props.bindings[1], keys: ["p"] },
    { ...props.bindings[0], keys: ["Physical+A"], scope: "Timeline" },
  ];
  renderHook(() => useEditorShortcuts(props));
  const timeline = document.createElement("section");
  timeline.className = "timeline-workspace";
  timeline.tabIndex = 0;
  document.body.append(timeline);
  try {
    fireEvent.keyDown(document, { key: "p", code: "KeyA" });
    fireEvent.keyUp(document, { key: "p", code: "KeyA" });
    expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});

    timeline.focus();
    fireEvent.keyDown(timeline, { key: "p", code: "KeyA" });
    fireEvent.keyUp(timeline, { key: "p", code: "KeyA" });
    expect(props.onPlayback).toHaveBeenCalledExactlyOnceWith("spacebar");
    expect(props.execute).toHaveBeenCalledOnce();

    fireEvent.keyDown(timeline, { key: "r", code: "KeyA" });
    fireEvent.keyUp(timeline, { key: "r", code: "KeyA" });
    expect(props.onPlayback).toHaveBeenCalledTimes(2);
    expect(props.onReveal).not.toHaveBeenCalled();
  } finally {
    timeline.remove();
  }
});

it("handles AZERTY punctuation by panel, keeps held one-shot keys consumed and respects typing", () => {
  const props = options();
  props.bindings = [
    { ...props.bindings[0], keys: ["-"] },
    { ...props.bindings[1], keys: ["Physical+6"], scope: "Timeline" },
  ];
  renderHook(() => useEditorShortcuts(props));
  const timeline = document.createElement("section");
  timeline.className = "timeline-workspace";
  timeline.tabIndex = 0;
  const field = timeline.appendChild(document.createElement("textarea"));
  document.body.append(timeline);
  const key = { key: "-", code: "Digit6" };
  try {
    timeline.focus();
    fireEvent.keyDown(timeline, key);
    fireEvent.keyDown(timeline, { ...key, repeat: true });
    fireEvent.keyUp(timeline, key);
    expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
    expect(props.onPlayback).not.toHaveBeenCalled();

    field.focus();
    expect(fireEvent.keyDown(field, key)).toBe(true);
    fireEvent.keyUp(field, key);
    expect(props.execute).toHaveBeenCalledOnce();
    field.blur();
    fireEvent.keyDown(document.body, key);
    fireEvent.keyUp(document.body, key);
    expect(props.onPlayback).toHaveBeenCalledExactlyOnceWith("spacebar");
  } finally {
    timeline.remove();
  }
});

it("leaves focus traversal and the command center available with physical bindings", () => {
  const props = options();
  props.bindings = [{ ...props.bindings[1], keys: ["Physical+Tab", "Physical+Ctrl+Shift+A"] }];
  renderHook(() => useEditorShortcuts(props));
  for (const key of [{ key: "Tab", code: "Tab" }, { key: "P", code: "KeyA", ctrlKey: true, shiftKey: true }]) {
    expect(fireEvent.keyDown(document.body, key)).toBe(true);
    fireEvent.keyUp(document.body, key);
  }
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
  props.bindings = [{ key: "new", command: "comp.new", label: "Neue Komposition", scope: "Application", keys: ["Cmd+N"] }];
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


it("reserves Tab for focus navigation instead of opening the mini flowchart", () => {
  const props = options();
  props.commands.push({ id: "comp.miniFlowchart", label: "Flowchart", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "flow", command: "comp.miniFlowchart", label: "Flowchart", scope: "Application", keys: ["Tab"] }];
  renderHook(() => useEditorShortcuts(props));
  expect(fireEvent.keyDown(document, { key: "Tab" })).toBe(true);
  expect(props.execute).not.toHaveBeenCalled();
  expect(props.onRequest).not.toHaveBeenCalled();
});

it("dispatches panel-scoped shortcuts only inside their panel", () => {
  const props = options();
  props.bindings = [{ ...props.bindings[1], scope: "Timeline" }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  fireEvent.keyUp(document, { key: "d", ctrlKey: true });
  expect(props.execute).not.toHaveBeenCalled();
  const panel = document.createElement("div"); panel.className = "timeline-workspace"; panel.tabIndex = -1; document.body.append(panel); panel.focus();
  fireEvent.keyDown(panel, { key: "d", ctrlKey: true });
  fireEvent.keyUp(panel, { key: "d", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
  panel.remove();
});

it("prevents unsupported view shortcuts from opening JSON or reloading the webview", () => {
  const props = options();
  props.commands.push({ id: "view.rulers", label: "Rulers", enabled: true, params: "{value?}", why: null });
  props.bindings = [{ key: "rulers", command: "view.rulers", label: "Rulers", scope: "Application", keys: ["Cmd+R"] }];
  renderHook(() => useEditorShortcuts(props));
  expect(fireEvent.keyDown(document, { key: "r", ctrlKey: true })).toBe(false);
  expect(props.onRequest).not.toHaveBeenCalled();
  expect(props.execute).not.toHaveBeenCalled();
});

it("uses the focused panel binding before the application fallback for the same chord", () => {
  const props = options();
  props.commands.push({ id: "edit.copy", label: "Copy", enabled: true, params: "{}", why: null });
  props.bindings = [props.bindings[1], { ...props.bindings[1], key: "timeline-copy", command: "edit.copy", scope: "Timeline" }];
  renderHook(() => useEditorShortcuts(props));
  const panel = document.createElement("div"); panel.className = "timeline-workspace"; panel.tabIndex = -1; document.body.append(panel); panel.focus();
  fireEvent.keyDown(panel, { key: "d", ctrlKey: true });
  fireEvent.keyUp(panel, { key: "d", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.copy", {});
  panel.remove();
  fireEvent.keyDown(document, { key: "d", ctrlKey: true });
  fireEvent.keyUp(document, { key: "d", ctrlKey: true });
  expect(props.execute).toHaveBeenLastCalledWith("edit.duplicate", {});
});

it("does not execute palette actions while hidden or busy, nor disabled composition creation", () => {
  const props = options();
  const create = { key: "new", command: "comp.new", label: "New", scope: "Application", keys: ["Cmd+N"] };
  props.commands.push({ id: "comp.new", label: "New", enabled: false, params: "{}", why: null });
  const { result, rerender } = renderHook((value) => useEditorShortcuts(value), { initialProps: props });
  result.current(create);
  expect(props.onRequest).not.toHaveBeenCalled();
  rerender({ ...props, busy: true });
  result.current(props.bindings[1]);
  expect(props.execute).not.toHaveBeenCalled();
});

it("lets an explicit V binding replace the default viewer tool shortcut", () => {
  const props = options();
  props.bindings = [{ ...props.bindings[1], keys: ["V"] }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "v" });
  fireEvent.keyUp(document, { key: "v" });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
  expect(props.onRequest).not.toHaveBeenCalled();
});

it("uses a scoped custom V inside the timeline and the default viewer V outside it", () => {
  const props = options();
  props.bindings = [{ ...props.bindings[1], keys: ["V"], scope: "Timeline" }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "v" });
  fireEvent.keyUp(document, { key: "v" });
  expect(props.onRequest).toHaveBeenCalledOnce();
  expect(props.execute).not.toHaveBeenCalled();
  const panel = document.createElement("div"); panel.className = "timeline-workspace"; panel.tabIndex = -1; document.body.append(panel); panel.focus();
  fireEvent.keyDown(panel, { key: "v" });
  fireEvent.keyUp(panel, { key: "v" });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
  expect(props.onRequest).toHaveBeenCalledOnce();
  panel.remove();
});

it.each([
  ["effect.apply", { effect: "ec.blur.gaussian" }],
  ["anim.applyBuiltinPreset", { preset: "drift" }],
])("preserves configured parameters for expert shortcuts: %s", (command, params) => {
  const props = options();
  props.commands = [{ id: command, label: command, enabled: true, params: "{}", why: null }];
  const binding = { key: command, command, label: command, scope: "Application", keys: ["F6"], params };
  props.bindings = [binding];
  const { result } = renderHook(() => useEditorShortcuts(props));
  result.current(binding);
  expect(props.execute).toHaveBeenCalledExactlyOnceWith(command, params);
  expect(props.onRequest).not.toHaveBeenCalled();
});

it("keeps Escape available when the engine assigns it to an unsupported 3D view command", () => {
  const props = options();
  props.commands.push({ id: "view.3d.last", label: "Last 3D view", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "last3d", command: "view.3d.last", label: "Last 3D view", scope: "Application", keys: ["Escape"] }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.keyUp(document, { key: "Escape" });
  expect(props.onPlayback).toHaveBeenCalledExactlyOnceWith("stop");
  expect(props.onRequest).toHaveBeenCalledWith(expect.objectContaining({ command: "editor.cancelCut" }));
  expect(props.execute).not.toHaveBeenCalled();
});

it("allows project undo from a focused trim slider while leaving text input undo native", () => {
  const props = options();
  props.commands.push({ id: "edit.undo", label: "Undo", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "undo", command: "edit.undo", label: "Undo", scope: "Application", keys: ["Cmd+Z"] }];
  renderHook(() => useEditorShortcuts(props));
  const slider = document.createElement("span"); slider.setAttribute("role", "slider"); slider.tabIndex = 0; document.body.append(slider); slider.focus();
  fireEvent.keyDown(slider, { key: "z", ctrlKey: true });
  fireEvent.keyUp(slider, { key: "z", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("edit.undo", {});
  slider.remove();
  const input = document.createElement("input"); document.body.append(input); input.focus();
  fireEvent.keyDown(input, { key: "z", ctrlKey: true });
  fireEvent.keyUp(input, { key: "z", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledTimes(1);
  input.remove();
});


it.each(["U", "F6"])("routes the engine animated-property binding %s to the visible property filter", (key) => {
  const props = options();
  props.commands = [{ id: "anim.reveal", label: "Reveal", enabled: true, params: "{kind:keyframes|animation|modified}", why: null }];
  props.bindings = [{ key: "animated", command: "anim.reveal", label: "Animierte Eigenschaften", scope: "Application", keys: [key], params: { kind: "keyframes" } }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: key === "U" ? "u" : key });
  fireEvent.keyUp(document, { key: key === "U" ? "u" : key });
  expect(props.onReveal).toHaveBeenCalledExactlyOnceWith("animated");
  expect(props.execute).not.toHaveBeenCalled();
});

it("opens project find from text fields while keeping modal dialogs isolated", () => {
  const props = options();
  const binding = { key: "app.find", command: "app.find", label: "Suchen", scope: "Application", keys: ["Cmd+F"] };
  props.commands.push({ id: "app.find", label: "Suchen", enabled: true, params: "{}", why: null });
  props.bindings = [binding];
  renderHook(() => useEditorShortcuts(props));
  const field = document.createElement("input"); document.body.append(field); field.focus();
  fireEvent.keyDown(field, { key: "f", ctrlKey: true }); fireEvent.keyUp(field, { key: "f", ctrlKey: true });
  expect(props.onRequest).toHaveBeenCalledExactlyOnceWith(binding);
  expect(props.execute).not.toHaveBeenCalled();
  const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog"); document.body.append(dialog);
  fireEvent.keyDown(field, { key: "f", ctrlKey: true }); fireEvent.keyUp(field, { key: "f", ctrlKey: true });
  expect(props.onRequest).toHaveBeenCalledTimes(1);
  dialog.remove(); field.remove();
});

it.each(["file.open", "file.import", "file.importMultiple", "file.saveCopy", "file.saveCopyAsXml"])("keeps global %s available from a field and isolated from dialogs", (command) => {
  const props = options();
  props.commands.push({ id: command, label: "Datei", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: command, command, label: "Datei", scope: "Application", keys: ["Cmd+O"] }];
  renderHook(() => useEditorShortcuts(props));
  const field = document.createElement("input"); field.value = "Entwurf"; document.body.append(field); field.focus();
  fireEvent.keyDown(field, { key: "o", ctrlKey: true }); fireEvent.keyUp(field, { key: "o", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledExactlyOnceWith(command, {});
  expect(field.value).toBe("Entwurf");
  const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog"); document.body.append(dialog);
  fireEvent.keyDown(field, { key: "o", ctrlKey: true }); fireEvent.keyUp(field, { key: "o", ctrlKey: true });
  expect(props.execute).toHaveBeenCalledTimes(1);
  dialog.remove(); field.remove();
});

it("starts the same main composition from the New Project shortcut as from the menu", async () => {
  const props = options();
  props.commands.push({ id: "file.newProject", label: "Neues Projekt", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "file.newProject", command: "file.newProject", label: "Neues Projekt", scope: "Application", keys: ["Cmd+Alt+N"] }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "~", code: "KeyN", ctrlKey: true, altKey: true }); fireEvent.keyUp(document, { key: "~", code: "KeyN", ctrlKey: true, altKey: true });
  await Promise.resolve(); await Promise.resolve();
  expect(vi.mocked(props.execute).mock.calls).toEqual([["file.newProject", {}], ["comp.new", { name: "Hauptkomposition", width: 1920, height: 1080, frameRate: 30, duration: 5 }]]);
});

it("keeps a field and its project intact when New Project is cancelled", async () => {
  const props = options(); vi.mocked(props.execute).mockResolvedValue(false);
  props.commands.push({ id: "file.newProject", label: "Neues Projekt", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "file.newProject", command: "file.newProject", label: "Neues Projekt", scope: "Application", keys: ["Cmd+Alt+N"] }];
  renderHook(() => useEditorShortcuts(props));
  const field = document.createElement("input"); field.value = "Entwurf"; document.body.append(field); field.focus();
  fireEvent.keyDown(field, { key: "~", code: "KeyN", ctrlKey: true, altKey: true }); fireEvent.keyUp(field, { key: "~", code: "KeyN", ctrlKey: true, altKey: true });
  await Promise.resolve(); await Promise.resolve();
  expect(props.execute).toHaveBeenCalledExactlyOnceWith("file.newProject", {});
  expect(field.value).toBe("Entwurf"); field.remove();
});

it("leaves native quit accelerators to the native unsaved-project guard", () => {
  const props = options();
  props.commands.push({ id: "app.quit", label: "Quit", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "app.quit", command: "app.quit", label: "Quit", scope: "Application", keys: ["Cmd+Q"] }];
  renderHook(() => useEditorShortcuts(props));
  const event = new KeyboardEvent("keydown", { key: "q", ctrlKey: true, cancelable: true, bubbles: true });
  document.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
  expect(props.execute).not.toHaveBeenCalled();
  expect(props.onRequest).not.toHaveBeenCalled();
});


it("routes the annotated Lottie export command to the existing native picker instead of running without a path", () => {
  const props = options();
  props.commands.push({ id: "file.exportLottie", label: "Lottie JSON...", enabled: true, params: "{comp?, path (.json or .lottie), includeExpressions?: bool, textAsShapes?: bool}", why: null });
  const { result } = renderHook(() => useEditorShortcuts(props));
  result.current({ key: "file.exportLottie", command: "file.exportLottie", label: "Lottie JSON...", scope: "Application", keys: [] });
  expect(props.execute).toHaveBeenCalledWith("file.exportLottie", {});
  expect(props.onRequest).not.toHaveBeenCalled();
});


it("opens the existing parameter dialog before applying an explicit output-name template", () => {
  const props = options();
  props.commands.push({ id: "renderQueue.setOutput", label: "Output To", enabled: true, params: "{item?|index?, module?: n, path: file path or template}", why: null });
  const { result } = renderHook(() => useEditorShortcuts(props));
  const binding = { key: "renderQueue.setOutput", command: "renderQueue.setOutput", label: "Output To", scope: "Application", keys: [] };
  result.current(binding);
  expect(props.onRequest).toHaveBeenCalledExactlyOnceWith(binding);
  expect(props.execute).not.toHaveBeenCalled();
});

it("follows changed tool keys from the table instead of the built-in ones", () => {
  const props = options();
  const tool = (command: string, keys: string[]) => ({ key: command, command, label: command, scope: "Application", keys });
  props.bindings = [tool("editor.cutTool", ["X"]), tool("editor.reveal.position", ["G"]), tool("editor.workAreaIn", ["I"]), tool("editor.trimOut", ["W"]), tool("renderQueue.export", ["Cmd+M"])];
  props.commands.push({ id: "renderQueue.export", label: "Export", enabled: true, params: "{}", why: null });
  renderHook(() => useEditorShortcuts(props));
  const press = (key: string, code: string, modifiers = {}) => { fireEvent.keyDown(document, { key, code, ...modifiers }); fireEvent.keyUp(document, { key, code, ...modifiers }); };
  press("c", "KeyC");
  press("p", "KeyP");
  expect(props.onRequest).not.toHaveBeenCalled();
  expect(props.onReveal).not.toHaveBeenCalled();
  press("x", "KeyX");
  press("m", "KeyM", { ctrlKey: true });
  expect(vi.mocked(props.onRequest).mock.calls.map(([binding]) => binding.command)).toEqual(["editor.cutTool", "renderQueue.export"]);
  press("g", "KeyG");
  expect(props.onReveal).toHaveBeenCalledExactlyOnceWith("position");
  press("i", "KeyI");
  press("w", "KeyW");
  expect(vi.mocked(props.execute).mock.calls).toEqual([["comp.workArea", { set: "begin" }], ["layer.timing", { op: "trimOutToTime" }]]);
});

it("does not trim without a selection", () => {
  const props = options();
  if (props.snapshot) props.snapshot.project.selectedLayers = [];
  props.bindings = [{ key: "editor.trimIn", command: "editor.trimIn", label: "Trim", scope: "Application", keys: ["Q"] }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "q", code: "KeyQ" });
  expect(props.execute).not.toHaveBeenCalled();
});

it("prefers a command that works here when a hidden one shares the key", () => {
  const props = options();
  props.commands.push({ id: "help.docs", label: "Help", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "help.docs", command: "help.docs", label: "Help", scope: "Application", keys: ["F1"] }, { key: "editor.cutTool", command: "editor.cutTool", label: "Schnitt", scope: "Application", keys: ["F1"] }];
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "F1", code: "F1" });
  expect(vi.mocked(props.onRequest).mock.calls.map(([binding]) => binding.command)).toEqual(["editor.cutTool"]);
  expect(props.execute).not.toHaveBeenCalled();
});

function press(key: string, init: Record<string, unknown> = {}) {
  fireEvent.keyDown(document, { key, ...init });
  fireEvent.keyUp(document, { key, ...init });
}

function runningOptions() {
  const running = createLiveValue(true);
  return { running, props: { ...options(), running } };
}

it.each([false, true])("runs keys pressed right after a click in the ruler as soon as the jump is done (busy shown: %s)", (busy) => {
  const { running, props } = runningOptions();
  const { rerender } = renderHook((value) => useEditorShortcuts(value), { initialProps: { ...props, busy } });
  press("d", { ctrlKey: true });
  press(" ", { code: "Space" });
  expect(props.execute).not.toHaveBeenCalled();
  expect(props.onPlayback).not.toHaveBeenCalled();
  const later = vi.fn().mockResolvedValue(true);
  rerender({ ...props, busy, execute: later });
  act(() => running.set(false));
  rerender({ ...props, busy: false, execute: later });
  expect(later).toHaveBeenCalledExactlyOnceWith("edit.duplicate", {});
  expect(props.onPlayback).toHaveBeenCalledExactlyOnceWith("spacebar");
});

it("runs waiting keys one after the other in the order they were pressed", () => {
  const { running, props } = runningOptions();
  props.commands.push({ id: "time.nextFrame", label: "Next", enabled: true, params: "{}", why: null });
  props.bindings.push({ key: "time.nextFrame", command: "time.nextFrame", label: "Next", scope: "Application", keys: ["PageDown"] });
  const execute = vi.fn().mockImplementation(() => { running.set(true); return Promise.resolve(true); });
  renderHook(() => useEditorShortcuts({ ...props, execute }));
  press("d", { ctrlKey: true });
  press("PageDown");
  expect(execute).not.toHaveBeenCalled();
  act(() => running.set(false));
  expect(execute.mock.calls.map(([command]) => command)).toEqual(["edit.duplicate"]);
  act(() => running.set(false));
  expect(execute.mock.calls.map(([command]) => command)).toEqual(["edit.duplicate", "time.nextFrame"]);
});

it.each([
  ["a long command", () => { vi.spyOn(performance, "now").mockReturnValue(performance.now() + LONGEST_WAIT_MS + 1); }],
  ["another click", () => { fireEvent.pointerDown(document.body); }],
  ["an opened dialog", () => { const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog"); document.body.append(dialog); }],
])("drops waiting keys after %s", (_, happen) => {
  const { running, props } = runningOptions();
  renderHook(() => useEditorShortcuts(props));
  press("d", { ctrlKey: true });
  happen();
  act(() => running.set(false));
  expect(props.execute).not.toHaveBeenCalled();
  document.querySelector("[role=dialog]")?.remove();
});

it("does not collect keys during playback", () => {
  const props = options();
  const { rerender } = renderHook((value) => useEditorShortcuts(value), { initialProps: { ...props, busy: true, playing: true } });
  press("d", { ctrlKey: true });
  rerender({ ...props, busy: false, playing: false });
  expect(props.execute).not.toHaveBeenCalled();
});

it("collects no key repeats and ends the line with saving", () => {
  const { running, props } = runningOptions();
  if (props.snapshot) props.snapshot.project.path = "/project.ecproj";
  for (const [id, key] of [["layer.moveLater", "PageDown"], ["file.save", "Cmd+S"]]) {
    props.commands.push({ id, label: id, enabled: true, params: "{}", why: null });
    props.bindings.push({ key: id, command: id, label: id, scope: "Application", keys: [key] });
  }
  renderHook(() => useEditorShortcuts(props));
  fireEvent.keyDown(document, { key: "PageDown" });
  fireEvent.keyDown(document, { key: "PageDown", repeat: true });
  fireEvent.keyDown(document, { key: "PageDown", repeat: true });
  fireEvent.keyUp(document, { key: "PageDown" });
  press("s", { ctrlKey: true });
  press("d", { ctrlKey: true });
  act(() => running.set(false));
  expect(vi.mocked(props.execute).mock.calls.map(([command]) => command)).toEqual(["layer.moveLater", "file.save"]);
});

it("never deletes the layer while its mask is being shaped", () => {
  const props = options();
  props.commands.push({ id: "edit.clear", label: "Clear", enabled: true, params: "{}", why: null });
  props.bindings = [{ key: "clear", command: "edit.clear", label: "Löschen", scope: "Edit", keys: ["Delete"] }];
  const tangents = [[0, 0], [0, 0], [0, 0]];
  const path = { path: "masks/mask/path", uid: 3, name: "Pfad", type: "path", value: { vertices: [[0, 0], [9, 0], [9, 9]], in_tangents: tangents, out_tangents: tangents, closed: true } };
  const withMasks = (masks: unknown[], keys: unknown[] = []) => snapshotSchema.parse({ ...props.snapshot, project: { ...props.snapshot?.project, selectedKeys: keys }, layer: { properties: { path: "", uid: 0, name: "", children: [{ path: "masks", uid: 1, name: "Masken", children: masks }] } } });
  const mask = { path: "masks/mask", uid: 2, name: "Maske", children: [path] };
  const erase = vi.fn();
  const { setLayer, select, setErase } = useMaskEditingStore.getState();
  setLayer(maskEditingKey(1, 1));
  setErase(erase);
  props.snapshot = withMasks([mask]);
  const { rerender } = renderHook(() => useEditorShortcuts(props));
  const press = () => { rerender(); fireEvent.keyDown(document, { key: "Delete" }); fireEvent.keyUp(document, { key: "Delete" }); };
  press();
  expect(erase).not.toHaveBeenCalled();
  select({ mask: 2, points: [1] });
  press();
  expect(erase).toHaveBeenCalledOnce();
  expect(props.execute).not.toHaveBeenCalled();
  props.snapshot = withMasks([mask], [{ layer: 1, prop: 3, time: 0 }]);
  press();
  expect(props.execute).toHaveBeenCalledTimes(1);
  props.snapshot = withMasks([]);
  press();
  expect(props.execute).toHaveBeenCalledTimes(2);
  props.snapshot = withMasks([mask]);
  setLayer(null);
  press();
  expect(props.execute).toHaveBeenCalledTimes(3);
  expect(erase).toHaveBeenCalledOnce();
  setErase(null);
});

it.each(["layer-name", "layer-duration-bar", "timeline-track-clip"])("plays with Space after a click on a clip and still selects another clip with the keyboard (%s)", (name) => {
  const props = options();
  renderHook(() => useEditorShortcuts(props));
  const clip = document.body.appendChild(document.createElement("button"));
  clip.className = name;
  clip.focus();
  clip.ariaPressed = "false";
  expect(fireEvent.keyDown(clip, { key: " ", code: "Space" })).toBe(true);
  fireEvent.keyUp(clip, { key: " ", code: "Space" });
  expect(props.onPlayback).not.toHaveBeenCalled();
  clip.ariaPressed = "true";
  expect(fireEvent.keyDown(clip, { key: " ", code: "Space" })).toBe(false);
  fireEvent.keyUp(clip, { key: " ", code: "Space" });
  expect(props.onPlayback).toHaveBeenCalledExactlyOnceWith("spacebar");
  clip.remove();
});
