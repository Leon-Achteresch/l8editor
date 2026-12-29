import { expect, it } from "vitest";
import { applyMatrix, IDENTITY } from "../../lib/geometry";
import { parseDragScene } from "./drag-packet";
import { encodeDragPacket as packet } from "../test/drag-packet";
import { clipMatrix, placeLayer, renderedArea } from "./layer-placement";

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

it.each([[1920, 1080, 1366, 768], [1080, 1920, 281, 500], [1000, 1000, 333, 333], [2560, 1080, 853, 360], [320, 180, 320, 180]])("fills the canvas exactly for a %i x %i composition", (width, height, columns, rows) => {
  const comp = { width, height }, scene = { width: columns, height: rows };
  const cover = placeLayer(IDENTITY, { offset: [0, 0], scale: renderedArea(scene, comp).scale }, scene, comp);
  expect(cover?.softness).toEqual([expect.closeTo(1), expect.closeTo(1)]);
  for (const [x, y, clipX, clipY] of [[0, 0, -1, 1], [columns, rows, 1, -1]]) {
    expect((cover?.clip[0] ?? 0) * x + (cover?.clip[6] ?? 0)).toBeCloseTo(clipX, 5);
    expect((cover?.clip[4] ?? 0) * y + (cover?.clip[7] ?? 0)).toBeCloseTo(clipY, 5);
  }
});

it("softens edges over one output pixel however the layer is rotated or scaled", () => {
  const comp = { width: 200, height: 100 };
  const buffer = { offset: [0, 0] as [number, number], scale: 1 };
  const turned = (factor: number, degrees: number): [[number, number, number], [number, number, number], [number, number, number]] => {
    const angle = degrees * Math.PI / 180, c = Math.cos(angle) * factor, s = Math.sin(angle) * factor;
    return [[c, -s, 50], [s, c, 50], [0, 0, 1]];
  };
  const softness = (factor: number, degrees: number) => placeLayer(turned(factor, degrees), buffer, comp, comp)?.softness;
  expect(softness(1, 0)).toEqual([expect.closeTo(1), expect.closeTo(1)]);
  expect(softness(1, 37)).toEqual([expect.closeTo(1), expect.closeTo(1)]);
  expect(softness(0.25, 45)).toEqual([expect.closeTo(4), expect.closeTo(4)]);
  expect(softness(3, 20)).toEqual([1, 1]);
  expect(softness(0, 0)).toBeUndefined();
});
