import { beforeEach, expect, it, vi } from "vitest";
import { cachedPreviewRanges, openPreviewSession } from "./preview-session";
import type { PreviewSettings } from "../types/preview";

const { invoke, channels } = vi.hoisted(() => ({ invoke: vi.fn(), channels: [] as ((message: unknown) => void)[] }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true, Channel: class { constructor(receive: (message: unknown) => void) { channels.push(receive); } } }));

const settings: PreviewSettings = { loop: true, includeAudio: true, moveTimeToPreviewTime: true, resolution: "half", customResolution: 2,
  plan: { start: 0, first: 3, end: 5, step: 1, fps: 30 } };
const target = { comp: 4, frameRate: 30, width: 1920, height: 1080 };

beforeEach(() => {
  channels.length = 0;
  invoke.mockReset().mockImplementation(async (command: string) => command === "l8engine_preview" ? { width: 960, height: 540, workers: 4, cached: [[3, 4]] } : new ArrayBuffer(8));
});

async function open(signal = new AbortController().signal) {
  const events = { onProgress: vi.fn(), onFailed: vi.fn() };
  return { ...events, session: await openPreviewSession({ ...target, settings, signal, ...events }) };
}

it("asks for the whole range starting at the chosen frame and knows cached frames at once", async () => {
  const { session } = await open();
  expect(invoke.mock.calls[0][1].request).toMatchObject({ comp: 4, frames: [0, 1, 2, 3, 4, 5], firstFrame: 3, maxSide: 960, frameRate: 30 });
  expect([...session.ready]).toEqual([3, 4]);
  expect(session.finished).toBe(false);
});

it("collects rendered frames and distinguishes a finished range from a full cache", async () => {
  const { session, onProgress } = await open();
  channels[0]({ kind: "frames", frames: [5, 0] });
  expect(session.ready.has(0)).toBe(true);
  channels[0]({ kind: "finished", complete: false });
  expect([session.finished, session.truncated]).toEqual([true, true]);
  channels[0]({ kind: "finished", complete: true });
  expect(session.truncated).toBe(false);
  expect(onProgress).toHaveBeenCalledTimes(3);
});

it("forgets cached frames that made room for the beginning", async () => {
  const { session, onProgress } = await open();
  channels[0]({ kind: "frames", frames: [5] });
  channels[0]({ kind: "dropped", frames: [4, 5] });
  expect([...session.ready]).toEqual([3]);
  expect(session.finished).toBe(false);
  expect(onProgress).toHaveBeenCalledTimes(2);
});

it("reports native failures and malformed progress", async () => {
  const { onFailed } = await open();
  channels[0]({ kind: "failed", error: "Datenträger voll" });
  channels[0]({ kind: "frames", frames: [-1] });
  expect(onFailed.mock.calls.map(([error]) => error.message)).toEqual(["Datenträger voll", "Ungültiger Vorschaufortschritt."]);
});

it("cancels natively and ignores late progress after an abort", async () => {
  const controller = new AbortController();
  const { session, onProgress } = await open(controller.signal);
  controller.abort();
  expect(invoke).toHaveBeenLastCalledWith("l8engine_preview_cancel", { id: invoke.mock.calls[0][1].request.id });
  channels[0]({ kind: "frames", frames: [0] });
  expect(session.ready.has(0)).toBe(false);
  expect(onProgress).not.toHaveBeenCalled();
});

it("returns pixels only when they are not already in shared memory", async () => {
  const { session } = await open();
  expect(await session.readFrame(3, null)).toBeInstanceOf(ArrayBuffer);
  expect(await session.readFrame(3, 4096)).toBeNull();
  expect(invoke).toHaveBeenLastCalledWith("l8engine_preview_frame", expect.objectContaining({ frame: 3, offset: 4096 }));
});

it("validates the cached ranges of an edited composition", async () => {
  invoke.mockResolvedValueOnce([[0, 9]]);
  expect(await cachedPreviewRanges(target, settings)).toEqual([[0, 9]]);
  invoke.mockResolvedValueOnce([[0]]);
  await expect(cachedPreviewRanges(target, settings)).rejects.toThrow();
});
