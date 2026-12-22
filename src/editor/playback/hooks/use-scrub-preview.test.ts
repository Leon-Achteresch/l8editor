import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useScrubPreview } from "./use-scrub-preview";
import type { EditorPixels } from "../../types/frame";
import type { ScrubPreviewOptions } from "../../timeline/types/timeline-scrub";

const { renderScrubFrame } = vi.hoisted(() => ({ renderScrubFrame: vi.fn() }));
vi.mock("../lib/scrub-frame", () => ({ renderScrubFrame }));
const comp: ScrubPreviewOptions["comp"] = { id: 1, name: "Test", width: 64, height: 36, duration: 5, frameRate: 30, layers: [] };
const image = (value: number): EditorPixels => ({ width: 1, height: 1, data: new Uint8ClampedArray([value, 0, 0, 255]) });
const callbacks = new Map<number, FrameRequestCallback>();
let sequence = 0;
const putImageData = vi.fn();
beforeEach(() => {
  callbacks.clear();
  putImageData.mockClear();
  vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
  renderScrubFrame.mockReset().mockImplementation(async (_comp: number, time: number) => image(time));
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++sequence, callback); return sequence; });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => callbacks.delete(id));
});
afterEach(() => vi.unstubAllGlobals());
async function paint() {
  await act(async () => {
    const pending = [...callbacks.values()]; callbacks.clear();
    for (const callback of pending) callback(0);
  });
}
function setup() {
  const execute = vi.fn().mockResolvedValue(true);
  const hook = renderHook((options: Partial<ScrubPreviewOptions>) => useScrubPreview({ comp, revision: 0, execute, ...options }), { initialProps: {} });
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "getContext", { value: (type: string) => type === "2d" ? { putImageData } : null });
  hook.result.current.surface.canvasRef.current = canvas;
  return { execute, ...hook };
}

it("updates before release and bounds a burst to one latest render per animation frame", async () => {
  const { result, execute } = setup();
  act(() => { for (let index = 1; index <= 100; index++) result.current.seek(index / 30); });
  expect(renderScrubFrame).not.toHaveBeenCalled();
  expect(callbacks.size).toBe(1);
  await paint();
  expect(renderScrubFrame).toHaveBeenCalledExactlyOnceWith(1, 100 / 30);
  expect(putImageData.mock.calls.at(-1)?.[0]).toEqual(image(100 / 30));
  expect(result.current.active).toBe(true);
  expect(execute).not.toHaveBeenCalled();
});

it("keeps displaying completed frames under load and replaces queued moves with the latest target", async () => {
  let resolve: (frame: EditorPixels) => void = () => {};
  renderScrubFrame.mockImplementationOnce(() => new Promise((finish) => { resolve = finish; }));
  const { result } = setup();
  act(() => result.current.seek(1)); await paint();
  act(() => { result.current.seek(2); result.current.seek(3); result.current.seek(4); });
  await paint();
  expect(renderScrubFrame).toHaveBeenCalledTimes(1);
  await act(async () => resolve(image(1)));
  expect(putImageData.mock.calls.at(-1)?.[0]).toEqual(image(1));
  await paint();
  expect(renderScrubFrame).toHaveBeenLastCalledWith(1, 4);
  expect(renderScrubFrame).toHaveBeenCalledTimes(2);
  expect(putImageData.mock.calls.at(-1)?.[0]).toEqual(image(4));
});

it("reuses visited frames with bounded memory and quantizes to composition frames", async () => {
  const { result } = setup();
  for (let index = 0; index < 9; index++) { act(() => result.current.seek(index / 30)); await paint(); }
  act(() => result.current.seek(8 / 30 + .001)); await paint();
  expect(renderScrubFrame).toHaveBeenCalledTimes(9);
  act(() => result.current.seek(0)); await paint();
  expect(renderScrubFrame).toHaveBeenCalledTimes(10);
  act(() => result.current.seek(100)); await paint();
  expect(renderScrubFrame).toHaveBeenLastCalledWith(1, 149 / 30);
  act(() => { result.current.seek(NaN); result.current.seek(Infinity); }); await paint();
  expect(renderScrubFrame).toHaveBeenCalledTimes(11);
});

it("holds the preview through the final commit and discards late in-flight pixels", async () => {
  const { result, execute } = setup();
  act(() => result.current.seek(1)); await paint();
  let finishFrame: (frame: EditorPixels) => void = () => {};
  renderScrubFrame.mockImplementationOnce(() => new Promise((resolve) => { finishFrame = resolve; }));
  act(() => result.current.seek(2)); await paint();
  let finishCommit: (success: boolean) => void = () => {};
  execute.mockImplementationOnce(() => new Promise((resolve) => { finishCommit = resolve; }));
  let committed: Promise<boolean> | undefined;
  act(() => { committed = result.current.commit(3); });
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { time: 3 });
  expect(putImageData.mock.calls.at(-1)?.[0]).toEqual(image(1));
  await act(async () => finishFrame(image(2)));
  expect(putImageData.mock.calls.at(-1)?.[0]).toEqual(image(1));
  await act(async () => { finishCommit(true); await committed; });
  expect(result.current.surface.active).toBe(false);
  expect(result.current.active).toBe(false);
  expect(callbacks.size).toBe(0);
});

it("invalidates stale results and cache after edits, composition changes, cancellation and unmount", async () => {
  const { result, rerender, unmount } = setup();
  act(() => result.current.seek(1)); await paint();
  rerender({ revision: 1 });
  act(() => result.current.seek(1)); await paint();
  expect(renderScrubFrame).toHaveBeenCalledTimes(2);
  rerender({ comp: { ...comp, id: 2 } });
  let finish: (frame: EditorPixels) => void = () => {};
  renderScrubFrame.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  act(() => result.current.seek(1)); await paint();
  act(() => { result.current.seek(2); result.current.cancel(); });
  await act(async () => finish(image(1)));
  expect(result.current.surface.active).toBe(false);
  expect(callbacks.size).toBe(0);
  act(() => result.current.seek(2));
  unmount(); await paint();
  expect(renderScrubFrame).toHaveBeenCalledTimes(3);
});

it("shows render errors and recovers on the next move without losing the final seek", async () => {
  const { result, execute } = setup();
  renderScrubFrame.mockRejectedValueOnce(new Error("Decoder failed"));
  act(() => result.current.seek(1)); await paint();
  expect(result.current.error).toBe("Decoder failed");
  act(() => result.current.seek(2)); await paint();
  expect(putImageData.mock.calls.at(-1)?.[0]).toEqual(image(2));
  expect(result.current.error).toBeNull();
  execute.mockResolvedValueOnce(false);
  await act(async () => { expect(await result.current.commit(2)).toBe(false); });
  expect(result.current.active).toBe(false);
});

it("draws subsequent frames without rendering the editor hook again", async () => {
  const renders = vi.fn();
  const hook = renderHook(() => { renders(); return useScrubPreview({ comp, revision: 0, execute: vi.fn() }); });
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "getContext", { value: (type: string) => type === "2d" ? { putImageData } : null });
  hook.result.current.surface.canvasRef.current = canvas;
  act(() => hook.result.current.seek(1)); await paint();
  // React may perform one final same-state bailout after activation.
  act(() => hook.result.current.seek(2)); await paint();
  const settled = renders.mock.calls.length;
  for (const time of [3, 4, 2, 1]) { act(() => hook.result.current.seek(time)); await paint(); }
  expect(renders).toHaveBeenCalledTimes(settled);
  expect(putImageData).toHaveBeenCalledTimes(6);
  expect(hook.result.current.clock.getTime()).toBe(1);
});
