import { expect, it } from "vitest";
import { editorPixelsPacket } from "../test/editor-pixels";
import { parseEditorPixels } from "./editor-pixels";

it("accepts bounded RGBA pixels without copying their buffer", () => {
  const packet = editorPixelsPacket();
  const pixels = parseEditorPixels(packet, 2, 1);
  expect(pixels).toMatchObject({ width: 2, height: 1 });
  expect(pixels.data.buffer).toBe(packet);
  expect(pixels.data.byteLength).toBe(8);
});

it("rejects truncated, mismatched, oversized, or nonbinary frames", () => {
  for (const packet of [null, [], new ArrayBuffer(4), editorPixelsPacket(1, 1)]) expect(() => parseEditorPixels(packet, 2, 1)).toThrow();
  expect(() => parseEditorPixels(editorPixelsPacket(), 961, 1)).toThrow();
  expect(() => parseEditorPixels(editorPixelsPacket(), 1.5, 1)).toThrow();
  for (const offset of [0, 4, 8]) {
    const packet = editorPixelsPacket();
    new DataView(packet).setUint8(offset, 99);
    expect(() => parseEditorPixels(packet, 2, 1)).toThrow();
  }
});
