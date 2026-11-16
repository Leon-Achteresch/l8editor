import { z } from "zod";

const id = z.number().int().nonnegative();
const fields = { revision:id, comp:id, layer:id, uid:id, path:z.string().min(1), name:z.string(), time:z.number().finite(), animated:z.boolean(), keyTime:z.number().finite().nullable(), keyMuted:z.boolean(), hasExpression:z.boolean() };
export const vectorValueSnapshotSchema = z.discriminatedUnion("type", [
  z.object({ ...fields, type:z.literal("vec2"), value:z.tuple([z.number().finite(), z.number().finite()]) }),
  z.object({ ...fields, type:z.literal("vec3"), value:z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]) }),
]);
