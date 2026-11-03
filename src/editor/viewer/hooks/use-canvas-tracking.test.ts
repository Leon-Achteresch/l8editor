import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCanvasTracking } from "./use-canvas-tracking";
import { viewerLayer } from "../test/fixtures";

const comp = { id: 10, name: "Tracking", width: 320, height: 180, frameRate: 30, duration: 5, layers: [
  { id: 1, name: "Target", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
  { id: 2, name: "Source", type: "Footage", in: 0, out: 5, start: 0, stretch: 100 },
] };
const layers = [viewerLayer(), viewerLayer({ id: 2 })];

it("discards picked points when their composition, selection or lock changes", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const initialProps = { comp, layers, selected: [1], time: 0, busy: false, execute };
  const view = renderHook(useCanvasTracking, { initialProps });
  act(() => view.result.current.choosePoint([100, 60]));
  expect(view.result.current.pick).not.toBeNull();
  view.rerender({ ...initialProps, comp: { ...comp, id: 11 } });
  expect(view.result.current.pick).toBeNull();
  await act(async () => { expect(await view.result.current.track(32)).toBe(false); });
  expect(execute).not.toHaveBeenCalled();
  act(() => view.result.current.choosePoint([100, 60]));
  view.rerender({ ...initialProps, selected: [2] });
  expect(view.result.current.pick).toBeNull();
  view.rerender(initialProps);
  act(() => view.result.current.choosePoint([100, 60]));
  view.rerender({ ...initialProps, layers: [viewerLayer({ locked: true, editable: false }), layers[1]] });
  expect(view.result.current.pick).toBeNull();
});

it("locks an analysis until completion and exposes errors without rejecting the form handler", async () => {
  let fail: (reason: Error) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((_resolve, reject) => { fail = reject; }));
  const { result } = renderHook(() => useCanvasTracking({ comp, layers, selected: [1], time: 0, busy: false, execute }));
  act(() => result.current.choosePoint([100, 60]));
  let first: Promise<boolean> = Promise.resolve(false);
  act(() => { first = result.current.track(32); void result.current.track(32); });
  expect(execute).toHaveBeenCalledOnce();
  await act(async () => { fail(new Error("Analyse fehlgeschlagen")); expect(await first).toBe(false); });
  expect(result.current.error).toBe("Analyse fehlgeschlagen");
  expect(result.current.pending).toBe(false);
  expect(result.current.pick).not.toBeNull();
});

it.each([true, false])("does not accept an old analysis result after a time A/B/A switch: %s", async (success) => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const initialProps = { comp, layers, selected: [1], time: 0, busy: false, execute };
  const view = renderHook(useCanvasTracking, { initialProps });
  act(() => view.result.current.choosePoint([100, 60]));
  let analysis: Promise<boolean> = Promise.resolve(false);
  act(() => { analysis = view.result.current.track(32); });
  view.rerender({ ...initialProps, time: 1 });
  view.rerender(initialProps);
  await act(async () => { finish(success); expect(await analysis).toBe(false); });
  expect(view.result.current.error).toBeNull();
  expect(view.result.current.pending).toBe(false);
});
