import type { Matrix } from "../../types/scene";
import type { DragLayer, DragScene, PlacedLayer } from "../types/drag-layers";

const MIN_AREA = 1e-9;

export function multiplyMatrix(left: Matrix, right: Matrix): Matrix {
  const cell = (row: number, column: number) => left[row][0] * right[0][column] + left[row][1] * right[1][column] + left[row][2] * right[2][column];
  return [[cell(0, 0), cell(0, 1), cell(0, 2)], [cell(1, 0), cell(1, 1), cell(1, 2)], [cell(2, 0), cell(2, 1), cell(2, 2)]];
}

export function clipMatrix(matrix: Matrix, { offset, scale }: Pick<DragLayer, "offset" | "scale">, comp: { width: number; height: number }): Float32Array<ArrayBuffer> {
  const out = new Float32Array(9);
  const columns = [[1 / scale, 0, 0], [0, 1 / scale, 0], [-offset[0] / scale, -offset[1] / scale, 1]];
  for (const [index, column] of columns.entries()) {
    const [x, y, w] = matrix.map((row) => row[0] * column[0] + row[1] * column[1] + row[2] * column[2]);
    out.set([x * 2 / comp.width - w, w - y * 2 / comp.height, w], index * 3);
  }
  return out;
}

export function renderedArea(scene: Pick<DragScene, "width" | "height">, comp: { width: number; height: number }) {
  const scale = Math.max(scene.width, scene.height) / Math.max(comp.width, comp.height);
  return { scale, width: scene.width / scale, height: scene.height / scale };
}

export function placeLayer(matrix: Matrix, layer: Pick<DragLayer, "offset" | "scale">, scene: Pick<DragScene, "width" | "height">, comp: { width: number; height: number }): PlacedLayer | null {
  const clip = clipMatrix(matrix, layer, renderedArea(scene, comp));
  const [a, c, b, d] = [clip[0] * scene.width / 2, clip[1] * scene.height / 2, clip[3] * scene.width / 2, clip[4] * scene.height / 2];
  const area = Math.abs(a * d - b * c);
  if (!(area > MIN_AREA)) return null;
  return { clip, softness: [Math.max(1, Math.hypot(d, b) / area), Math.max(1, Math.hypot(a, c) / area)] };
}
