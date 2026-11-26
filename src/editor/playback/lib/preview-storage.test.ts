import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPreviewStorage } from "./preview-storage";
import { createPreviewRaster } from "./preview-raster";
import type { PreviewStorageOptions } from "../types/preview-storage";

const { invoke, TestChannel } = vi.hoisted(() => ({ invoke: vi.fn(),
  TestChannel: class { constructor(public onmessage: (bytes: unknown) => void) {} },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke, Channel: TestChannel }));

function pixels(frame: number) {
  return { frame, width: 2, height: 1, rgba: new Uint8ClampedArray([frame, 31, 72, 255, frame, 31, 72, 255]) };
}

function packet(frame: number) {
  const bytes = new ArrayBuffer(24);
  const view = new DataView(bytes);
  [0x38505256, frame, 2, 1].forEach((value, index) => view.setUint32(index * 4, value, true));
  new Uint8Array(bytes, 16).set(pixels(frame).rgba);
  return bytes;
}

function batch(packets: ArrayBuffer[]) {
  const bytes = new ArrayBuffer(8 + packets.reduce((sum, packet) => sum + 4 + packet.byteLength, 0));
  const view = new DataView(bytes);
  view.setUint32(0, 0x38504254, true);
  view.setUint32(4, packets.length, true);
  let cursor = 8;
  for (const packet of packets) {
    view.setUint32(cursor, packet.byteLength, true);
    new Uint8Array(bytes, cursor + 4, packet.byteLength).set(new Uint8Array(packet));
    cursor += 4 + packet.byteLength;
  }
  return bytes;
}

function request(value: unknown) {
  if (!value || typeof value !== "object" || !("block" in value) || typeof value.block !== "number"
    || !("onBlock" in value) || !(value.onBlock instanceof TestChannel)) throw new Error("Expected a binary block channel");
  return { block: value.block, channel: value.onBlock };
}

beforeEach(() => {
  invoke.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
});
afterEach(() => vi.unstubAllGlobals());

const options: PreviewStorageOptions = { id: "stored", frames: Array.from({ length: 24 }, (_, frame) => frame), firstFrame: 16, width: 2, height: 1 };
const ordered = [...options.frames.slice(16), ...options.frames.slice(0, 16)];

it("loads independent blocks, bounds concurrent reads and evicts frames without losing seek or loop pixels", async () => {
  let reading = 0;
  let peak = 0;
  invoke.mockImplementation(async (command: string, value: unknown) => {
    if (command !== "l8engine_preview_read_block") return;
    const { block, channel } = request(value);
    peak = Math.max(peak, ++reading);
    await Promise.resolve();
    channel.onmessage(batch(ordered.slice(block * 8, (block + 1) * 8).map(packet)));
    reading--;
  });
  const cache = createPreviewStorage(options);
  ordered.slice(0, 4).forEach((frame) => cache.receive(pixels(frame)));
  expect(cache.frames.size).toBe(4);
  ordered.slice(4).forEach((frame, offset) => cache.mark({ frame, block: Math.floor((offset + 4) / 8), sealed: (offset + 5) % 8 === 0 }));
  await vi.waitFor(() => expect(cache.frames.size).toBe(16));
  expect(peak).toBeLessThanOrEqual(2);
  const raster = createPreviewRaster({ frames: cache.frames, width: 2, height: 1, pending: false, preparedFrames: 24, dispose: cache.dispose });
  expect(raster(16).data).toEqual(pixels(16).rgba);
  const signal = new AbortController().signal;
  await cache.waitForFrame(8, signal);
  expect(cache.frames.size).toBeLessThanOrEqual(16);
  expect(cache.frames.has(16)).toBe(false);
  expect(raster(8).data).toEqual(pixels(8).rgba);
  await cache.waitForFrame(16, signal);
  expect(raster(16).data).toEqual(pixels(16).rgba);
  expect(cache.error).toBeUndefined();
  cache.dispose();
  expect(cache.frames.size).toBe(0);
  expect(invoke).toHaveBeenCalledWith("l8engine_preview_release", { id: "stored" });
});

