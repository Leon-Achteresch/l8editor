import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCanvasPreview } from "./use-canvas-preview";
import { canvasGesture, viewerLayer } from "../test/fixtures";
import { transformBatch, transformDraft } from "../lib/geometry";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke }));

const packet = (red: number) => {
  const buffer = new ArrayBuffer(16);
  const header = new DataView(buffer);
  header.setUint32(0, 0x38465245, true); header.setUint32(4, 1, true); header.setUint32(8, 1, true);
  new Uint8ClampedArray(buffer, 12).set([red, 0, 0, 255]);
  return buffer;
};
const red = (frame: { data: Uint8ClampedArray } | null) => frame?.data[0];
const request = (time: number) => ({ comp: 1, time, batch: transformBatch(1, time, [transformDraft(viewerLayer(), canvasGesture())], "move", [1]) });

it("renders content while dragging and coalesces pending moves to the latest request", async () => {
  let finish: (value: unknown) => void = () => {};
  invoke.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValue(packet(3));
  const { result } = renderHook(useCanvasPreview);
  act(() => { result.current.request(request(1)); result.current.request(request(2)); result.current.request(request(3)); });
  expect(invoke).toHaveBeenCalledTimes(1);
  await act(async () => { finish(packet(1)); });
  await waitFor(() => expect(red(result.current.frame.get())).toBe(3));
  expect(invoke).toHaveBeenCalledTimes(2);
  expect(invoke).toHaveBeenLastCalledWith("l8engine_live_preview", { params: request(3) });
});

it("discards in-flight results and queued edits on cancellation", async () => {
  let finish: (value: unknown) => void = () => {};
  invoke.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const { result } = renderHook(useCanvasPreview);
  act(() => { result.current.request(request(1)); result.current.request(request(2)); result.current.clear(); });
  await act(async () => { finish(packet(1)); });
  expect(result.current.frame.get()).toBeNull();
  expect(invoke).toHaveBeenCalledTimes(1);
});

it("reports renderer failures and lets a later request recover", async () => {
  invoke.mockRejectedValueOnce(new Error("Frame decoding failed")).mockResolvedValue(packet(9));
  const { result } = renderHook(useCanvasPreview);
  act(() => result.current.request(request(1)));
  await waitFor(() => expect(result.current.error).toBe("Frame decoding failed"));
  act(() => result.current.request(request(1)));
  await waitFor(() => expect(red(result.current.frame.get())).toBe(9));
  expect(result.current.error).toBeNull();
});
