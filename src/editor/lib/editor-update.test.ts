import { afterEach, expect, it, vi } from "vitest";
import { updateEditor } from "./editor-update";
import { editorPixelsPacket } from "../test/editor-pixels";

const { invoke, deliver } = vi.hoisted(() => ({ invoke: vi.fn(), deliver: { current: (_value: unknown) => {} } }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true,
  Channel: class { constructor(callback: (value: unknown) => void) { deliver.current = callback; } },
}));
afterEach(() => vi.unstubAllGlobals());

const state = { snapshot: { project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, comp: null, layer: null },
  commands: [], raster: { format: "rgba", width: 2, height: 1, time: 0 } };

it("accepts pixels delivered before the response without an image codec or copied buffer", async () => {
  const packet = editorPixelsPacket();
  invoke.mockImplementationOnce(async () => { deliver.current(packet); return state; });
  const update = await updateEditor({ command: "time.set" });
  expect(update.pixels).toMatchObject({ width: 2, height: 1 });
  expect(update.pixels?.data.buffer).toBe(packet);
  expect(invoke).toHaveBeenCalledWith("l8engine_editor_update", { params: { command: "time.set" }, onFrame: expect.anything() });
});

it("waits for pixels delivered after the response and rejects invalid frame data", async () => {
  invoke.mockResolvedValueOnce(state);
  const pending = updateEditor({});
  const rejected = expect(pending).rejects.toThrow("binäre Editorvorschau");
  await Promise.resolve();
  deliver.current(new ArrayBuffer(4));
  await rejected;
});

it("does not allocate pixel data for a cached image or a failed native render", async () => {
  const { raster: _raster, ...cached } = state;
  invoke.mockResolvedValueOnce(cached);
  expect((await updateEditor({})).pixels).toBeUndefined();
});

it("keeps a successful command when its binary frame is late instead of keeping the editor busy forever", async () => {
  vi.useFakeTimers();
  invoke.mockResolvedValueOnce(state);
  const update = updateEditor({});
  await vi.advanceTimersByTimeAsync(5_000);
  await expect(update).resolves.toMatchObject({ state: { snapshot: state.snapshot }, frameMissing: true });
});

it("does not wait for a packet when the native frame is an exact reference", async () => {
  invoke.mockResolvedValueOnce({ ...state, raster: { ...state.raster, reused: true, revision: 3 } });
  const update = await updateEditor({ frameRevision: 3 });
  expect(update.pixels).toBeUndefined();
  expect(update.state.raster?.reused).toBe(true);
});
