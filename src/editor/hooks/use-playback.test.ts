import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { snapshotSchema } from "../lib/engine";
import { usePlayback } from "./use-playback";
import type { PlaybackOptions } from "../types/shortcuts";
const { engineCall } = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../lib/engine", async (importOriginal) => ({ ...await importOriginal<typeof import("../lib/engine")>(), engineCall }));
const snapshot: PlaybackOptions["snapshot"] = snapshotSchema.parse({ project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null, viewer: [], comp: { id: 1, name: "Main", width: 64, height: 36, frameRate: 30, duration: 5, layers: [] } });
it("plays the requested preview plan and stops without overlapping commands", async () => {
  engineCall.mockResolvedValue({ loop: true, plan: { start: 0, end: 149, first: 15, step: 1, fps: 30 } });
  const execute = vi.fn().mockResolvedValue(true);
  const { result, unmount } = renderHook(() => usePlayback({ snapshot, busy: false, execute }));
  act(() => result.current.togglePlayback("numpad0"));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("time.set", { frame: 15 }));
  expect(engineCall).toHaveBeenCalledWith("playback.settings.get", { shortcut: "numpad0" });
  act(() => result.current.togglePlayback());
  expect(result.current.playing).toBe(false);
  unmount();
});
it("reports preview errors and stops", async () => {
  engineCall.mockRejectedValue(new Error("Preview failed"));
  const { result } = renderHook(() => usePlayback({ snapshot, busy: false, execute: vi.fn() }));
  act(() => result.current.togglePlayback());
  await waitFor(() => expect(result.current.playbackError).toBe("Preview failed"));
  expect(result.current.playing).toBe(false);
});
