import type { Matrix } from "../../types/scene";
import type { DragLayer } from "../types/drag-layers";

export function clipMatrix(matrix: Matrix, { offset, scale }: Pick<DragLayer, "offset" | "scale">, comp: { width: number; height: number }): Float32Array<ArrayBuffer> {
  const out = new Float32Array(9);
  const columns = [[1 / scale, 0, 0], [0, 1 / scale, 0], [-offset[0] / scale, -offset[1] / scale, 1]];
  for (const [index, column] of columns.entries()) {
    const [x, y, w] = matrix.map((row) => row[0] * column[0] + row[1] * column[1] + row[2] * column[2]);
    out.set([x * 2 / comp.width - w, w - y * 2 / comp.height, w], index * 3);
  }
  return out;
}
