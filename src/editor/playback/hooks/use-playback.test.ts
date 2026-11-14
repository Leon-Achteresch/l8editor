import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePlayback } from "./use-playback";
import type { PlaybackOptions } from "../../shortcuts/types/shortcuts";
import type { PreviewStreamOptions } from "../types/preview-stream";

const { engineCall } = vi.hoisted(() => ({ engineCall: vi.fn() }));
const { streamPreview } = vi.hoisted(() => ({ streamPreview: vi.fn() }));
vi.mock("../../lib/engine", async (importOriginal) => ({ ...await importOriginal<typeof import("../../lib/engine")>(), engineCall }));
vi.mock("../lib/preview-stream", () => ({ streamPreview }));

const snapshot: PlaybackOptions["snapshot"] = {
  project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null, viewer: [],
  comp: { id: 1, name: "Main", width: 64, height: 36, frameRate: 30, duration: 5, layers: [] },
};
const settings = { loop: true, moveTimeToPreviewTime: true, plan: { start: 0, end: 2, first: 1, step: 1, fps: 30 } };
let now = 0;
let id = 0;
const callbacks = new Map<number, FrameRequestCallback>();
const putImageData = vi.fn();

beforeEach(() => {
  engineCall.mockReset().mockImplementation(async (command: string) => command === "playback.settings.get"
    ? settings : { src: "data:image/png;base64,ZnJhbWU=", time: 0 });
  now = 0;
  callbacks.clear();
  vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
  streamPreview.mockReset().mockImplementation(async ({ frames, signal, onFrame }: PreviewStreamOptions) => {
    for (const frame of frames) {
      signal.throwIfAborted();
      await onFrame({ frame, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
    }
  });
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => { callbacks.delete(key); });
});
afterEach(() => vi.unstubAllGlobals());

function setup(overrides: Partial<PlaybackOptions> = {}) {
  const execute = vi.fn().mockResolvedValue(true);
  const hook = renderHook((props: Partial<PlaybackOptions>) => usePlayback({ snapshot, busy: false, execute, previewRevision: 0, ...props }), { initialProps: overrides });
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "getContext", { value: () => ({ putImageData }) });
  hook.result.current.surface.canvasRef.current = canvas;
  return { ...hook, execute };
}

function tick(time: number) {
  now = time;
  const pending = [...callbacks.values()];
  callbacks.clear();
  act(() => { for (const callback of pending) callback(time); });
}

function pauseNativeProducer() {
  let complete = () => {};
  const pending = new Promise<void>((resolve) => { complete = resolve; });
  streamPreview.mockImplementationOnce(async ({ frames, signal, onFrame }: PreviewStreamOptions) => {
    await pending;
    for (const frame of frames) {
      signal.throwIfAborted();
      await onFrame({ frame, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
    }
  });
  return complete;
}

it("prepares every image, plays without engine calls, and synchronizes time only on stop", async () => {
  const { result, execute } = setup();
  act(() => result.current.togglePlayback("numpad0"));
  expect(result.current.surface.preparing).toBe(true);
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(engineCall.mock.calls).toEqual([
    ["playback.settings.get", { shortcut: "numpad0" }],
  ]);
  expect(streamPreview).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ comp: 1, frames: [0, 1, 2] }));
  expect(execute).not.toHaveBeenCalled();
  tick(34);
  tick(67);
  tick(100);
  expect(engineCall).toHaveBeenCalledOnce();
  await act(async () => result.current.togglePlayback());
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { frame: 1 });
  expect(result.current.playing).toBe(false);
  expect(callbacks.size).toBe(0);
});

it("reuses pixel buffers on restart and invalidates them after a content edit", async () => {
  const { result, rerender } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  await act(async () => result.current.togglePlayback());
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(streamPreview).toHaveBeenCalledOnce();
  expect(result.current.surface.progress).toBe(1);
  rerender({ previewRevision: 1 });
  expect(result.current.playing).toBe(false);
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(streamPreview).toHaveBeenCalledTimes(2);
});

it("coalesces progress updates while publishing the completed buffer immediately", async () => {
  engineCall.mockResolvedValueOnce({ ...settings, plan: { ...settings.plan, first: 0, end: 3 } });
  let publish: PreviewStreamOptions["onFrame"] = async () => {};
  let complete = () => {};
  streamPreview.mockImplementationOnce(async ({ onFrame }: PreviewStreamOptions) => {
    publish = onFrame;
    await new Promise<void>((resolve) => { complete = resolve; });
  });
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(streamPreview).toHaveBeenCalledOnce());
  const frame = (index: number) => ({ frame: index, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
  await act(async () => publish(frame(0)));
  expect(result.current.surface.progress).toBe(0.25);
  now = 10;
  await act(async () => publish(frame(1)));
  expect(result.current.surface.progress).toBe(0.25);
  now = 110;
  await act(async () => publish(frame(2)));
  expect(result.current.surface.progress).toBe(0.75);
  now = 120;
  await act(async () => publish(frame(3)));
  expect(result.current.surface.progress).toBe(1);
  await act(async () => complete());
  expect(result.current.surface.active).toBe(true);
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
  expect(putImageData).not.toHaveBeenCalled();
});

it("waits for every native frame and cancels preparation without starting stale playback", async () => {
  const complete = pauseNativeProducer();
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(streamPreview).toHaveBeenCalledOnce());
  expect(result.current.surface.active).toBe(false);
  expect(callbacks.size).toBe(0);
  act(() => result.current.togglePlayback());
  expect(streamPreview.mock.calls[0][0].signal.aborted).toBe(true);
  await act(async () => complete());
  expect(result.current.playbackError).toBeNull();
  expect(result.current.playing).toBe(false);
});

