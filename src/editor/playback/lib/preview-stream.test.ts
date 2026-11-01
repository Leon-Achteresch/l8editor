import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { streamPreview } from "./preview-stream";
import type { PreviewStreamOptions } from "../types/preview-stream";

const { invoke, isTauri, deliver } = vi.hoisted(() => ({
  invoke: vi.fn(), isTauri: vi.fn(() => true), deliver: { current: (_packet: unknown) => {} },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri,
  Channel: class { constructor(callback: (packet: unknown) => void) { deliver.current = callback; } },
}));

function packet(frame: number, width = 2, height = 1) {
  const data = new ArrayBuffer(16 + width * height * 4);
  const view = new DataView(data);
  [0x38505256, frame, width, height].forEach((value, index) => view.setUint32(index * 4, value, true));
  new Uint8Array(data, 16).fill(255);
  return data;
}

function setup(frames = [0, 1, 2]) {
  const controller = new AbortController();
  const onFrame = vi.fn<PreviewStreamOptions["onFrame"]>().mockResolvedValue();
  const options = { comp: 7, frames, frameRate: 30, maxSide: 2, signal: controller.signal, onFrame };
  return { controller, options, onFrame };
}

beforeEach(() => { invoke.mockReset().mockResolvedValue(undefined); isTauri.mockReturnValue(true); });
afterEach(() => vi.restoreAllMocks());

it("submits one autonomous native job and consumes binary pixels without per-frame requests", async () => {
  const { options, onFrame } = setup();
  const prepared = streamPreview(options);
  for (const frame of options.frames) deliver.current(packet(frame));
  await prepared;
  expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_preview", {
    request: { id: expect.any(String), comp: 7, frames: [0, 1, 2], frameRate: 30, maxSide: 2 }, onFrame: expect.anything(),
  });
  expect(onFrame.mock.calls.map(([pixels]) => pixels.frame)).toEqual([0, 1, 2]);
  expect(onFrame.mock.calls[0][0]).toMatchObject({ rgba: new Uint8ClampedArray(8).fill(255) });
});

it("waits for every asynchronous bitmap conversion even when native delivery has finished", async () => {
  const { options, onFrame } = setup();
  let release = () => {};
  onFrame.mockReturnValueOnce(new Promise((resolve) => { release = resolve; }));
  let complete = false;
  const prepared = streamPreview(options).then(() => { complete = true; });
  options.frames.forEach((frame) => deliver.current(packet(frame)));
  await vi.waitFor(() => expect(onFrame).toHaveBeenCalledOnce());
  expect(complete).toBe(false);
  release();
  await prepared;
  expect(onFrame).toHaveBeenCalledTimes(3);
});

it("cancels native work promptly without waiting for a paused decoder or another frame", async () => {
  const { options, onFrame, controller } = setup();
  onFrame.mockReturnValueOnce(new Promise(() => {}));
  const prepared = streamPreview(options);
  deliver.current(packet(0));
  await vi.waitFor(() => expect(onFrame).toHaveBeenCalledOnce());
  controller.abort();
  await expect(prepared).rejects.toMatchObject({ name: "AbortError" });
  deliver.current(packet(1));
  expect(onFrame).toHaveBeenCalledOnce();
  expect(invoke).toHaveBeenCalledWith("l8engine_preview_cancel", { id: expect.any(String) });
});

it.each([null, [1, 2, 3], new ArrayBuffer(3), packet(99), packet(0, 0), packet(0, 1921)])("rejects malformed or unexpected packets and cancels native work (%#)", async (data) => {
  const { options } = setup();
  const prepared = streamPreview(options);
  deliver.current(data);
  await expect(prepared).rejects.toThrow(/Vorschau/);
  expect(invoke).toHaveBeenCalledWith("l8engine_preview_cancel", { id: expect.any(String) });
});

it("rejects duplicate frames instead of accepting an incomplete buffer", async () => {
  const { options } = setup();
  const prepared = streamPreview(options);
  deliver.current(packet(0));
  deliver.current(packet(0));
  await expect(prepared).rejects.toThrow("Unerwartetes Vorschaubild");
});

it("accepts compact references only to earlier frames", async () => {
  const { options, onFrame } = setup([0, 1]);
  const prepared = streamPreview(options);
  deliver.current(packet(0));
  const reference = new ArrayBuffer(16);
  const view = new DataView(reference);
  [0x38505252, 1, 0, 0].forEach((value, index) => view.setUint32(index * 4, value, true));
  deliver.current(reference);
  await prepared;
  expect(onFrame).toHaveBeenLastCalledWith({ frame: 1, sourceFrame: 0 });
  const invalid = streamPreview(setup([0]).options);
  view.setUint32(4, 0, true);
  deliver.current(reference);
  await expect(invalid).rejects.toThrow("Ungültiges Vorschaubild");
});

it("propagates native and decoding failures", async () => {
  const { options, onFrame } = setup();
  invoke.mockRejectedValueOnce(new Error("Render failed"));
  await expect(streamPreview(options)).rejects.toThrow("Render failed");
  onFrame.mockRejectedValueOnce(new Error("Bitmap failed"));
  const prepared = streamPreview(options);
  deliver.current(packet(0));
  await expect(prepared).rejects.toThrow("Bitmap failed");
});

it("does not start a cancelled job or try native commands outside the desktop app", async () => {
  const { options, controller } = setup();
  controller.abort();
  await expect(streamPreview(options)).rejects.toMatchObject({ name: "AbortError" });
  isTauri.mockReturnValue(false);
  await expect(streamPreview(setup().options)).rejects.toThrow("Desktop-App");
  expect(invoke).not.toHaveBeenCalled();
});
