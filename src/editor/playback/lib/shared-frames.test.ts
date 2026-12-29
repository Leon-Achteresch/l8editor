import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const listeners = new Set<(event: Event & { getBuffer?: () => ArrayBuffer }) => void>();
const releaseBuffer = vi.fn();
const webview = {
  addEventListener: (_type: string, listener: (event: Event) => void) => { listeners.add(listener); },
  removeEventListener: (_type: string, listener: (event: Event) => void) => { listeners.delete(listener); },
  releaseBuffer,
};
const deliver = (bytes: number, preview: string) => { for (const listener of listeners) listener(Object.assign(new Event("sharedbufferreceived"), { getBuffer: () => new ArrayBuffer(bytes), additionalData: { preview } })); };

beforeEach(() => {
  vi.resetModules();
  listeners.clear();
  releaseBuffer.mockReset();
  invoke.mockReset().mockImplementation(async (_command: string, { bytes, request }: { bytes: number; request: string }) => { deliver(bytes, request); return true; });
  vi.stubGlobal("chrome", { webview });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const load = async () => (await import("./shared-frames")).openSharedFrames;

it("opens the memory once and reuses it while it is large enough", async () => {
  const openSharedFrames = await load();
  const [first, second] = await Promise.all([openSharedFrames(64), openSharedFrames(32)]);
  expect(first?.byteLength).toBe(64);
  expect(second).toBe(first);
  expect(invoke).toHaveBeenCalledOnce();
  expect(listeners.size).toBe(0);
});

it("releases smaller memory before opening a larger one", async () => {
  const openSharedFrames = await load();
  const small = await openSharedFrames(16);
  expect((await openSharedFrames(128))?.byteLength).toBe(128);
  expect(releaseBuffer).toHaveBeenCalledExactlyOnceWith(small);
});

it("falls back to transfers when the platform or the native side offers no shared memory", async () => {
  invoke.mockResolvedValueOnce(false);
  const openSharedFrames = await load();
  expect(await openSharedFrames(16)).toBeNull();
  vi.stubGlobal("chrome", undefined);
  expect(await openSharedFrames(16)).toBeNull();
  expect(invoke).toHaveBeenCalledOnce();
});

it("does not wait forever for memory that never arrives", async () => {
  vi.useFakeTimers();
  invoke.mockResolvedValueOnce(true);
  const openSharedFrames = await load();
  const opened = openSharedFrames(16);
  await vi.advanceTimersByTimeAsync(2_100);
  expect(await opened).toBeNull();
});

it("ignores and releases a late buffer of an earlier attempt", async () => {
  invoke.mockImplementationOnce(async (_command: string, { bytes, request }: { bytes: number; request: string }) => { deliver(999, "older"); deliver(bytes, request); return true; });
  const openSharedFrames = await load();
  expect((await openSharedFrames(16))?.byteLength).toBe(16);
  expect(releaseBuffer.mock.calls.map(([buffer]) => buffer.byteLength)).toEqual([999]);
});
