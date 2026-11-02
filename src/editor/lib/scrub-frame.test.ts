import { beforeEach, expect, it, vi } from "vitest";
import { renderScrubFrame } from "./scrub-frame";
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke }));
beforeEach(() => invoke.mockReset());
it("validates and exposes binary pixels without copying the image", async () => {
  const packet = new ArrayBuffer(16);
  const header = new DataView(packet);
  header.setUint32(0, 0x38465245, true); header.setUint32(4, 1, true); header.setUint32(8, 1, true);
  new Uint8ClampedArray(packet, 12).set([255, 0, 0, 255]);
  invoke.mockResolvedValue(packet);
  const image = await renderScrubFrame(7, .5);
  expect(invoke).toHaveBeenCalledExactlyOnceWith("l8engine_scrub_frame", { comp: 7, time: .5 });
  expect(image.data.buffer).toBe(packet);
  expect([...image.data]).toEqual([255, 0, 0, 255]);
});
it.each([null, [], new ArrayBuffer(0), new ArrayBuffer(16)])("rejects malformed native packets (%s)", async (packet) => {
  invoke.mockResolvedValue(packet);
  await expect(renderScrubFrame(1, 0)).rejects.toThrow(/Ungültig/);
});
