import { z } from "zod";

const finite = z.number().finite();
export const pointSchema = z.tuple([finite, finite]);
const vectorSchema = z.tuple([finite, finite, finite]);
const matrixSchema = z.tuple([vectorSchema, vectorSchema, vectorSchema]);
export const viewerLayerSchema = z.object({
  id: finite, quad: z.tuple([pointSchema, pointSchema, pointSchema, pointSchema]),
  matrix: matrixSchema, parentMatrix: matrixSchema, parent: finite.nullable().default(null),
  anchor: vectorSchema, position: vectorSchema, scale: vectorSchema, rotation: finite,
  separated: z.boolean(), editable: z.boolean(), locked: z.boolean(),
  text: z.string().nullable(), isText: z.boolean(),
  space: z.object({ pivot: pointSchema, mirrored: z.boolean(), right: vectorSchema, down: vectorSchema, rotationX: finite, rotationY: finite }).nullable().default(null),
});

export const viewerLayersSchema = z.array(viewerLayerSchema);
