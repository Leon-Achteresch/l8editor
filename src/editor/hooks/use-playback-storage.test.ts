import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { usePlayback } from "./use-playback";
import type { PreviewBuffer, PreviewBufferOptions, PreviewPlayerOptions } from "../playback/types/preview";
import type { PlaybackOptions } from "../types/shortcuts";

const { engineCall, preparePreview, playPreview } = vi.hoisted(() => ({
  engineCall: vi.fn(), preparePreview: vi.fn(), playPreview: vi.fn(),
}));
vi.mock("../lib/engine", () => ({ engineCall }));
vi.mock("../playback/lib/preview-buffer", () => ({ preparePreview }));
vi.mock("../playback/lib/preview-player", () => ({ playPreview }));

const snapshot: PlaybackOptions["snapshot"] = {
  project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null, viewer: [],
  comp: { id: 1, name: "Full HD", width: 1920, height: 1080, frameRate: 30, duration: 10, layers: [] },
};

beforeEach(() => {
  engineCall.mockReset().mockResolvedValue({ loop: true, moveTimeToPreviewTime: false,
    plan: { start: 0, first: 0, end: 299, step: 1, fps: 30 } });
  preparePreview.mockReset();
  playPreview.mockReset().mockReturnValue(() => 0);
});

function setup() {
  const buffer: PreviewBuffer = { frames: new Map(), width: 1920, height: 1080, pending: false,
    preparedFrames: 300, dispose: vi.fn(), waitForFrame: vi.fn().mockResolvedValue(undefined) };
  preparePreview.mockImplementation(async ({ onReady, onProgress }: PreviewBufferOptions) => {
    onReady?.(buffer);
    onProgress(1);
    return buffer;
  });
  const hook = renderHook(() => usePlayback({ snapshot, busy: false, execute: vi.fn(), previewRevision: 0 }));
  hook.result.current.surface.canvasRef.current = document.createElement("canvas");
  return { ...hook, buffer };
}

it("waits for an evicted start image before restarting the finished cache", async () => {
  const { result, buffer } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.progress).toBe(1));
  await act(async () => result.current.togglePlayback("stop"));
  let loaded = () => {};
  const waitForFrame = vi.fn(() => new Promise<void>((resolve) => { loaded = resolve; }));
  buffer.waitForFrame = waitForFrame;
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(waitForFrame).toHaveBeenCalledWith(0, expect.any(AbortSignal)));
  expect(result.current.surface.preparing).toBe(true);
  expect(result.current.surface.active).toBe(false);
  expect(playPreview).toHaveBeenCalledOnce();
  await act(async () => loaded());
  expect(result.current.surface.active).toBe(true);
  expect(playPreview).toHaveBeenCalledTimes(2);
  expect(preparePreview).toHaveBeenCalledOnce();
});

it("reports failed cache reloads and prepares a fresh preview on the next attempt", async () => {
  const { result, buffer } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.progress).toBe(1));
  await act(async () => result.current.togglePlayback("stop"));
  buffer.waitForFrame = vi.fn().mockRejectedValue(new Error("Cache read failed"));
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.playbackError).toBe("Cache read failed"));
  expect(buffer.dispose).toHaveBeenCalledOnce();
  expect(result.current.playing).toBe(false);
  expect(playPreview).toHaveBeenCalledOnce();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(preparePreview).toHaveBeenCalledTimes(2));
  expect(result.current.playbackError).toBeNull();
});

it("discards a disk cache when loading fails during playback", async () => {
  const { result, buffer } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.surface.progress).toBe(1));
  const options: PreviewPlayerOptions = playPreview.mock.calls[0][0];
  await act(async () => options.onError(new Error("Disk unavailable")));
  expect(buffer.dispose).toHaveBeenCalledOnce();
  expect(result.current.playbackError).toBe("Disk unavailable");
  expect(result.current.playing).toBe(false);
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(preparePreview).toHaveBeenCalledTimes(2));
});
