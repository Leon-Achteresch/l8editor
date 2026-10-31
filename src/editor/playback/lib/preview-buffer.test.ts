import { afterEach, expect, it, vi } from "vitest";
import { preparePreview } from "./preview-buffer";
import { previewSettingsSchema } from "./preview-plan";

const { engineCall } = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../../lib/engine", () => ({ engineCall, frameSchema: { parse: (value: unknown) => value } }));
afterEach(() => vi.unstubAllGlobals());

function setup() {
  const bitmaps: ImageBitmap[] = [];
  engineCall.mockResolvedValue({ src: "data:image/png;base64,ZnJhbWU=" });
  const decode = vi.fn(async () => {
    const bitmap = { width: 64, height: 36, close: vi.fn() };
    bitmaps.push(bitmap);
    return bitmap;
  });
  vi.stubGlobal("createImageBitmap", decode);
  const controller = new AbortController();
  const settings = previewSettingsSchema.parse({ loop: true, plan: { start: 0, first: 1, end: 2, step: 1, fps: 30 } });
  const options = { settings, width: 64, height: 36, frameRate: 30, signal: controller.signal, onProgress: vi.fn() };
  return { options, controller, bitmaps, decode };
}

it("renders and decodes the entire range without changing engine time or refreshing editor state", async () => {
  const { options, bitmaps } = setup();
  const buffer = await preparePreview(options);
  expect(engineCall.mock.calls).toEqual([
    ["l8.frame", { time: 0, maxSide: 64 }], ["l8.frame", { time: 1 / 30, maxSide: 64 }], ["l8.frame", { time: 2 / 30, maxSide: 64 }],
  ]);
  expect([...buffer.frames.values()]).toEqual(bitmaps);
  expect(options.onProgress).toHaveBeenLastCalledWith(1);
  buffer.dispose();
  for (const bitmap of bitmaps) expect(bitmap.close).toHaveBeenCalledOnce();
  expect(buffer.frames.size).toBe(0);
});

it("disposes every decoded bitmap when preparation fails partway through", async () => {
  const { options, bitmaps } = setup();
  engineCall.mockResolvedValueOnce({ src: "data:image/png;base64,Zmlyc3Q=" }).mockRejectedValueOnce(new Error("Render failed"));
  await expect(preparePreview(options)).rejects.toThrow("Render failed");
  expect(bitmaps).toHaveLength(1);
  expect(bitmaps[0].close).toHaveBeenCalledOnce();
});

it("disposes a bitmap that finishes decoding after cancellation and renders no further frames", async () => {
  const { options, controller, bitmaps, decode } = setup();
  decode.mockImplementationOnce(async () => {
    const bitmap = { width: 64, height: 36, close: vi.fn() };
    bitmaps.push(bitmap);
    controller.abort();
    return bitmap;
  });
  await expect(preparePreview(options)).rejects.toMatchObject({ name: "AbortError" });
  expect(engineCall).toHaveBeenCalledOnce();
  expect(bitmaps[0].close).toHaveBeenCalledOnce();
});