it("rejects incomplete blocks and references outside their independently loaded block", async () => {
  for (const crossReference of [false, true]) {
    invoke.mockImplementation(async (command: string, value: unknown) => {
      if (command !== "l8engine_preview_read_block") return;
      const { channel } = request(value);
      const packets = Array.from({ length: crossReference ? 8 : 7 }, (_, offset) => packet(8 + offset));
      if (crossReference) {
        const reference = new ArrayBuffer(16);
        [0x38505252, 8, 0, 0].forEach((value, index) => new DataView(reference).setUint32(index * 4, value, true));
        packets[0] = reference;
      }
      channel.onmessage(batch(packets));
    });
    const cache = createPreviewStorage({ ...options, firstFrame: 0 });
    cache.receive(pixels(0));
    cache.mark({ frame: 15, block: 1, sealed: true });
    await expect(cache.waitForFrame(8, new AbortController().signal)).rejects.toThrow(crossReference ? /verknüpfung/i : /unvollständig/i);
    expect(cache.error).toBeInstanceOf(Error);
    cache.dispose();
  }
});

it("propagates read failures to waiting playback", async () => {
  invoke.mockRejectedValueOnce(new Error("Cache read failed"));
  const cache = createPreviewStorage({ ...options, firstFrame: 0 });
  cache.mark({ frame: 7, block: 0, sealed: true });
  await expect(cache.waitForFrame(4, new AbortController().signal)).rejects.toThrow("Cache read failed");
  cache.dispose();
});

it("cancels waits and ignores late block bytes after disposal", async () => {
  let deliver = () => {};
  invoke.mockImplementation(async (command: string, value: unknown) => {
    if (command !== "l8engine_preview_read_block") return;
    const { channel } = request(value);
    deliver = () => channel.onmessage(batch(Array.from({ length: 8 }, (_, index) => packet(index + 8))));
  });
  const cache = createPreviewStorage({ ...options, firstFrame: 0 });
  const controller = new AbortController();
  const waiting = cache.waitForFrame(8, controller.signal);
  controller.abort();
  await expect(waiting).rejects.toMatchObject({ name: "AbortError" });
  cache.mark({ frame: 15, block: 1, sealed: true });
  cache.dispose();
  deliver();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(cache.frames.size).toBe(0);
  expect(cache.error).toBeUndefined();
});

it("validates initial frames and completion markers before loading", () => {
  const cache = createPreviewStorage({ ...options, firstFrame: 0 });
  expect(() => cache.receive(pixels(4))).toThrow("Startbild");
  expect(() => cache.mark({ frame: 5, block: 1, sealed: false })).toThrow(/fortschritt/i);
  expect(() => cache.mark({ frame: 5, block: 0, sealed: true })).toThrow(/fortschritt/i);
  expect(invoke).not.toHaveBeenCalled();
  cache.dispose();
});

it("continues after an obsolete read fails and retries that block when playback returns", async () => {
  let rejectOldRead: (cause: Error) => void = () => { throw new Error("Expected pending read"); };
  let oldReads = 0;
  invoke.mockImplementation(async (command: string, value: unknown) => {
    if (command !== "l8engine_preview_read_block") return;
    const { block, channel } = request(value);
    if (block === 0 && ++oldReads === 1) {
      return new Promise<void>((_, reject) => { rejectOldRead = reject; });
    }
    channel.onmessage(batch(options.frames.slice(block * 8, (block + 1) * 8).map(packet)));
  });
  const cache = createPreviewStorage({ ...options, firstFrame: 0 });
  const signal = new AbortController().signal;
  cache.mark({ frame: 7, block: 0, sealed: true });
  const next = cache.waitForFrame(16, signal);
  rejectOldRead(new Error("Obsolete read failed"));
  cache.mark({ frame: 23, block: 2, sealed: true });
  await next;
  expect(cache.frames.has(16)).toBe(true);
  expect(cache.error).toBeUndefined();
  await cache.waitForFrame(0, signal);
  expect(oldReads).toBe(2);
  expect(cache.frames.has(0)).toBe(true);
  cache.dispose();
});

it("reports a failed current read even if the bridge supplies no cause", async () => {
  invoke.mockRejectedValueOnce(undefined);
  const cache = createPreviewStorage({ ...options, firstFrame: 0 });
  cache.mark({ frame: 7, block: 0, sealed: true });
  await expect(cache.waitForFrame(4, new AbortController().signal)).rejects.toThrow("Cacheblock");
  expect(invoke).toHaveBeenCalledTimes(1);
  cache.dispose();
});
