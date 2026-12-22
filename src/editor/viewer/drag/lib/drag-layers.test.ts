import { expect, it } from "vitest";
import { applyMatrix } from "../../lib/geometry";
import { parseDragScene } from "./drag-packet";
import { clipMatrix } from "./layer-placement";

function packet(meta: unknown, pixelBytes: number, magic = 0x38475244) {
  const text = new TextEncoder().encode(JSON.stringify(meta));
  const padded = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(32);
  padded.set(text);
  const out = new Uint8Array(8 + padded.length + pixelBytes);
  new DataView(out.buffer).setUint32(0, magic, true);
  new DataView(out.buffer).setUint32(4, padded.length, true);
  out.set(padded, 8);
  for (let index = 0; index < pixelBytes; index++) out[8 + padded.length + index] = index;
  return out.buffer;
}
const layer = { id: 7, width: 1, height: 2, offset: [0, 0], scale: 1, opacity: 0.5 };

it("separates background, layers and foreground", () => {
  const scene = parseDragScene(packet({ width: 2, height: 1, above: true, layers: [layer] }, 8 + 8 + 8));
  expect([scene?.below[0], scene?.layers[0].pixels[0], scene?.above?.[0]]).toEqual([0, 8, 16]);
});

it("returns nothing for scenes the browser cannot compose", () => {
  expect(parseDragScene(packet({ layers: [] }, 0))).toBeNull();
});

it.each([
  ["a foreign packet", packet({ layers: [] }, 0, 1)],
  ["missing pixels", packet({ width: 2, height: 1, layers: [layer] }, 8)],
  ["surplus pixels", packet({ width: 2, height: 1, layers: [layer] }, 24)],
  ["no packet", null],
])("rejects %s", (_name, data) => { expect(() => parseDragScene(data)).toThrow("Ungültige Ebenen"); });

it("places buffer pixels exactly where the layer matrix puts the layer", () => {
  const comp = { width: 200, height: 100 };
  const matrix: [[number, number, number], [number, number, number], [number, number, number]] = [[0, -2, 60], [2, 0, 10], [0, 0, 1]];
  const buffer = { offset: [4, 6] as [number, number], scale: 0.5 };
  const clip = clipMatrix(matrix, buffer, comp);
  for (const [x, y] of [[0, 0], [14, 0], [4, 26]]) {
    const [cx, cy] = applyMatrix(matrix, [(x - 4) / 0.5, (y - 6) / 0.5]);
    const w = clip[2] * x + clip[5] * y + clip[8];
    expect((clip[0] * x + clip[3] * y + clip[6]) / w).toBeCloseTo(cx * 2 / 200 - 1, 5);
    expect((clip[1] * x + clip[4] * y + clip[7]) / w).toBeCloseTo(1 - cy * 2 / 100, 5);
  }
});