it("continues across blur and visibility changes and honors the original time on manual stop", async () => {
  engineCall.mockResolvedValueOnce({ ...settings, moveTimeToPreviewTime: false });
  const { result, execute } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  act(() => window.dispatchEvent(new Event("blur")));
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current.surface.active).toBe(true);
  tick(1000);
  expect(execute).not.toHaveBeenCalled();
  await act(async () => result.current.togglePlayback("stop"));
  expect(result.current.playing).toBe(false);
  expect(execute).not.toHaveBeenCalled();
});

it("keeps preparation alive while the window is hidden", async () => {
  const complete = pauseNativeProducer();
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(streamPreview).toHaveBeenCalledOnce());
  act(() => window.dispatchEvent(new Event("blur")));
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current.surface.preparing).toBe(true);
  expect(streamPreview.mock.calls[0][0].signal.aborted).toBe(false);
  await act(async () => complete());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
});

it("starts immediately and finishes the remaining cache while already playing in the background", async () => {
  let publish: PreviewStreamOptions["onFrame"] = async () => {};
  let finish = () => {};
  streamPreview.mockImplementationOnce(async ({ onFrame }: PreviewStreamOptions) => {
    publish = onFrame;
    await new Promise<void>((resolve) => { finish = resolve; });
  });
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(streamPreview).toHaveBeenCalledOnce());
  const frame = (frame: number) => ({ frame, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
  await act(async () => publish(frame(1)));
  expect(result.current.surface.active).toBe(true);
  expect(result.current.surface.preparing).toBe(false);
  expect(result.current.surface.progress).toBeCloseTo(1 / 3);
  act(() => window.dispatchEvent(new Event("blur")));
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(streamPreview.mock.calls[0][0].signal.aborted).toBe(false);
  await act(async () => { await publish(frame(2)); await publish(frame(0)); finish(); });
  expect(result.current.surface.progress).toBe(1);
  expect(result.current.surface.active).toBe(true);
  await act(async () => result.current.togglePlayback("stop"));
});

it("reports native failures that occur after playback has already started", async () => {
  let publish: PreviewStreamOptions["onFrame"] = async () => {};
  let fail = (_error: Error) => {};
  streamPreview.mockImplementationOnce(async ({ onFrame }: PreviewStreamOptions) => {
    publish = onFrame;
    await new Promise<void>((_resolve, reject) => { fail = reject; });
  });
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(streamPreview).toHaveBeenCalledOnce());
  await act(async () => publish({ frame: 1, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) }));
  expect(result.current.surface.active).toBe(true);
  await act(async () => fail(new Error("Background render failed")));
  expect(result.current.playbackError).toBe("Background render failed");
  expect(result.current.playing).toBe(false);
  expect(callbacks.size).toBe(0);
});

it("cancels an unfinished background cache on stop and renders a fresh cache on restart", async () => {
  streamPreview.mockImplementationOnce(async ({ onFrame, signal }: PreviewStreamOptions) => {
    await onFrame({ frame: 1, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
    await new Promise<void>((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  });
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(result.current.surface.progress).toBeLessThan(1);
  await act(async () => result.current.togglePlayback("stop"));
  expect(streamPreview.mock.calls[0][0].signal.aborted).toBe(true);
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(streamPreview).toHaveBeenCalledTimes(2);
  expect(result.current.playbackError).toBeNull();
});

it("stops on composition changes and releases all resources on unmount", async () => {
  const { result, rerender, unmount } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  rerender({ snapshot: { ...snapshot, comp: null } });
  expect(result.current.playing).toBe(false);
  expect(callbacks.size).toBe(0);
  expect(streamPreview.mock.calls[0][0].signal.aborted).toBe(true);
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

it("starts from button click events using the default playback shortcut", async () => {
  const { result } = setup();
  act(() => result.current.togglePlayback(new MouseEvent("click")));
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(engineCall).toHaveBeenCalledWith("playback.settings.get", { shortcut: "spacebar" });
  expect(result.current.playbackError).toBeNull();
});

it("reuses the same preview after saving without a content revision", async () => {
  const { result, rerender } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  await act(async () => result.current.togglePlayback("stop"));
  rerender({ snapshot: { ...snapshot, project: { ...snapshot.project, path: "/saved.ecproj", dirty: false } } });
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.active).toBe(true));
  expect(streamPreview).toHaveBeenCalledOnce();
});

it("clears obsolete preview failures when its content changes", async () => {
  engineCall.mockRejectedValueOnce(new Error("Preview failed"));
  const { result, rerender } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.playbackError).toBe("Preview failed"));
  rerender({ previewRevision: 1 });
  expect(result.current.playbackError).toBeNull();
});
