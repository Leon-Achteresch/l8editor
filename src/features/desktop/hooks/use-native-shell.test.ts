import { act, render, renderHook, waitFor } from "@testing-library/react";
import { createElement, StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { EventCallback, UnlistenFn } from "@tauri-apps/api/event";
import type { Webview } from "@tauri-apps/api/webview";
import { CloseRequestedEvent } from "@tauri-apps/api/window";
import type { Window as TauriWindow } from "@tauri-apps/api/window";
import { dispatchDesktopCommand } from "../lib/editor-commands";
import { protectUnsavedProject } from "../lib/project-safety";
import { exportIsRunning } from "../lib/update-safety";
import { ProjectSaveError } from "../lib/project-save-error";
import { useNativeShell } from "./use-native-shell";
import { useNativeShellSession } from "./use-native-shell-session";
import { NativeShellProvider } from "../native-shell-provider";
import { useChatPanelStore } from "@/stores/chat-panel-store";
import type { NativeShellSession } from "../types/native-shell";

const native = vi.hoisted(() => ({
  listen: vi.fn<(event: string, callback: EventCallback<unknown>) => Promise<UnlistenFn>>(),
  drop: vi.fn<Webview["onDragDropEvent"]>(),
  close: vi.fn<TauriWindow["onCloseRequested"]>(),
  message: vi.fn(), exit: vi.fn(), unlisten: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: vi.fn().mockResolvedValue([]) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: native.listen }));
vi.mock("@tauri-apps/api/window", async (original) => ({ ...await original<typeof import("@tauri-apps/api/window")>(), getCurrentWindow: () => ({ onCloseRequested: native.close }) }));
vi.mock("@tauri-apps/api/webview", () => ({ getCurrentWebview: () => ({ onDragDropEvent: native.drop }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ message: native.message }));
vi.mock("@tauri-apps/plugin-process", () => ({ exit: native.exit }));
vi.mock("../lib/editor-commands", () => ({ dispatchDesktopCommand: vi.fn().mockReturnValue(true) }));
vi.mock("../lib/project-safety", () => ({ protectUnsavedProject: vi.fn() }));
vi.mock("../lib/update-safety", () => ({ exportIsRunning: vi.fn() }));

beforeEach(() => {
  native.listen.mockReset().mockResolvedValue(native.unlisten);
  native.drop.mockReset().mockResolvedValue(native.unlisten);
  native.close.mockReset().mockResolvedValue(native.unlisten);
  native.message.mockReset().mockResolvedValue(undefined);
  native.exit.mockReset().mockResolvedValue(undefined);
  native.unlisten.mockClear();
  vi.mocked(protectUnsavedProject).mockReset().mockResolvedValue(true);
  vi.mocked(exportIsRunning).mockReset().mockResolvedValue(false);
});
afterEach(() => { window.location.hash = ""; });
function action(payload: unknown) {
  const callback = native.listen.mock.calls[0]?.[1];
  if (!callback) throw new Error("Missing native action subscription");
  callback({ event: "desktop:action", id: 1, payload });
}
function drop(payload: unknown) {
  const callback = native.drop.mock.calls[0]?.[0];
  if (!callback) throw new Error("Missing native drop subscription");
  Reflect.apply(callback, undefined, [{ event: "tauri://drag-drop", id: 2, payload }]);
}
function close() {
  const callback = native.close.mock.calls[0]?.[0];
  if (!callback) throw new Error("Missing close subscription");
  const event = new CloseRequestedEvent({ event: "tauri://close-requested", id: 3, payload: null });
  callback(event);
  return event;
}

it.each(["/tmp/QA project.ecproj", "/tmp/Grüße.ECPROJX", "/tmp/Übergabe.l8pack"])("opens a dropped project instead of importing it as media: %s", (path) => {
  renderHook(() => useNativeShell(vi.fn(), false));
  act(() => { drop({ type: "drop", paths: [path] }); });
  expect(dispatchDesktopCommand).toHaveBeenCalledExactlyOnceWith("file.open", { path });
});
it("leaves media to the studio chat while it is shown, but still opens projects", () => {
  const zone = document.body.appendChild(document.createElement("div"));
  zone.dataset.studioDrop = "on";
  renderHook(() => useNativeShell(vi.fn(), false));
  act(() => { drop({ type: "drop", paths: ["/tmp/clip.mp4"], position: { x: 1, y: 1 } }); });
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
  act(() => { drop({ type: "drop", paths: ["/tmp/film.ecproj"], position: { x: 1, y: 1 } }); });
  expect(dispatchDesktopCommand).toHaveBeenCalledWith("file.open", { path: "/tmp/film.ecproj" });
  zone.remove();
});

it("imports multiple media paths and ignores malformed or non-drop events", () => {
  renderHook(() => useNativeShell(vi.fn(), false));
  act(() => { drop({ type: "over" }); drop({ type: "drop", paths: [] }); drop({ type: "drop", paths: [null] }); });
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
  act(() => { drop({ type: "drop", paths: ["/tmp/one.png", "/tmp/two.wav"] }); });
  expect(dispatchDesktopCommand).toHaveBeenCalledExactlyOnceWith("file.import", { paths: ["/tmp/one.png", "/tmp/two.wav"] });
});
it("rejects mixed or multiple project drops before importing anything", async () => {
  renderHook(() => useNativeShell(vi.fn(), false));
  act(() => { drop({ type: "drop", paths: ["/tmp/one.ecprojx", "/tmp/two.png"] }); });
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
  await waitFor(() => expect(native.message).toHaveBeenCalledWith(expect.stringContaining("einzeln"), expect.anything()));
});
it("keeps native undo inside a focused input and outside the engine", () => {
  const undo = vi.fn().mockReturnValue(true);
  Object.defineProperty(document, "execCommand", { configurable: true, value: undo });
  renderHook(() => useNativeShell(vi.fn(), false));
  const input = document.createElement("input"); document.body.append(input); input.focus();
  act(() => { action("edit.undo"); action("edit.redo"); });
  expect(undo.mock.calls).toEqual([["undo"], ["redo"]]);
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
  input.remove();
});
it("does not undo the project behind a modal dialog", () => {
  renderHook(() => useNativeShell(vi.fn(), false));
  const dialog = document.createElement("div"); dialog.setAttribute("role", "dialog"); document.body.append(dialog);
  act(() => { action("edit.undo"); });
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
  dialog.remove();
});
it("routes supported native actions and ignores unknown payloads", () => {
  const check = vi.fn();
  renderHook(() => useNativeShell(check, false));
  act(() => { action("edit.undo"); action("file.save"); action("unsupported"); action(null); action("desktop.updates"); });
  expect(vi.mocked(dispatchDesktopCommand).mock.calls).toEqual([["edit.undo"], ["file.save"]]);
  expect(check).toHaveBeenCalledOnce();
  expect(window.location.hash).toBe("#/settings/desktop");
});
it("blocks actions during installation and always intercepts closing", async () => {
  renderHook(() => useNativeShell(vi.fn(), true));
  act(() => { action("file.open"); drop({ type: "drop", paths: ["/tmp/a.png"] }); });
  const event = close();
  expect(event.isPreventDefault()).toBe(true);
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
  expect(protectUnsavedProject).not.toHaveBeenCalled();
  expect(native.exit).not.toHaveBeenCalled();
});
it("keeps the window open after cancelling the dirty-project prompt", async () => {
  vi.mocked(protectUnsavedProject).mockResolvedValue(false);
  renderHook(() => useNativeShell(vi.fn(), false));
  const event = close();
  await act(async () => {});
  expect(event.isPreventDefault()).toBe(true);
  expect(native.exit).not.toHaveBeenCalled();
});
it("asks before closing while an export runs and keeps it running unless the user agrees", async () => {
  vi.mocked(exportIsRunning).mockResolvedValue(true);
  native.message.mockResolvedValueOnce("Weiter exportieren").mockResolvedValueOnce("Abbrechen und schließen");
  renderHook(() => useNativeShell(vi.fn(), false));
  await act(async () => { close(); });
  expect(native.message).toHaveBeenCalledExactlyOnceWith("Export läuft noch. Abbrechen und schließen?", expect.objectContaining({ kind: "warning" }));
  expect(protectUnsavedProject).not.toHaveBeenCalled();
  expect(native.exit).not.toHaveBeenCalled();
  await act(async () => { action("desktop.quit"); });
  await waitFor(() => expect(native.exit).toHaveBeenCalledExactlyOnceWith(0));
  expect(protectUnsavedProject).toHaveBeenCalledOnce();
});
it("does not quit after the session unmounts while the save prompt is open", async () => {
  let finish: (saved: boolean) => void = () => {};
  vi.mocked(protectUnsavedProject).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const { unmount } = renderHook(() => useNativeShell(vi.fn(), false));
  close(); unmount();
  await act(async () => { finish(true); });
  expect(native.exit).not.toHaveBeenCalled();
});
it("reports a failed save prompt and prevents concurrent quit prompts", async () => {
  let fail: (cause: unknown) => void = () => {};
  vi.mocked(protectUnsavedProject).mockReturnValue(new Promise((_resolve, reject) => { fail = reject; }));
  renderHook(() => useNativeShell(vi.fn(), false));
  await act(async () => { close(); close(); });
  expect(protectUnsavedProject).toHaveBeenCalledOnce();
  await act(async () => { fail(new Error("Disk unavailable")); });
  expect(native.message).toHaveBeenCalledWith(expect.stringContaining("nicht geprüft"), expect.objectContaining({ kind: "warning" }));
  expect(native.exit).not.toHaveBeenCalled();
});
it("names a failed save instead of a failed check before quitting", async () => {
  vi.mocked(protectUnsavedProject).mockRejectedValue(new ProjectSaveError("cannot write D:\\Film.ecproj: Zugriff verweigert (os error 5)"));
  renderHook(() => useNativeShell(vi.fn(), false));
  close();
  await waitFor(() => expect(native.message).toHaveBeenCalledWith(expect.stringContaining("schreibgeschützt"), expect.objectContaining({ kind: "warning" })));
  expect(native.message).not.toHaveBeenCalledWith(expect.stringContaining("nicht geprüft"), expect.anything());
});
it("quits without saving only after the user confirms an unresponsive engine", async () => {
  vi.mocked(protectUnsavedProject).mockRejectedValue(new Error("Die Engine reagiert nicht."));
  native.message.mockResolvedValue("Ohne Speichern beenden");
  renderHook(() => useNativeShell(vi.fn(), false));
  close();
  await waitFor(() => expect(native.exit).toHaveBeenCalledWith(0));
  expect(protectUnsavedProject).toHaveBeenCalledWith("Beenden", true, expect.objectContaining({ readyTimeoutMs: expect.any(Number) }));
});
it("unsubscribes late native subscriptions after unmount", async () => {
  let finish: (unlisten: UnlistenFn) => void = () => {};
  native.listen.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const { unmount } = renderHook(() => useNativeShell(vi.fn(), false));
  await act(async () => {});
  unmount();
  await act(async () => { finish(native.unlisten); });
  expect(native.unlisten).toHaveBeenCalledTimes(3);
});

it("ignores events delivered after the owning session has unmounted", () => {
  const { unmount } = renderHook(() => useNativeShell(vi.fn(), false));
  unmount();
  act(() => { action("file.open"); drop({ type: "drop", paths: ["/tmp/late.png"] }); close(); });
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
  expect(protectUnsavedProject).not.toHaveBeenCalled();
});

function Session({ checkUpdates, installing }: NativeShellSession) {
  useNativeShellSession(checkUpdates, installing);
  return null;
}

it("keeps native quit and close available without an authenticated desktop session", async () => {
  render(createElement(NativeShellProvider, null, "Sign in"));
  act(() => { action("file.open"); action("desktop.settings"); drop({ type: "drop", paths: ["/tmp/locked.png"] }); });
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
  expect(window.location.hash).toBe("");
  expect(close().isPreventDefault()).toBe(true);
  await waitFor(() => expect(native.exit).toHaveBeenCalledExactlyOnceWith(0));
});

it("retains one native subscription after sign-out and stops forwarding session actions", async () => {
  const checkUpdates = vi.fn().mockResolvedValue(undefined);
  const view = render(createElement(NativeShellProvider, null, createElement(Session, { checkUpdates, installing: false })));
  act(() => { action("file.save"); });
  expect(dispatchDesktopCommand).toHaveBeenCalledExactlyOnceWith("file.save");
  view.rerender(createElement(NativeShellProvider, null, "Signed out"));
  act(() => { action("file.open"); action("desktop.updates"); action("desktop.quit"); });
  await waitFor(() => expect(native.exit).toHaveBeenCalledExactlyOnceWith(0));
  expect(native.listen.mock.calls.filter(([event]) => event === "desktop:action")).toHaveLength(1);
  expect(dispatchDesktopCommand).toHaveBeenCalledTimes(1);
  expect(checkUpdates).not.toHaveBeenCalled();
});

it("uses current update controls and blocks quit throughout installation", async () => {
  const first = vi.fn().mockResolvedValue(undefined);
  const latest = vi.fn().mockResolvedValue(undefined);
  const view = render(createElement(NativeShellProvider, null, createElement(Session, { checkUpdates: first, installing: false })));
  view.rerender(createElement(NativeShellProvider, null, createElement(Session, { checkUpdates: latest, installing: true })));
  act(() => { action("desktop.quit"); close(); action("desktop.updates"); });
  expect(protectUnsavedProject).not.toHaveBeenCalled();
  expect(first).not.toHaveBeenCalled();
  expect(latest).not.toHaveBeenCalled();
  view.rerender(createElement(NativeShellProvider, null, createElement(Session, { checkUpdates: latest, installing: false })));
  act(() => { action("desktop.updates"); });
  expect(latest).toHaveBeenCalledOnce();
  expect(first).not.toHaveBeenCalled();
  act(() => { action("desktop.quit"); });
  await waitFor(() => expect(native.exit).toHaveBeenCalledExactlyOnceWith(0));
  expect(native.listen.mock.calls.filter(([event]) => event === "desktop:action")).toHaveLength(1);
});

it("rechecks the installation lock after an outstanding quit prompt resolves", async () => {
  let finish: (saved: boolean) => void = () => {};
  vi.mocked(protectUnsavedProject).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const { rerender } = renderHook((installing) => useNativeShell(vi.fn(), installing), { initialProps: false });
  close();
  rerender(true);
  await act(async () => { finish(true); });
  expect(native.exit).not.toHaveBeenCalled();
});

it("does not show a late failure dialog after the native shell unmounts", async () => {
  let fail: (cause: unknown) => void = () => {};
  vi.mocked(protectUnsavedProject).mockReturnValue(new Promise((_resolve, reject) => { fail = reject; }));
  const { unmount } = renderHook(() => useNativeShell(vi.fn(), false));
  close();
  unmount();
  await act(async () => { fail(new Error("Late save failure")); });
  expect(native.message).not.toHaveBeenCalled();
  expect(native.exit).not.toHaveBeenCalled();
});

it("dispatches once under StrictMode even when a disposed native callback arrives", async () => {
  render(createElement(StrictMode, null, createElement(NativeShellProvider, null,
    createElement(Session, { checkUpdates: vi.fn().mockResolvedValue(undefined), installing: false }))));
  await act(async () => {});
  act(() => {
    for (const [, callback] of native.listen.mock.calls) callback({ event: "desktop:action", id: 1, payload: "file.save" });
  });
  expect(dispatchDesktopCommand).toHaveBeenCalledExactlyOnceWith("file.save");
  expect(native.unlisten).toHaveBeenCalledTimes(3);
});

it("opens the report from the help menu of the system", () => {
  useChatPanelStore.setState({ open: null });
  renderHook(() => useNativeShell(vi.fn(), false));
  act(() => { action("help.report"); });
  expect(useChatPanelStore.getState().open).toBe(true);
  expect(dispatchDesktopCommand).not.toHaveBeenCalledWith("help.report");
});
