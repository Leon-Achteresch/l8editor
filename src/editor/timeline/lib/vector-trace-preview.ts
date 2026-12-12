import { z } from "zod";
import type { VectorTracePath, VectorTracePoint } from "../types/vector-trace-preview";

const pointSchema = z.tuple([z.number().finite(), z.number().finite()]);
const shapePathSchema = z.object({
  vertices: z.array(pointSchema),
  in_tangents: z.array(pointSchema),
  out_tangents: z.array(pointSchema),
  closed: z.boolean(),
}).passthrough();

export const vectorTracePreviewSchema = z.object({
  paths: z.array(shapePathSchema),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  count: z.number().int().nonnegative(),
});

export function vectorTracePathData(path: VectorTracePath): string | null {
  if (!path.vertices.length) return null;
  const at = (index: number): VectorTracePoint => path.vertices[index] ?? [0, 0];
  const handle = (index: number, tangents: VectorTracePoint[]): VectorTracePoint => {
    const vertex = at(index);
    const tangent = tangents[index] ?? [0, 0];
    return [vertex[0] + tangent[0], vertex[1] + tangent[1]];
  };
  let data = `M ${at(0).join(" ")}`;
  const segments = path.closed ? path.vertices.length : path.vertices.length - 1;
  for (let index = 0; index < segments; index += 1) {
    const next = (index + 1) % path.vertices.length;
    data += ` C ${handle(index, path.out_tangents).join(" ")} ${handle(next, path.in_tangents).join(" ")} ${at(next).join(" ")}`;
  }
  return path.closed ? `${data} Z` : data;
}
