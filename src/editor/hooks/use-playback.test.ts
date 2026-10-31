import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePlayback } from "./use-playback";
import type { PlaybackOptions } from "../types/shortcuts";

const { engineCall } = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../lib/engine", async (importOriginal) => ({ ...await importOriginal<typeof import("../lib/engine")>(), engineCall }));

const snapshot: PlaybackOptions["snapshot"] = {
  project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null, viewer: [],
  comp: { id: 1, name: "Main", width: 64, height: 36, frameRate: 30, duration: 5, layers: [] },
};
const settings = { loop: true, moveTimeToPreviewTime: true, plan: { start: 0, end: 2, first: 1, step: 1, fps: 30 } };
let now = 0;
let id = 0;
const callbacks = new Map<number, FrameRequestCallback>();
const bitmaps: ImageBitmap[] = [];
const drawImage = vi.fn();

beforeEach(() => {
  engineCall.mockReset().mockImplementation(async (command: string) => command === "playback.settings.get"
    ? settings : { src: "data:image/png;base64,ZnJhbWU=", time: 0 });
  now = 0;
  callbacks.clear();
  bitmaps.length = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => { callbacks.delete(key); });
  vi.stubGlobal("createImageBitmap", vi.fn(async () => {
    const bitmap = { width: 64, height: 36, close: vi.fn() };
    bitmaps.push(bitmap);
    return bitmap;
  }));
});
afterEach(() => vi.unstubAllGlobals());

function setup(overrides: Partial<PlaybackOptions> = {}) {
  const execute = vi.fn().mockResolvedValue(true);
  const hook = renderHook((props: Partial<PlaybackOptions>) => usePlayback({ snapshot, busy: false, execute, previewRevision: 0, ...props }), { initialProps: overrides });
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "getContext", { value: () => ({ drawImage }) });
  hook.result.current.surface.canvasRef.current = canvas;
  return { ...hook, execute };
}

function tick(time: number) {
  now = time;
  const pending = [...callbacks.values()];
  callbacks.clear();
  act(() => { for (const callback of pending) callback(time); });
}

it("prepares every image, plays without engine calls, and synchronizes time only on stop", async () => {
  const { result, execute } = setup();
  act(() => result.current.togglePlayback("numpad0"));
  expect(result.current.surface.preparing).toBe(true);
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(engineCall.mock.calls).toEqual([
    ["playback.settings.get", { shortcut: "numpad0" }],
    ["l8.frame", { time: 0, maxSide: 64 }], ["l8.frame", { time: 1 / 30, maxSide: 64 }], ["l8.frame", { time: 2 / 30, maxSide: 64 }],
  ]);
  expect(execute).not.toHaveBeenCalled();
  tick(34);
  tick(67);
  tick(100);
  expect(engineCall).toHaveBeenCalledTimes(4);
  await act(async () => result.current.togglePlayback());
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { frame: 1 });
  expect(result.current.playing).toBe(false);
  expect(callbacks.size).toBe(0);
});

it("reuses decoded frames on restart and releases them after a content edit", async () => {
  const { result, rerender } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  await act(async () => result.current.togglePlayback());
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(engineCall.mock.calls.filter(([command]) => command === "l8.frame")).toHaveLength(3);
  rerender({ previewRevision: 1 });
  expect(result.current.playing).toBe(false);
  for (const bitmap of bitmaps) expect(bitmap.close).toHaveBeenCalledOnce();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(engineCall.mock.calls.filter(([command]) => command === "l8.frame")).toHaveLength(6);
});

it("ignores late settings after cancellation and does not start stale playback", async () => {
  let complete = (_value: unknown) => {};
  engineCall.mockReturnValueOnce(new Promise((resolve) => { complete = resolve; }));
  const { result, execute } = setup();
  act(() => result.current.togglePlayback());
  act(() => result.current.togglePlayback("stop"));
  await act(async () => complete(settings));
  expect(result.current.playing).toBe(false);
  expect(engineCall).toHaveBeenCalledOnce();
  expect(execute).not.toHaveBeenCalled();
  expect(drawImage).not.toHaveBeenCalled();
});

it("waits for decoding to finish before starting and disposes late images after cancellation", async () => {
  let complete = (_value: ImageBitmap) => {};
  vi.mocked(createImageBitmap).mockReturnValueOnce(new Promise((resolve) => { complete = resolve; }));
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(createImageBitmap).toHaveBeenCalledOnce());
  expect(result.current.surface.active).toBe(false);
  expect(callbacks.size).toBe(0);
  act(() => result.current.togglePlayback());
  const bitmap = { width: 64, height: 36, close: vi.fn() };
  await act(async () => complete(bitmap));
  expect(bitmap.close).toHaveBeenCalledOnce();
  expect(result.current.playbackError).toBeNull();
  expect(result.current.playing).toBe(false);
});

it("honors returning to the original time and stops on window blur", async () => {
  engineCall.mockResolvedValueOnce({ ...settings, moveTimeToPreviewTime: false });
  const { result, execute } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  act(() => window.dispatchEvent(new Event("blur")));
  expect(result.current.playing).toBe(false);
  expect(execute).not.toHaveBeenCalled();
});

it("stops on composition changes and releases all resources on unmount", async () => {
  const { result, rerender, unmount } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  rerender({ snapshot: { ...snapshot, comp: null } });
  expect(result.current.playing).toBe(false);
  expect(callbacks.size).toBe(0);
  for (const bitmap of bitmaps) expect(bitmap.close).toHaveBeenCalledOnce();
  unmount();
});

it("reports errors during preparation and stops", async () => {
  engineCall.mockRejectedValueOnce(new Error("Preview failed"));
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.playbackError).toBe("Preview failed"));
  expect(result.current.playing).toBe(false);
});

it("keeps the last image visible until the editor has synchronized and ignores repeated stops", async () => {
  let complete = (_value: boolean) => {};
  const { result, execute } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  execute.mockReturnValueOnce(new Promise((resolve) => { complete = resolve; }));
  act(() => result.current.togglePlayback("stop"));
  act(() => result.current.togglePlayback("stop"));
  expect(execute).toHaveBeenCalledOnce();
  expect(result.current.surface.active).toBe(true);
  expect(callbacks.size).toBe(0);
  await act(async () => complete(true));
  expect(result.current.surface.active).toBe(false);
  expect(result.current.playing).toBe(false);
});

it("reports a failed time synchronization and leaves playback stopped", async () => {
  const { result, execute } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  execute.mockRejectedValueOnce(new Error("Seek failed"));
  await act(async () => result.current.togglePlayback("stop"));
  expect(result.current.playbackError).toBe("Seek failed");
  expect(result.current.playing).toBe(false);
});

it("ignores playback without a composition or while an edit is pending", () => {
  const { result, rerender } = setup({ busy: true });
  act(() => result.current.togglePlayback());
  rerender({ snapshot: null });
  act(() => result.current.togglePlayback());
  expect(engineCall).not.toHaveBeenCalled();
});
