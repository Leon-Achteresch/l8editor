import { afterEach, expect, it, vi } from "vitest";
import { preparePreview } from "./preview-buffer";
import { previewSettingsSchema } from "./preview-plan";
import type { PreviewStreamOptions } from "../types/preview-stream";

const { streamPreview } = vi.hoisted(() => ({ streamPreview: vi.fn() }));
vi.mock("./preview-stream", () => ({ streamPreview }));
afterEach(() => vi.unstubAllGlobals());

function setup() {
  streamPreview.mockReset().mockImplementation(async ({ frames, signal, onFrame }: PreviewStreamOptions) => {
    for (const frame of frames) {
      signal.throwIfAborted();
      await onFrame({ frame, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
    }
  });
  vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
  const controller = new AbortController();
  const settings = previewSettingsSchema.parse({ loop: true, plan: { start: 0, first: 1, end: 2, step: 1, fps: 30 } });
  const options = { comp: 1, settings, width: 64, height: 36, frameRate: 30, signal: controller.signal, onProgress: vi.fn() };
  return { options, controller };
}

it("prepares the entire range in one native stream without encoding or decoding images", async () => {
  const { options } = setup();
  const bitmap = vi.fn();
  vi.stubGlobal("createImageBitmap", bitmap);
  const buffer = await preparePreview(options);
  expect(streamPreview).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ comp: 1, frames: [0, 1, 2], frameRate: 30, maxSide: 64 }));
  expect([...buffer.frames.keys()]).toEqual([0, 1, 2]);
  expect(buffer.frames.get(0)).toMatchObject({ width: 64, height: 36, data: expect.any(Uint8ClampedArray) });
  expect(bitmap).not.toHaveBeenCalled();
  expect(options.onProgress).toHaveBeenLastCalledWith(1);
  buffer.dispose();
  expect(buffer.frames.size).toBe(0);
});

it("reports native failures and stops accepting frames after disposal", async () => {
  const { options } = setup();
  let receive: PreviewStreamOptions["onFrame"] = async () => {};
  streamPreview.mockImplementationOnce(async ({ onFrame }: PreviewStreamOptions) => {
    receive = onFrame;
    await onFrame({ frame: 0, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
    throw new Error("Render failed");
  });
  await expect(preparePreview(options)).rejects.toThrow("Render failed");
  await receive({ frame: 1, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
  expect(options.onProgress).toHaveBeenCalledOnce();
});

it("does not cache late frames after cancellation", async () => {
  const { options, controller } = setup();
  streamPreview.mockImplementationOnce(async ({ onFrame }: PreviewStreamOptions) => {
    controller.abort();
    await onFrame({ frame: 0, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
  });
  await expect(preparePreview(options)).rejects.toMatchObject({ name: "AbortError" });
  expect(options.onProgress).not.toHaveBeenCalled();
});

it("shares proven identical frames without allocating duplicate pixels", async () => {
  const { options } = setup();
  streamPreview.mockImplementationOnce(async ({ onFrame }: PreviewStreamOptions) => {
    await onFrame({ frame: 0, width: 64, height: 36, rgba: new Uint8ClampedArray(64 * 36 * 4) });
    await onFrame({ frame: 1, sourceFrame: 0 });
    await onFrame({ frame: 2, sourceFrame: 0 });
  });
  const buffer = await preparePreview(options);
  expect(buffer.frames.size).toBe(3);
  expect(new Set(buffer.frames.values()).size).toBe(1);
  buffer.dispose();
  expect(buffer.frames.size).toBe(0);
});

it("rejects missing references and mismatched dimensions", async () => {
  const { options } = setup();
  streamPreview.mockImplementationOnce(async ({ onFrame }: PreviewStreamOptions) => { await onFrame({ frame: 1, sourceFrame: 0 }); });
  await expect(preparePreview(options)).rejects.toThrow("Referenzbild");
  streamPreview.mockImplementationOnce(async ({ onFrame }: PreviewStreamOptions) => {
    await onFrame({ frame: 0, width: 1, height: 1, rgba: new Uint8ClampedArray(4) });
  });
  await expect(preparePreview(options)).rejects.toThrow("Vorschauauflösung");
});
