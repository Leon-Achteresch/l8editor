import { renderHook } from "@testing-library/react";
import { createElement, type PropsWithChildren } from "react";
import { expect, it, vi } from "vitest";
import { SnapTargetsContext } from "../lib/snap-context";
import { useTimelineTracks } from "./use-timeline-tracks";
import type { Snapshot } from "../../types/editor";

const clip = { id: 7, name: "Title", type: "Text", in: 0, out: 2, start: 0, stretch: 100 };
const comp: NonNullable<Snapshot["comp"]> = { id: 1, name: "Comp", width: 640, height: 360, duration: 5, frameRate: 30, layers: [clip], timelineTracks: [
  { id: "v1", name: "Video", kind: "video", layers: [7] },
  { id: "v2", name: "Other", kind: "video", layers: [] },
  { id: "a1", name: "Audio", kind: "audio", layers: [] },
] };

it("rejects incompatible tracks, locked clips, nonfinite times and empty compositions", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const view = renderHook(({ current }) => useTimelineTracks({ comp: current, execute }), { initialProps: { current: comp } });
  view.result.current.dropClip(7, "a1", 1);
  view.result.current.dropClip(7, "v2", Infinity);
  view.result.current.dropClip(7, "v2", NaN);
  view.rerender({ current: { ...comp, layers: [{ ...clip, switches: { locked: true } }] } });
  view.result.current.dropClip(7, "v2", 1);
  const empty = renderHook(() => useTimelineTracks({ comp: null, execute }));
  empty.result.current.dropClip(7, "v2", 1);
  expect(execute).not.toHaveBeenCalled();
});

it("keeps a dropped clip inside the composition and snaps to frames", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const { result } = renderHook(() => useTimelineTracks({ comp, execute }));
  result.current.dropClip(7, "v2", 9);
  expect(execute).toHaveBeenLastCalledWith("comp.setTimelineTracks", expect.objectContaining({ clip: { layer: 7, time: 3 } }));
  result.current.dropClip(7, "v2", 0.049);
  expect(execute).toHaveBeenLastCalledWith("comp.setTimelineTracks", expect.objectContaining({ clip: { layer: 7, time: 1 / 30 } }));
});

it("snaps a dropped clip to a cut, the playhead or the end only within the tolerance", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const wrapper = ({ children }: PropsWithChildren) => createElement(SnapTargetsContext, { value: () => [1.5, 4] }, children);
  const { result } = renderHook(() => useTimelineTracks({ comp, execute }), { wrapper });
  result.current.dropClip(7, "v2", 1.45, 0.1);
  expect(execute).toHaveBeenLastCalledWith("comp.setTimelineTracks", expect.objectContaining({ clip: { layer: 7, time: 1.5 } }));
  result.current.dropClip(7, "v2", 2.05, 0.1);
  expect(execute).toHaveBeenLastCalledWith("comp.setTimelineTracks", expect.objectContaining({ clip: { layer: 7, time: 2 } }));
  result.current.dropClip(7, "v2", 1.4, 0);
  expect(execute).toHaveBeenLastCalledWith("comp.setTimelineTracks", expect.objectContaining({ clip: { layer: 7, time: 1.4 } }));
});

it("moves music that is longer than the composition", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const { result } = renderHook(() => useTimelineTracks({ comp: { ...comp, layers: [{ ...clip, out: 60 }] }, execute }));
  result.current.dropClip(7, "v1", 2);
  expect(execute).toHaveBeenLastCalledWith("comp.setTimelineTracks", expect.objectContaining({ clip: { layer: 7, time: 2 } }));
});

it("asks for a longer composition only when the end of the last clip is pulled beyond it", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const last = { ...clip, in: 2, out: 5 };
  const { result } = renderHook(() => useTimelineTracks({ comp: { ...comp, layers: [last] }, execute }));
  void result.current.updateClip(last, "v1", 2, 7);
  expect(execute).toHaveBeenLastCalledWith("comp.setTimelineTracks", expect.objectContaining({ clip: { layer: 7, out: 7, extend: true } }));
  void result.current.updateClip(last, "v1", 2, 4);
  expect(execute).toHaveBeenLastCalledWith("comp.setTimelineTracks", expect.objectContaining({ clip: { layer: 7, out: 4 } }));
});
