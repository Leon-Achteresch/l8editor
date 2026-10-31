import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCanvasPreview } from "./use-canvas-preview";
import { canvasGesture, viewerLayer } from "../test/fixtures";
import { transformBatch, transformDraft } from "../lib/geometry";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke }));

const request = (time: number) => ({ comp: 1, time, batch: transformBatch(1, time, [transformDraft(viewerLayer(), canvasGesture())], "move", [1]) });

it("renders content while dragging and coalesces pending moves to the latest request", async () => {
  let finish: (value: unknown) => void = () => {};
  invoke.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValue({ src: "data:image/png;base64,latest", time: 3 });
  const { result } = renderHook(useCanvasPreview);
  act(() => { result.current.request(request(1)); result.current.request(request(2)); result.current.request(request(3)); });
  expect(invoke).toHaveBeenCalledTimes(1);
  await act(async () => { finish({ src: "data:image/png;base64,first", time: 1 }); });
  await waitFor(() => expect(result.current.frame).toBe("data:image/png;base64,latest"));
  expect(invoke).toHaveBeenCalledTimes(2);
  expect(invoke).toHaveBeenLastCalledWith("l8engine_call", { command: "l8.preview", params: request(3) });
});

it("discards in-flight results and queued edits on cancellation", async () => {
  let finish: (value: unknown) => void = () => {};
  invoke.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const { result } = renderHook(useCanvasPreview);
  act(() => { result.current.request(request(1)); result.current.request(request(2)); result.current.clear(); });
  await act(async () => { finish({ src: "data:image/png;base64,stale", time: 1 }); });
  expect(result.current.frame).toBeNull();
  expect(invoke).toHaveBeenCalledTimes(1);
});

it("reports renderer failures and lets a later request recover", async () => {
  invoke.mockRejectedValueOnce(new Error("Frame decoding failed")).mockResolvedValue({ src: "data:image/png;base64,recovered", time: 1 });
  const { result } = renderHook(useCanvasPreview);
  act(() => result.current.request(request(1)));
  await waitFor(() => expect(result.current.error).toBe("Frame decoding failed"));
  act(() => result.current.request(request(1)));
  await waitFor(() => expect(result.current.frame).toBe("data:image/png;base64,recovered"));
  expect(result.current.error).toBeNull();
});
