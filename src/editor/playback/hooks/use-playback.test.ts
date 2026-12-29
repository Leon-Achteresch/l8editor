import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { usePlayback } from "./use-playback";
import type { PlaybackOptions } from "../../shortcuts/types/shortcuts";
import type { PreviewRunOptions } from "../types/preview";

const { engineCall, startPreview, cachedPreviewRanges } = vi.hoisted(() => ({ engineCall: vi.fn(), startPreview: vi.fn(), cachedPreviewRanges: vi.fn() }));
vi.mock("../../lib/engine", async (importOriginal) => ({ ...await importOriginal<typeof import("../../lib/engine")>(), engineCall }));
vi.mock("../lib/preview-run", () => ({ startPreview }));
vi.mock("../lib/preview-session", () => ({ cachedPreviewRanges }));

const snapshot: PlaybackOptions["snapshot"] = {
  project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null, viewer: [],
  comp: { id: 1, name: "Main", width: 1920, height: 1080, frameRate: 30, duration: 5, layers: [] },
};
const settings = { loop: true, moveTimeToPreviewTime: true, plan: { start: 0, end: 2, first: 1, step: 1, fps: 30 } };
const stopPreview = vi.fn();
let started = true;

beforeEach(() => {
  started = true;
  stopPreview.mockReset();
  engineCall.mockReset().mockResolvedValue(settings);
  cachedPreviewRanges.mockReset().mockResolvedValue([[0, 1]]);
  startPreview.mockReset().mockResolvedValue({ frame: () => 2, started: () => started, stop: stopPreview });
});

function setup(overrides: Partial<PlaybackOptions> = {}) {
  const execute = vi.fn().mockResolvedValue(true);
  const hook = renderHook((props: Partial<PlaybackOptions>) => usePlayback({ snapshot, busy: false, execute, previewRevision: 0, ...props }), { initialProps: overrides });
  hook.result.current.surface.canvasRef.current = document.createElement("canvas");
  const run = (): PreviewRunOptions => startPreview.mock.lastCall?.[0];
  const play = async () => {
    act(() => hook.result.current.togglePlayback());
    await waitFor(() => expect(startPreview).toHaveBeenCalled());
    await act(async () => run().onPhase("playing"));
  };
  return { ...hook, execute, run, play };
}

it("prepares first, plays when ready and moves the editor time once on stop", async () => {
  const { result, execute, run } = setup();
  act(() => result.current.togglePlayback("numpad0"));
  expect(result.current.surface).toMatchObject({ preparing: true, active: false });
  await waitFor(() => expect(startPreview).toHaveBeenCalledOnce());
  expect(engineCall).toHaveBeenCalledExactlyOnceWith("playback.settings.get", { shortcut: "numpad0" });
  act(() => run().onProgress({ share: 0.5, waitMs: 900 }));
  expect(result.current.surface.progress.get()).toEqual({ share: 0.5, waitMs: 900 });
  act(() => run().onPhase("playing"));
  expect(result.current.surface).toMatchObject({ preparing: false, active: true });
  await act(async () => result.current.togglePlayback());
  expect(stopPreview).toHaveBeenCalled();
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { frame: 2 });
  expect(result.current.playing).toBe(false);
});

it("keeps the last image while buffering", async () => {
  const { result, run, play } = setup();
  await play();
  act(() => run().onPhase("buffering"));
  expect(result.current.surface).toMatchObject({ preparing: true, active: true });
});

it("does not move the editor time when stopped before the first frame", async () => {
  started = false;
  const { result, execute } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(startPreview).toHaveBeenCalled());
  await act(async () => {});
  await act(async () => result.current.togglePlayback());
  expect(execute).not.toHaveBeenCalled();
  expect(result.current.playing).toBe(false);
});

it("ignores late settings after cancellation", async () => {
  let answer = (_value: unknown) => {};
  engineCall.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  const { result } = setup();
  act(() => result.current.togglePlayback());
  await act(async () => result.current.togglePlayback());
  await act(async () => answer(settings));
  expect(startPreview).not.toHaveBeenCalled();
  expect(result.current.playing).toBe(false);
});

it("stops a run that becomes ready after it was cancelled", async () => {
  let ready = (_value: unknown) => {};
  startPreview.mockImplementationOnce(() => new Promise((resolve) => { ready = resolve; }));
  const { result, run } = setup();
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(startPreview).toHaveBeenCalled());
  await act(async () => result.current.togglePlayback());
  expect(run().signal.aborted).toBe(true);
  await act(async () => ready({ frame: () => 0, started: () => false, stop: stopPreview }));
  expect(stopPreview).toHaveBeenCalledOnce();
});

it("stops on edits, keeps cached ranges visible and asks which frames survived", async () => {
  const { result, run, play, rerender } = setup();
  await play();
  act(() => run().onCached([[0, 2]]));
  expect(result.current.cache.get()).toEqual([[0, 2]]);
  rerender({ previewRevision: 1 });
  expect(result.current.playing).toBe(false);
  expect(run().signal.aborted).toBe(true);
  expect(result.current.cache.get()).toEqual([]);
  await waitFor(() => expect(result.current.cache.get()).toEqual([[0, 1]]));
  expect(cachedPreviewRanges.mock.lastCall?.[1].plan).toMatchObject({ start: 0, first: 0, end: 149, step: 1 });
});

it("does not query the cache before the first preview", async () => {
  vi.useFakeTimers();
  const { rerender } = setup();
  rerender({ previewRevision: 1 });
  await vi.advanceTimersByTimeAsync(1_000);
  vi.useRealTimers();
  expect(cachedPreviewRanges).not.toHaveBeenCalled();
});

it("stops on composition changes and on unmount", async () => {
  const { result, run, play, rerender, unmount } = setup();
  await play();
  rerender({ snapshot: { ...snapshot, comp: snapshot.comp && { ...snapshot.comp, id: 2 } } });
  expect(result.current.playing).toBe(false);
  expect(run().signal.aborted).toBe(true);
  await play();
  unmount();
  expect(run().signal.aborted).toBe(true);
});

it("reports failures of settings, preparation and running playback", async () => {
  const { result, run, play } = setup();
  engineCall.mockRejectedValueOnce(new Error("Einstellungen"));
  await act(async () => result.current.togglePlayback());
  expect(result.current).toMatchObject({ playing: false, playbackError: "Einstellungen" });
  startPreview.mockRejectedValueOnce(new Error("Start"));
  await act(async () => result.current.togglePlayback());
  await waitFor(() => expect(result.current.playbackError).toBe("Start"));
  await play();
  act(() => run().onError(new Error("Unterwegs")));
  expect(result.current).toMatchObject({ playing: false, playbackError: "Unterwegs" });
});

it("tells how much is played when the cache is full", async () => {
  const { result, run, play } = setup();
  await play();
  act(() => run().onTruncated(12.34));
  expect(result.current.surface.notice).toContain("12,3 s");
});

it("ignores playback without a composition or while an edit is pending", () => {
  const { result, rerender } = setup({ snapshot: null });
  act(() => result.current.togglePlayback());
  rerender({ snapshot, busy: true });
  act(() => result.current.togglePlayback());
  expect(engineCall).not.toHaveBeenCalled();
});

it("reports a failed time synchronization and ignores repeated stops", async () => {
  const { result, execute, play } = setup();
  await play();
  execute.mockRejectedValueOnce(new Error("Zeit"));
  await act(async () => { result.current.togglePlayback(); result.current.togglePlayback(); });
  expect(execute).toHaveBeenCalledOnce();
  expect(result.current).toMatchObject({ playing: false, playbackError: "Zeit" });
});
